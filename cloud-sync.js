/**
 * ============================================================================
 * Katateeb Cloud Sync Engine v2 (محرك المزامنة السحابية متعدد المجمعات - Supabase RPC)
 * يدعم مزامنة الحلقات، المعلمين، المشرفين، الطلاب، حضور الطلاب والمعلمين، درجات الحفظ (من 10)، ونقاط التحفيز
 * ============================================================================
 */
(function (global) {
  'use strict';

  // لا توجد سحابة مشتركة افتراضية — كل مجمع حلقات يُنشئ ويربط سحابته الخاصة المجانية على Supabase
  const DEFAULT_CLOUD_URL = '';
  const DEFAULT_CLOUD_ANON_KEY = '';
  const LEGACY_SHARED_CLOUD_HOST = 'wsyybmnvftpfqgjddpjb.supabase.co';

  function normalizeBaseUrl(url) {
    return String(url || '')
      .trim()
      .replace(/\/rest\/v1(\/.*)?$/i, '')
      .replace(/\/+$/, '');
  }

  function isLegacySharedCloud(center) {
    const u = normalizeBaseUrl(center && center.cloudUrl).toLowerCase();
    return Boolean(u && u.includes(LEGACY_SHARED_CLOUD_HOST) && !(center && center.privateCloudConfirmed));
  }

  function getConfig(center) {
    const url = normalizeBaseUrl(center && center.cloudUrl);
    const anonKey = String((center && center.cloudAnonKey) || '').trim();
    const valid = Boolean(url && anonKey && /^https?:\/\/.+\.supabase\.co$/i.test(url) || (url && anonKey && /^https?:\/\//i.test(url)));
    return {
      url,
      anonKey,
      configured: Boolean(valid && !isLegacySharedCloud(center))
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

  function normalizePhoneKey(raw) {
    if (!raw) return '';
    const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
    const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
    let s = String(raw).trim();
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const ai = arabicDigits.indexOf(ch);
      if (ai >= 0) { out += String(ai); continue; }
      const pi = persianDigits.indexOf(ch);
      if (pi >= 0) { out += String(pi); continue; }
      if (ch >= '0' && ch <= '9') out += ch;
    }
    if (out.startsWith('00')) out = out.slice(2);
    if (out.length >= 9) return out.slice(-9);
    return out;
  }

  function isCustomCloud(center) {
    const cfg = getConfig(center);
    return cfg.configured;
  }

  async function testCloudConnection(url, anonKey) {
    const cfg = {
      url: normalizeBaseUrl(url),
      anonKey: String(anonKey || '').trim(),
      configured: Boolean(normalizeBaseUrl(url) && String(anonKey || '').trim() && /^https?:\/\//i.test(normalizeBaseUrl(url)))
    };
    if (!cfg.configured) {
      return { ok: false, message: 'الرجاء إدخال رابط السحابة (يبدأ بـ https://) ومفتاح Anon Key بشكل صحيح.' };
    }
    try {
      const res = await callRpc(cfg, 'ktb_mobile_login', { p_center_code: '__PING_TEST__', p_pin: '0000' });
      if (res && typeof res === 'object' && ('ok' in res)) {
        return { ok: true, message: 'تم الاتصال بالسحابة الخاصة بنجاح والتحقق من جاهزية جداول ودوال كتاتيب ✓' };
      }
      return { ok: true, message: 'تم الاتصال بالسحابة الخاصة بنجاح ✓' };
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/ktb_mobile_login|Could not find the function|404/i.test(msg)) {
        return { ok: false, message: 'الاتصال بالمشروع ناجح، لكن لم يتم تنفيذ كود تأسيس قاعدة البيانات (SQL) بعد! افتح دليل الإعداد وانسخ كود SQL وشغّله في SQL Editor داخل Supabase.' };
      }
      if (/Invalid API key|JWT|401|403/i.test(msg)) {
        return { ok: false, message: 'مفتاح السحابة (Anon Public Key) غير صحيح. تأكد من نسخه من Project Settings → API.' };
      }
      return { ok: false, message: 'تعذر الاتصال بالسحابة: ' + msg };
    }
  }

  function buildParentCloudRecords(state) {
    const students = (state && state.students) || [];
    const accounts = (state && state.guardianAccounts) || {};
    const byPhone = new Map();
    students.forEach((st) => {
      if (!st || !st.id) return;
      const key = normalizePhoneKey(st.guardianPhone);
      if (!key) return;
      if (!byPhone.has(key)) {
        byPhone.set(key, {
          phoneKey: key,
          phone: st.guardianPhone || '',
          studentIds: [],
          circleIds: new Set()
        });
      }
      const g = byPhone.get(key);
      g.studentIds.push(st.id);
      if (st.circleId) g.circleIds.add(st.circleId);
    });

    const parentSupervisors = [];
    const parentsMeta = [];
    byPhone.forEach((g) => {
      const acc = accounts[g.phoneKey];
      const pin = acc && acc.pin ? String(acc.pin).trim() : '';
      parentsMeta.push({
        phoneKey: g.phoneKey,
        studentIds: g.studentIds
      });
      if (pin) {
        const cArr = Array.from(g.circleIds);
        parentSupervisors.push({
          id: `par_${g.phoneKey}`,
          name: `PARENT_PORTAL|${g.phoneKey}`,
          phone: g.phone,
          pin,
          circleIds: cArr.length > 0 ? cArr : ['__unassigned__'],
          active: true
        });
      }
    });
    return { parentSupervisors, parentsMeta };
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
    const supervisorsMeta = (state.supervisors || []).map((s) => ({
      id: s.id,
      name: s.name || '',
      phone: s.phone || '',
      circleIds: Array.isArray(s.circleIds) ? s.circleIds : []
    }));

    const parentRecords = buildParentCloudRecords(state);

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
        logo: (center.logo && center.logo.length < 65000) ? center.logo : '',
        pointCriteria: state.pointCriteria || [],
        teachersMeta,
        supervisorsMeta,
        parentsMeta: parentRecords.parentsMeta,
        linkedDevices: Array.isArray(center.linkedDevices) ? center.linkedDevices : [],
        revokedDevices: Array.isArray(center.revokedDevices) ? center.revokedDevices : [],
        secondaryRevokeBefore: center.secondaryRevokeBefore || null,
        teacherLogs: (state.teacherLogs || []).slice(-800)
      },
      p_supervisors: (state.supervisors || []).concat(parentRecords.parentSupervisors),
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

  function encodeSecondDeviceCode(center) {
    if (!center || !center.centerCode || !center.cloudUrl || !center.cloudAnonKey) return '';
    const obj = {
      c: String(center.centerCode).trim().toUpperCase(),
      u: normalizeBaseUrl(center.cloudUrl),
      k: String(center.cloudAnonKey).trim(),
      s: String(center.syncSecret || '').trim()
    };
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return 'KTB2-' + btoa(bin);
  }

  function decodeSecondDeviceCode(rawCode) {
    const clean = String(rawCode || '').trim();
    if (!clean) return null;
    try {
      const b64 = clean.replace(/^KTB2-/i, '').replace(/\s+/g, '');
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const json = new TextDecoder().decode(bytes);
      const obj = JSON.parse(json);
      if (!obj || !obj.c || !obj.u || !obj.k) return null;
      return {
        centerCode: String(obj.c).trim().toUpperCase(),
        cloudUrl: normalizeBaseUrl(obj.u),
        cloudAnonKey: String(obj.k).trim(),
        syncSecret: String(obj.s || '').trim()
      };
    } catch (e) {
      return null;
    }
  }

  function normalizeAdminPullPayload(res, centerCode, pin, isFallback) {
    const meta = res.centerMeta || {};
    const clearedAt = meta.clearedAt || {};
    const studentLogs = [];
    const remoteTeacherLogs = [];
    (res.dailyLogs || []).forEach((rawLog) => {
      if (isTeacherAttendanceLog(rawLog)) {
        if (isBeforeClearCutoff(rawLog.updatedAt, clearedAt.all, clearedAt.teacherLogs)) return;
        const decodedT = decodeTeacherAttendanceLog(rawLog);
        if (decodedT) remoteTeacherLogs.push(decodedT);
      } else {
        if (isBeforeClearCutoff(rawLog.updatedAt, clearedAt.all, clearedAt.dailyLogs)) return;
        studentLogs.push(decodeDailyLogFromCloud(rawLog));
      }
    });

    const metaTeacherLogs = (Array.isArray(meta.teacherLogs) ? meta.teacherLogs : [])
      .filter((tl) => !isBeforeClearCutoff(tl && tl.updatedAt, clearedAt.all, clearedAt.teacherLogs));
    const mergedTeacherLogs = mergeByIdWithTimestamp(metaTeacherLogs, remoteTeacherLogs, 'id');

    const filteredPoints = (res.pointLogs || [])
      .filter((p) => !isBeforeClearCutoff(p && p.createdAt, clearedAt.all, clearedAt.pointLogs));

    const guardianAccounts = {};
    (res.parentAccounts || []).forEach((pa) => {
      if (!pa || !pa.pin) return;
      let pKey = '';
      if (String(pa.name || '').startsWith('PARENT_PORTAL|')) pKey = String(pa.name).split('PARENT_PORTAL|')[1].trim();
      else if (String(pa.id || '').startsWith('par_')) pKey = String(pa.id).slice(4).trim();
      if (!pKey) pKey = normalizePhoneKey(pa.phone);
      if (pKey) {
        guardianAccounts[pKey] = {
          phoneKey: pKey,
          phone: pa.phone || '',
          pin: String(pa.pin).trim(),
          updatedAt: pa.updatedAt || new Date().toISOString()
        };
      }
    });

    const teachersOut = Array.isArray(res.teachers)
      ? res.teachers
      : (Array.isArray(meta.teachersMeta) ? meta.teachersMeta.map((t) => ({
          id: t.id,
          name: t.name || '',
          phone: t.phone || '',
          pin: t.pin || '',
          circleIds: Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []),
          active: true
        })) : []);

    const supervisorsOut = Array.isArray(res.supervisors)
      ? res.supervisors
      : (Array.isArray(meta.supervisorsMeta) ? meta.supervisorsMeta.map((s) => ({
          id: s.id,
          name: s.name || '',
          phone: s.phone || '',
          pin: s.pin || '',
          circleIds: Array.isArray(s.circleIds) ? s.circleIds : [],
          active: true
        })) : []);

    const finalMeta = Object.assign({}, meta);
    if (!finalMeta.pin && pin) finalMeta.pin = String(pin).trim();

    return {
      success: true,
      fallbackMode: Boolean(isFallback),
      serverTime: res.serverTime || new Date().toISOString(),
      centerCode: res.centerCode || String(centerCode || '').trim().toUpperCase(),
      centerMeta: finalMeta,
      circles: Array.isArray(res.circles) ? res.circles : [],
      teachers: teachersOut,
      supervisors: supervisorsOut,
      students: Array.isArray(res.students) ? res.students : [],
      dailyLogs: studentLogs,
      teacherLogs: mergedTeacherLogs,
      pointLogs: filteredPoints,
      guardianAccounts
    };
  }

  // جلب بيانات المجمع الكاملة لبرنامج المشرف العام (يدعم العمل على جهازين مع توافق تلقائي كامل مع السحابات السابقة بدون إعادة تشغيل SQL)
  async function pullAdminDeviceState(url, anonKey, centerCode, pin) {
    const cfg = {
      url: normalizeBaseUrl(url),
      anonKey: String(anonKey || '').trim(),
      configured: Boolean(normalizeBaseUrl(url) && String(anonKey || '').trim() && /^https?:\/\//i.test(normalizeBaseUrl(url)))
    };
    if (!cfg.configured) {
      return { success: false, code: 'NOT_CONFIGURED', message: 'رابط أو مفتاح السحابة غير مكتمل' };
    }
    const cleanCode = String(centerCode || '').trim().toUpperCase();
    const cleanPin = String(pin || '').trim();
    try {
      const res = await callRpc(cfg, 'ktb_admin_device_login', {
        p_center_code: cleanCode,
        p_pin: cleanPin
      });
      if (!res || res.ok === false) {
        return { success: false, code: 'AUTH_ERROR', message: (res && res.error) || 'فشل التحقق من رمز المجمع والرقم السري' };
      }
      return normalizeAdminPullPayload(res, cleanCode, cleanPin, false);
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/ktb_admin_device_login|Could not find the function|404/i.test(msg)) {
        // توافق تلقائي كامل مع السحابات المنشأة سابقاً عبر ktb_mobile_login بدون مطالبة المستخدم بإعادة تشغيل SQL!
        try {
          const fb = await callRpc(cfg, 'ktb_mobile_login', {
            p_center_code: cleanCode,
            p_pin: cleanPin
          });
          if (!fb || fb.ok === false) {
            return { success: false, code: 'AUTH_ERROR', message: (fb && fb.error) || 'رمز المجمع أو الرقم السري غير صحيح' };
          }
          if (fb.role !== 'admin') {
            return { success: false, code: 'AUTH_ERROR', message: 'الرقم السري المدخل ليس للمشرف العام! أدخل الرقم السري للمشرف العام.' };
          }
          return normalizeAdminPullPayload(fb, cleanCode, cleanPin, true);
        } catch (fbErr) {
          return { success: false, code: 'NETWORK_ERROR', message: 'تعذر الاتصال بالسحابة: ' + ((fbErr && fbErr.message) || fbErr) };
        }
      }
      return { success: false, code: 'NETWORK_ERROR', message: 'تعذر الاتصال بالسحابة: ' + msg };
    }
  }

  global.KatateebCloud = {
    DEFAULT_CLOUD_URL,
    DEFAULT_CLOUD_ANON_KEY,
    isLegacySharedCloud,
    normalizeBaseUrl,
    encodeSecondDeviceCode,
    decodeSecondDeviceCode,
    getConfig,
    isCustomCloud,
    normalizePhoneKey,
    testCloudConnection,
    mergeByIdWithTimestamp,
    encodeDailyLogForCloud,
    decodeDailyLogFromCloud,
    isTeacherAttendanceLog,
    decodeTeacherAttendanceLog,
    syncSupervisor,
    pullAdminDeviceState
  };
})(typeof window !== 'undefined' ? window : globalThis);
