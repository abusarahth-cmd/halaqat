/**
 * ============================================================================
 * Katateeb Cloud Sync Engine v2 (محرك المزامنة السحابية متعدد المجمعات - Supabase RPC)
 * يدعم مزامنة الحلقات، المعلمين، المشرفين، الطلاب، حضور الطلاب والمعلمين، درجات الحفظ (من 10)، ونقاط التحفيز
 * ============================================================================
 */
(function (global) {
  'use strict';

  const DEFAULT_CLOUD_URL = 'https://wsyybmnvftpfqgjddpjb.supabase.co';
  const DEFAULT_CLOUD_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndzeXlibW52ZnRwZnFnamRkcGpiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5NDMxNDcsImV4cCI6MjExMzUxOTE0N30.FnhAFZfe4cytkOP42_eGN_mcKy5vzOZ3QPKYpqFS6kg';

  function normalizeBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  function getConfig(center) {
    const url = normalizeBaseUrl((center && center.cloudUrl) || DEFAULT_CLOUD_URL);
    const anonKey = String((center && center.cloudAnonKey) || DEFAULT_CLOUD_ANON_KEY).trim();
    return {
      url,
      anonKey,
      configured: Boolean(url && anonKey && /^https?:\/\//i.test(url))
    };
  }

  async function callRpc(cfg, fnName, params) {
    const endpoint = `${cfg.url}/rest/v1/rpc/${fnName}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.anonKey,
          'Authorization': `Bearer ${cfg.anonKey}`,
          'Prefer': 'return=representation'
        },
        body: JSON.stringify(params || {})
      });

      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) { json = { raw: text }; }

      if (!res.ok) {
        const msg = (json && (json.message || json.error || json.hint)) || `HTTP ${res.status}`;
        throw new Error(msg);
      }
      return json;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  function mergeByIdWithTimestamp(localArr, remoteArr, idField) {
    idField = idField || 'id';
    const map = new Map();
    (localArr || []).forEach((item) => {
      if (item && item[idField]) map.set(String(item[idField]), item);
    });
    (remoteArr || []).forEach((rItem) => {
      if (!rItem || !rItem[idField]) return;
      const key = String(rItem[idField]);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, rItem);
      } else {
        const lTime = Date.parse(existing.updatedAt || existing.createdAt || 0) || 0;
        const rTime = Date.parse(rItem.updatedAt || rItem.createdAt || 0) || 0;
        if (rTime >= lTime) {
          map.set(key, Object.assign({}, existing, rItem));
        }
      }
    });
    return Array.from(map.values());
  }

  // ترميز وفك ترميز درجة الحفظ (من 10) داخل reviewGrade للتوافق التام مع جدول ktb_daily_logs السحابي
  function encodeDailyLogForCloud(log) {
    const score = (log.hifzScore !== undefined && log.hifzScore !== null && log.hifzScore !== '') ? Number(log.hifzScore) : null;
    return Object.assign({}, log, {
      reviewGrade: score !== null && !isNaN(score) ? `SCORE:${score}` : (log.reviewGrade || '')
    });
  }

  function decodeDailyLogFromCloud(log) {
    const out = Object.assign({}, log);
    if (out.hifzScore === undefined || out.hifzScore === null || out.hifzScore === '') {
      if (typeof out.hifzGrade === 'string') {
        const m = out.hifzGrade.match(/^(\d+(?:\.\d+)?)\s*\/\s*10/);
        if (m) out.hifzScore = Number(m[1]);
      }
      if ((out.hifzScore === undefined || out.hifzScore === null || out.hifzScore === '') && typeof out.reviewGrade === 'string' && out.reviewGrade.startsWith('SCORE:')) {
        const n = Number(out.reviewGrade.slice(6));
        if (!isNaN(n)) out.hifzScore = n;
      }
    }
    return out;
  }

  // تمييز وفك ترميز سجلات تحضير المعلمين القادمة من تطبيق مشرف الحلقات على الجوال (عبر قناة TATT_)
  function isTeacherAttendanceLog(log) {
    if (!log) return false;
    return String(log.id || '').startsWith('TATT_') || String(log.hifzSurah || '').startsWith('TCH_ATT:');
  }

  function decodeTeacherAttendanceLog(log) {
    if (!log) return null;
    let teacherId = '';
    let circleId = log.circleId || '';
    const surah = String(log.hifzSurah || '');
    if (surah.startsWith('TCH_ATT:')) {
      const parts = surah.slice(8).split(':');
      teacherId = parts[0] || '';
      if (parts[1]) circleId = parts[1];
    }
    if (!teacherId && String(log.id || '').startsWith('TATT_')) {
      const body = String(log.id).slice(5);
      const lastUnderscore = body.lastIndexOf('_');
      teacherId = lastUnderscore > 0 ? body.slice(0, lastUnderscore) : body;
    }
    if (!teacherId || !log.date) return null;
    return {
      id: `${teacherId}_${log.date}`,
      teacherId,
      circleId,
      date: log.date,
      status: log.status || 'present',
      notes: log.notes || '',
      recordedBy: log.recordedBy || 'مشرف الحلقات',
      updatedAt: log.updatedAt || new Date().toISOString()
    };
  }

  function isBeforeClearCutoff(ts, cutoffA, cutoffB) {
    const t = Date.parse(ts || 0) || 0;
    const c1 = cutoffA ? (Date.parse(cutoffA) || 0) : 0;
    const c2 = cutoffB ? (Date.parse(cutoffB) || 0) : 0;
    const maxC = Math.max(c1, c2);
    return maxC > 0 && t <= maxC;
  }

  async function syncSupervisor(state) {
    const cfg = getConfig(state && state.center);
    if (!cfg.configured) {
      return { success: false, code: 'NOT_CONFIGURED', message: 'لم يتم إدخال رابط ومفتاح السحابة (Supabase) بعد.' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { success: false, code: 'OFFLINE', message: 'لا يوجد اتصال بالإنترنت — تم حفظ البيانات محلياً وستُرفع تلقائياً عند عودة الاتصال.' };
    }

    const center = state.center;
    const clearedAt = (center && center.clearedAt) || {};
    const encodedDaily = (state.dailyLogs || []).filter((l) => !isTeacherAttendanceLog(l)).map(encodeDailyLogForCloud);
    // إرسال بيانات المعلمين (الاسم والحلقات بدون الرقم السري) وسجل تحضيرهم لمشرفي الحلقات على الجوال
    const teachersMeta = (state.teachers || []).map((t) => ({
      id: t.id,
      name: t.name || '',
      phone: t.phone || '',
      circleIds: Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : [])
    }));

    const payload = {
      p_center_code: center.centerCode,
      p_sync_secret: center.syncSecret,
      p_center_meta: {
        name: center.name || 'مجمع كتاتيب',
        organization: center.organization || '',
        gender: center.gender || 'boys',
        generalSupervisor: center.generalSupervisor || '',
        hijriOffset: Number(center.hijriOffset) || 0,
        clearedAt: clearedAt,
        pin: center.pin || '2129',
        logo: (center.logo && center.logo.length < 180000) ? center.logo : '',
        pointCriteria: state.pointCriteria || [],
        teachersMeta,
        teacherLogs: (state.teacherLogs || []).slice(-800)
      },
      p_supervisors: state.supervisors || [],
      p_circles: state.circles || [],
      p_teachers: state.teachers || [],
      p_students: state.students || [],
      p_daily_logs: encodedDaily,
      p_point_logs: state.pointLogs || [],
      // جلب كامل التحديثات بدون p_since لضمان عدم ضياع أي سجل من الجوال بسبب فروق التوقيت بين الجوال والخادم
      p_since: null
    };

    const result = await callRpc(cfg, 'ktb_supervisor_sync', payload);
    if (!result || result.ok === false) {
      return { success: false, code: 'RPC_ERROR', message: (result && result.error) || 'فشل المزامنة السحابية' };
    }

    let pulledTeacherLogs = 0;
    if (Array.isArray(result.dailyLogs)) {
      const remoteStudentLogs = [];
      const remoteTeacherLogs = [];
      result.dailyLogs.forEach((rawLog) => {
        if (isTeacherAttendanceLog(rawLog)) {
          if (isBeforeClearCutoff(rawLog.updatedAt, clearedAt.all, clearedAt.teacherLogs)) return;
          const decodedT = decodeTeacherAttendanceLog(rawLog);
          if (decodedT) remoteTeacherLogs.push(decodedT);
        } else {
          if (isBeforeClearCutoff(rawLog.updatedAt, clearedAt.all, clearedAt.dailyLogs)) return;
          remoteStudentLogs.push(decodeDailyLogFromCloud(rawLog));
        }
      });

      if (remoteTeacherLogs.length > 0) {
        pulledTeacherLogs = remoteTeacherLogs.length;
        state.teacherLogs = mergeByIdWithTimestamp(state.teacherLogs || [], remoteTeacherLogs, 'id');
      }

      const cleanLocalDaily = (state.dailyLogs || []).filter((l) => !isTeacherAttendanceLog(l));
      const merged = mergeByIdWithTimestamp(cleanLocalDaily, remoteStudentLogs, 'id');
      // إزالة أي تكرار لنفس (studentId + date)
      const dedup = new Map();
      merged.forEach((l) => {
        if (!l || !l.studentId || !l.date || isTeacherAttendanceLog(l)) return;
        const k = `${l.studentId}_${l.date}`;
        const item = Object.assign({}, l, { id: k });
        const ex = dedup.get(k);
        if (!ex || (Date.parse(item.updatedAt || 0) || 0) >= (Date.parse(ex.updatedAt || 0) || 0)) {
          dedup.set(k, item);
        }
      });
      state.dailyLogs = Array.from(dedup.values());
    }
    if (Array.isArray(result.pointLogs)) {
      const filteredRemotePts = result.pointLogs.filter((p) => !isBeforeClearCutoff(p && p.createdAt, clearedAt.all, clearedAt.pointLogs));
      state.pointLogs = mergeByIdWithTimestamp(state.pointLogs, filteredRemotePts, 'id');
    }

    const nowIso = result.serverTime || new Date().toISOString();
    state.center.lastSyncAt = nowIso;
    state.syncMeta = state.syncMeta || {};
    state.syncMeta.lastServerPullAt = nowIso;
    state.syncMeta.pendingCount = 0;

    return {
      success: true,
      serverTime: nowIso,
      pulledDaily: (result.dailyLogs || []).length,
      pulledTeacherLogs,
      pulledPoints: (result.pointLogs || []).length,
      message: 'تمت المزامنة السحابية بنجاح'
    };
  }

  global.KatateebCloud = {
    DEFAULT_CLOUD_URL,
    DEFAULT_CLOUD_ANON_KEY,
    getConfig,
    mergeByIdWithTimestamp,
    encodeDailyLogForCloud,
    decodeDailyLogFromCloud,
    isTeacherAttendanceLog,
    decodeTeacherAttendanceLog,
    syncSupervisor
  };
})(typeof window !== 'undefined' ? window : globalThis);
