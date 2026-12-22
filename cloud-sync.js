/**
 * ============================================================================
 * Katateeb Cloud Sync Engine (محرك المزامنة السحابية متعدد المجمعات - Supabase RPC)
 * يعمل بسلاسة في وضع الأوفلاين ويرفع/يستقبل التعديلات تلقائياً فور توفر الإنترنت
 * ============================================================================
 */
(function (global) {
  'use strict';

  // رابط ومفتاح سحابة كتاتيب المثبتان افتراضياً لتعمل المزامنة تلقائياً لجميع المجمعات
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
    const res = await fetch(endpoint, {
      method: 'POST',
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

  async function syncSupervisor(state) {
    const cfg = getConfig(state && state.center);
    if (!cfg.configured) {
      return { success: false, code: 'NOT_CONFIGURED', message: 'لم يتم إدخال رابط ومفتاح السحابة (Supabase) بعد.' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { success: false, code: 'OFFLINE', message: 'لا يوجد اتصال بالإنترنت — تم حفظ البيانات محلياً وستُرفع تلقائياً عند عودة الاتصال.' };
    }

    const center = state.center;
    const payload = {
      p_center_code: center.centerCode,
      p_sync_secret: center.syncSecret,
      p_center_meta: {
        name: center.name || 'مجمع كتاتيب',
        organization: center.organization || '',
        gender: center.gender || 'boys',
        generalSupervisor: center.generalSupervisor || '',
        pin: center.pin || '2129',
        logo: (center.logo && center.logo.length < 180000) ? center.logo : '',
        pointCriteria: state.pointCriteria || []
      },
      p_supervisors: state.supervisors || [],
      p_circles: state.circles || [],
      p_teachers: state.teachers || [],
      p_students: state.students || [],
      p_daily_logs: state.dailyLogs || [],
      p_point_logs: state.pointLogs || [],
      p_since: (state.syncMeta && state.syncMeta.lastServerPullAt) || null
    };

    const result = await callRpc(cfg, 'ktb_supervisor_sync', payload);
    if (!result || result.ok === false) {
      return { success: false, code: 'RPC_ERROR', message: (result && result.error) || 'فشل المزامنة السحابية' };
    }

    // دمج سجلات المعلمين الواردة من السحابة مع السجلات المحلية
    if (Array.isArray(result.dailyLogs)) {
      state.dailyLogs = mergeByIdWithTimestamp(state.dailyLogs, result.dailyLogs, 'id');
    }
    if (Array.isArray(result.pointLogs)) {
      state.pointLogs = mergeByIdWithTimestamp(state.pointLogs, result.pointLogs, 'id');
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
      pulledPoints: (result.pointLogs || []).length,
      message: 'تمت المزامنة السحابية بنجاح'
    };
  }

  async function mobileLogin(cloudUrl, cloudAnonKey, centerCode, pin) {
    const cfg = getConfig({ cloudUrl, cloudAnonKey });
    if (!cfg.configured) {
      throw new Error('إعدادات السحابة غير مكتملة');
    }
    const result = await callRpc(cfg, 'ktb_mobile_login', {
      p_center_code: String(centerCode || '').trim().toUpperCase(),
      p_pin: String(pin || '').trim()
    });
    if (!result || result.ok === false) {
      throw new Error((result && result.error) || 'رمز المجمع أو الرقم السري غير صحيح');
    }
    return result;
  }

  async function mobileSync(cloudUrl, cloudAnonKey, centerCode, pin, dailyLogs, pointLogs, since) {
    const cfg = getConfig({ cloudUrl, cloudAnonKey });
    if (!cfg.configured) {
      throw new Error('إعدادات السحابة غير مكتملة');
    }
    const result = await callRpc(cfg, 'ktb_mobile_sync', {
      p_center_code: String(centerCode || '').trim().toUpperCase(),
      p_pin: String(pin || '').trim(),
      p_daily_logs: dailyLogs || [],
      p_point_logs: pointLogs || [],
      p_since: since || null
    });
    if (!result || result.ok === false) {
      throw new Error((result && result.error) || 'تعذرت المزامنة');
    }
    return result;
  }

  global.KatateebCloud = {
    DEFAULT_CLOUD_URL,
    DEFAULT_CLOUD_ANON_KEY,
    getConfig,
    mergeByIdWithTimestamp,
    syncSupervisor,
    mobileLogin,
    mobileSync
  };
})(typeof window !== 'undefined' ? window : globalThis);
