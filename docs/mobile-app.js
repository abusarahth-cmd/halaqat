/**
 * ============================================================================
 * Katateeb Mobile PWA App v8 — تطبيق المعلم ومشرف الحلقات على الجوال
 * - هوية لونية مميزة لمشرف الحلقات (أزرق ملكي وذهبي) مختلفة عن المعلم (أخضر زمردي)
 * - تبويب «تحضير المعلمين» لمشرف الحلقات يعرض اسم المعلم والحلقة المسندة له وأزرار تحضير فعّالة مع مزامنة فورية لأسماء المعلمين
 * - تبويب مستقل «حضور الطلاب» لمتابعة حضور الطلاب (للاطلاع فقط لمشرف الحلقات)
 * - مزامنة تلقائية فورية كل 3 ثوانٍ (رفع وجلب) بدون مقاطعة الكتابة
 * - إظهار رقم الإصدار في واجهة المعلم ومشرف الحلقات
 * ============================================================================
 */
(function () {
  'use strict';

  const APP_VERSION_LABEL = 'الإصدار 30 (v30)';
  const SESSION_KEY = 'katateeb_mobile_session_v1';
  const SAVED_CREDS_KEY = 'katateeb_mobile_saved_creds_v1';
  const PENDING_KEY = 'katateeb_mobile_pending_v1';
  const CLOUD_CFG_KEY = 'katateeb_mobile_cloud_cfg_v1';

  // لا توجد سحابة افتراضية مشتركة — يُحمّل رابط ومفتاح السحابة الخاصة للحلقة تلقائياً من الرابط المرسل من المشرف العام
  const DEFAULT_CLOUD_URL = '';
  const DEFAULT_CLOUD_ANON_KEY = '';

  let session = null;
  let pending = { dailyLogs: [], pointLogs: [] };
  let activeTab = 'attendance';
  let selectedParentStudentId = 'all';
  let isSyncing = false;
  let lastSyncFetchAt = 0;
  let editingPointStudentId = null;
  let pendingMobileRender = false;
  let mobileSyncInterval = null;

  function normalizePhoneKey(raw) {
    if (!raw) return '';
    const ar = '٠١٢٣٤٥٦٧٨٩';
    const fa = '۰۱۲۳۴۵۶۷۸۹';
    let s = String(raw).trim();
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const ai = ar.indexOf(ch);
      if (ai >= 0) { out += String(ai); continue; }
      const fi = fa.indexOf(ch);
      if (fi >= 0) { out += String(fi); continue; }
      if (ch >= '0' && ch <= '9') out += ch;
    }
    if (out.startsWith('00')) out = out.slice(2);
    if (out.length >= 9) return out.slice(-9);
    return out;
  }

  function detectAndFilterParentResponse(res) {
    if (!res) return { isParent: false, parentPhoneKey: '', students: [], dailyLogs: [], pointLogs: [] };
    const uName = String(res.userName || '');
    const isParent = res.role === 'parent' || uName.includes('PARENT_PORTAL|');
    if (!isParent) {
      return {
        isParent: false,
        parentPhoneKey: '',
        students: res.students || [],
        dailyLogs: res.dailyLogs || [],
        pointLogs: res.pointLogs || []
      };
    }
    let phoneKey = String(res.parentPhoneKey || '').trim();
    if (!phoneKey && uName.includes('PARENT_PORTAL|')) {
      phoneKey = uName.split('PARENT_PORTAL|')[1].trim();
    }
    const allStds = Array.isArray(res.students) ? res.students : [];
    const parentsMeta = (res.centerMeta && Array.isArray(res.centerMeta.parentsMeta)) ? res.centerMeta.parentsMeta : [];
    const metaEntry = parentsMeta.find((x) => x && x.phoneKey === phoneKey);
    const metaIds = metaEntry && Array.isArray(metaEntry.studentIds) ? new Set(metaEntry.studentIds) : null;

    const myStudents = allStds.filter((s) => {
      if (!s || !s.id) return false;
      if (metaIds && metaIds.has(s.id)) return true;
      if (phoneKey && normalizePhoneKey(s.guardianPhone) === phoneKey) return true;
      return res.role === 'parent' && !phoneKey;
    });
    const myStdIds = new Set(myStudents.map((s) => s.id));
    const myDaily = (res.dailyLogs || []).filter((l) => l && !isTeacherAttRow(l) && myStdIds.has(l.studentId));
    const myPoints = (res.pointLogs || []).filter((p) => p && myStdIds.has(p.studentId));
    return {
      isParent: true,
      parentPhoneKey: phoneKey,
      students: myStudents,
      dailyLogs: myDaily,
      pointLogs: myPoints
    };
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatHijriDate(isoDateStr, includeWeekday) {
    if (!isoDateStr) return '---';
    const d = new Date(`${isoDateStr}T12:00:00`);
    if (isNaN(d.getTime())) return isoDateStr;
    const offset = Number((session && session.centerMeta && session.centerMeta.hijriOffset) || 0) || 0;
    const shifted = new Date(d.getTime() + offset * 86400000);
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const weekday = days[d.getDay()] || '';
    let hStr = isoDateStr;
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        day: 'numeric', month: 'numeric', year: 'numeric'
      }).formatToParts(shifted);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value;
      const hd = get('day'), hm = get('month'), hy = get('year');
      if (hd && hm && hy) hStr = `${hd} / ${hm} / ${hy}هـ`;
    } catch (e) {}
    return includeWeekday !== false ? `${weekday} ${hStr}` : hStr;
  }

  function updateMobileHijriBar() {
    const el = document.getElementById('m-hijri-date-text');
    if (!el) return;
    const date = getEffectiveMobileDate();
    el.textContent = formatHijriDate(date, true);
  }

  function isBeforeClearCutoff(ts, cutoffA, cutoffB) {
    const t = Date.parse(ts || 0) || 0;
    const c1 = cutoffA ? (Date.parse(cutoffA) || 0) : 0;
    const c2 = cutoffB ? (Date.parse(cutoffB) || 0) : 0;
    const maxC = Math.max(c1, c2);
    return maxC > 0 && t <= maxC;
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    const el = document.getElementById('m-toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 3000);
  }

  function cleanCloudUrl(url) {
    return String(url || '').trim().replace(/\/rest\/v1(\/.*)?$/i, '').replace(/\/+$/, '');
  }

  function getSavedCloudCfg() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLOUD_CFG_KEY) || '{}');
      return {
        url: cleanCloudUrl(saved.url || DEFAULT_CLOUD_URL || ''),
        key: (saved.key || DEFAULT_CLOUD_ANON_KEY || '').trim()
      };
    } catch (e) {
      return { url: DEFAULT_CLOUD_URL, key: DEFAULT_CLOUD_ANON_KEY };
    }
  }

  function saveCloudCfg(url, key) {
    localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify({
      url: cleanCloudUrl(url),
      key: String(key || '').trim()
    }));
  }

  function extractHifzScore(log) {
    if (!log || log.status === 'absent') return null;
    if (log.hifzScore !== undefined && log.hifzScore !== null && log.hifzScore !== '') {
      const n = Number(log.hifzScore);
      if (!isNaN(n)) return Math.max(0, Math.min(10, n));
    }
    if (typeof log.hifzGrade === 'string') {
      const m = log.hifzGrade.match(/^(\d+(?:\.\d+)?)\s*\/\s*10/);
      if (m) {
        const n = Number(m[1]);
        if (!isNaN(n)) return Math.max(0, Math.min(10, n));
      }
    }
    if (typeof log.reviewGrade === 'string' && log.reviewGrade.startsWith('SCORE:')) {
      const n = Number(log.reviewGrade.slice(6));
      if (!isNaN(n)) return Math.max(0, Math.min(10, n));
    }
    return null;
  }

  function formatHifzGradeWithScore(score) {
    if (score === '' || score === null || score === undefined) return '';
    const n = Math.max(0, Math.min(10, Number(score) || 0));
    const label = n >= 9 ? 'ممتاز' : n >= 7 ? 'جيد جداً' : n >= 5 ? 'جيد' : 'يحتاج مراجعة';
    return `${n}/10 - ${label}`;
  }

  function isTeacherAttRow(l) {
    if (!l) return false;
    return String(l.id || '').startsWith('TATT_') || String(l.hifzSurah || '').startsWith('TCH_ATT:');
  }

  function decodeTeacherAttRow(l) {
    if (!l) return null;
    let teacherId = '';
    let circleId = l.circleId || '';
    const surah = String(l.hifzSurah || '');
    if (surah.startsWith('TCH_ATT:')) {
      const parts = surah.slice(8).split(':');
      teacherId = parts[0] || '';
      if (parts[1]) circleId = parts[1];
    }
    if (!teacherId && String(l.id || '').startsWith('TATT_')) {
      const body = String(l.id).slice(5);
      const lastU = body.lastIndexOf('_');
      teacherId = lastU > 0 ? body.slice(0, lastU) : body;
    }
    if (!teacherId || !l.date) return null;
    return {
      id: `${teacherId}_${l.date}`,
      teacherId,
      circleId,
      date: l.date,
      status: l.status || 'present',
      notes: l.notes || '',
      recordedBy: l.recordedBy || '',
      updatedAt: l.updatedAt || new Date().toISOString()
    };
  }

  function mergeTeacherLogsByTimestamp(localArr, remoteArr) {
    const map = new Map();
    (localArr || []).forEach((x) => {
      if (x && x.teacherId && x.date) {
        const k = `${x.teacherId}_${x.date}`;
        map.set(k, Object.assign({}, x, { id: k }));
      }
    });
    (remoteArr || []).forEach((r) => {
      if (!r || !r.teacherId || !r.date) return;
      const k = `${r.teacherId}_${r.date}`;
      const ex = map.get(k);
      if (!ex) {
        map.set(k, Object.assign({}, r, { id: k }));
      } else {
        const lt = Date.parse(ex.updatedAt || 0) || 0;
        const rt = Date.parse(r.updatedAt || 0) || 0;
        if (rt >= lt) map.set(k, Object.assign({}, ex, r, { id: k }));
      }
    });
    return Array.from(map.values());
  }

  function extractTeachersForSession(centerMeta, circles) {
    const allMeta = (centerMeta && Array.isArray(centerMeta.teachersMeta)) ? centerMeta.teachersMeta : [];
    const allowedSet = new Set((circles || []).map((c) => c.id));
    if (allowedSet.size === 0) return allMeta;
    return allMeta.filter((t) => {
      const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
      return cIds.some((cid) => allowedSet.has(cid));
    });
  }

  function splitRemoteDailyAndTeacherLogs(rawDailyLogs, centerMeta) {
    const clearedAt = (centerMeta && centerMeta.clearedAt) || {};
    const studentLogs = [];
    const fromDailyTeacherLogs = [];
    (rawDailyLogs || []).forEach((l) => {
      if (!l) return;
      if (isTeacherAttRow(l)) {
        if (isBeforeClearCutoff(l.updatedAt, clearedAt.all, clearedAt.teacherLogs)) return;
        const dt = decodeTeacherAttRow(l);
        if (dt) fromDailyTeacherLogs.push(dt);
      } else {
        if (isBeforeClearCutoff(l.updatedAt, clearedAt.all, clearedAt.dailyLogs)) return;
        studentLogs.push(l);
      }
    });
    const fromMetaTeacherLogs = ((centerMeta && Array.isArray(centerMeta.teacherLogs)) ? centerMeta.teacherLogs : [])
      .filter((tl) => !isBeforeClearCutoff(tl && tl.updatedAt, clearedAt.all, clearedAt.teacherLogs));
    const mergedTeachers = mergeTeacherLogsByTimestamp(fromMetaTeacherLogs, fromDailyTeacherLogs);
    return { studentLogs: deduplicateMobileDailyLogs(studentLogs), teacherLogs: mergedTeachers };
  }

  function deduplicateMobileDailyLogs(logs) {
    const byKey = new Map();
    (logs || []).forEach((l) => {
      if (!l || !l.studentId || !l.date || isTeacherAttRow(l)) return;
      const k = `${l.studentId}_${l.date}`;
      const norm = Object.assign({}, l, { id: k });
      const prev = byKey.get(k);
      if (!prev || (Date.parse(norm.updatedAt || 0) || 0) >= (Date.parse(prev.updatedAt || 0) || 0)) {
        byKey.set(k, norm);
      }
    });
    return Array.from(byKey.values());
  }

  function getActivePointLogs() {
    const all = (session && session.pointLogs) || [];
    const revokedIds = new Set();
    all.forEach((p) => {
      if (p && typeof p.note === 'string' && p.note.startsWith('REV:')) {
        revokedIds.add(p.note.slice(4));
      }
    });
    return all.filter((p) => {
      if (!p || !p.id) return false;
      if (typeof p.note === 'string' && p.note.startsWith('REV:')) return false;
      if (revokedIds.has(p.id)) return false;
      return true;
    });
  }

  function getStudentDayPointLog(studentId, date) {
    return getActivePointLogs().find((p) => p.studentId === studentId && p.date === date && Number(p.points) > 0) || null;
  }

  function isStudentAbsentOnDate(studentId, date) {
    const log = ((session && session.dailyLogs) || []).find((l) => l.studentId === studentId && l.date === date);
    return Boolean(log && log.status === 'absent');
  }

  function loadLocalSession() {
    try {
      const s = localStorage.getItem(SESSION_KEY);
      if (s) {
        session = JSON.parse(s);
        if (session && Array.isArray(session.dailyLogs)) {
          session.dailyLogs = deduplicateMobileDailyLogs(session.dailyLogs);
        }
      }
    } catch (e) { session = null; }
    try { const p = localStorage.getItem(PENDING_KEY); if (p) pending = JSON.parse(p); } catch (e) { pending = { dailyLogs: [], pointLogs: [] }; }
    if (!Array.isArray(pending.dailyLogs)) pending.dailyLogs = [];
    if (!Array.isArray(pending.pointLogs)) pending.pointLogs = [];
  }

  function persistLocal() {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    updateSyncPill();
  }

  async function callRpc(url, key, fnName, body) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const res = await fetch(`${url}/rest/v1/rpc/${fnName}`, {
        method: 'POST',
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
        headers: { 'Content-Type': 'application/json', 'apikey': key, 'Authorization': `Bearer ${key}` },
        body: JSON.stringify(body || {})
      });
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) {}
      if (!res.ok) throw new Error((json && (json.message || json.error)) || `HTTP ${res.status}`);
      return json;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  function loadSavedCreds() {
    try { const raw = localStorage.getItem(SAVED_CREDS_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  function buildRoleProgramTitle(programName, circlesArr) {
    const pName = (programName || 'برنامج حلقات التحفيظ').trim();
    const cNames = (circlesArr || []).map((c) => c && c.name).filter(Boolean);
    if (cNames.length === 0) return pName;
    if (cNames.length <= 3) return `${pName} — ${cNames.join('، ')}`;
    return `${pName} — ${cNames.slice(0, 2).join('، ')} (+${cNames.length - 2} حلقات)`;
  }

  function applySavedCredsToLoginForm() {
    const saved = loadSavedCreds();
    const banner = document.getElementById('saved-creds-banner');
    const lbl = document.getElementById('saved-creds-label');
    const cInp = document.getElementById('inp-center-code');
    const pInp = document.getElementById('inp-pin');
    const titleEl = document.getElementById('login-program-title');
    const subEl = document.getElementById('login-circles-subtitle');
    const logoEl = document.getElementById('login-logo-img');

    if (saved) {
      if (cInp && !cInp.value && saved.centerCode) cInp.value = saved.centerCode;
      if (pInp && !pInp.value && saved.pin) pInp.value = saved.pin;
      if (titleEl && saved.programTitle) {
        titleEl.textContent = saved.programTitle;
        document.title = saved.programTitle;
      }
      if (subEl && saved.circlesOrgName) {
        subEl.textContent = saved.circlesOrgName;
      } else if (subEl && saved.userName) {
        subEl.textContent = saved.userName;
      }
      if (logoEl && saved.logo) logoEl.src = saved.logo;
    }

    if (saved && saved.centerCode && saved.pin) {
      if (lbl) lbl.textContent = saved.userName ? `✓ محفوظ: ${saved.userName} — اضغط دخول مباشرة` : '✓ بياناتك محفوظة — اضغط تسجيل الدخول مباشرة';
      if (banner) banner.classList.remove('hidden');
    } else if (banner) {
      banner.classList.add('hidden');
    }
  }

  window.clearSavedMobileCreds = function () {
    const saved = loadSavedCreds() || {};
    localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify({
      centerCode: saved.centerCode || '',
      pin: '',
      programTitle: saved.programTitle || '',
      circlesOrgName: saved.circlesOrgName || '',
      logo: saved.logo || ''
    }));
    const pInp = document.getElementById('inp-pin');
    if (pInp) pInp.value = '';
    applySavedCredsToLoginForm();
    toast('تم مسح الرقم السري المحفوظ، يمكنك الدخول بحساب آخر');
  };

  function parseQueryParams() {
    const q = new URLSearchParams(window.location.search);
    const c = q.get('c'), u = q.get('u'), k = q.get('k'), p = q.get('p');
    const pn = q.get('pn'), cn = q.get('cn'), on = q.get('on'), roleHint = q.get('role');
    if (u && k) saveCloudCfg(u, k);
    if (c) document.getElementById('inp-center-code').value = c.toUpperCase();
    if (p) document.getElementById('inp-pin').value = p;

    const loginView = document.getElementById('login-view');
    const btnLogin = document.getElementById('btn-login');
    const subEl = document.getElementById('login-circles-subtitle');
    if (roleHint === 'parent') {
      if (loginView) loginView.classList.add('login-parent-theme');
      if (subEl && !on) subEl.textContent = 'بوابة ولي الأمر — متابعة الحضور والحفظ والتميز';
      if (btnLogin) btnLogin.innerHTML = '<i class="fas fa-sign-in-alt"></i> دخول إلى ملف أبنائي';
    }

    // إذا جاء اسم البرنامج واسم الحلقة واسم الحلقات من رابط الواتساب المرسل من المشرف، نعرضها فوراً حتى قبل أول تسجيل دخول
    if (pn || cn || on) {
      const urlTitle = (pn && cn && roleHint !== 'parent') ? `${pn} — ${cn}` : (pn || cn || 'برنامج حلقات التحفيظ');
      const titleEl = document.getElementById('login-program-title');
      if (titleEl) { titleEl.textContent = urlTitle; document.title = urlTitle; }
      if (subEl && on) subEl.textContent = roleHint === 'parent' ? `${on} — بوابة ولي الأمر` : on;
      const existing = loadSavedCreds() || {};
      localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify(Object.assign({}, existing, {
        centerCode: c ? c.toUpperCase() : (existing.centerCode || ''),
        programTitle: urlTitle,
        circlesOrgName: on || existing.circlesOrgName || ''
      })));
    }

    applySavedCredsToLoginForm();
    const cfg = getSavedCloudCfg();
    document.getElementById('inp-cloud-url').value = cfg.url;
    document.getElementById('inp-cloud-key').value = cfg.key;
  }

  window.handleMobileLogin = async function () {
    const errEl = document.getElementById('login-err');
    errEl.style.display = 'none';
    const centerCode = (document.getElementById('inp-center-code').value || '').trim().toUpperCase();
    const pin = (document.getElementById('inp-pin').value || '').trim();
    const urlInput = (document.getElementById('inp-cloud-url').value || '').trim();
    const keyInput = (document.getElementById('inp-cloud-key').value || '').trim();
    if (urlInput && keyInput) saveCloudCfg(urlInput, keyInput);
    const cfg = getSavedCloudCfg();

    if (!centerCode || !pin) {
      errEl.textContent = 'يرجى إدخال رمز المجمع والرقم السري';
      errEl.style.display = 'block';
      return;
    }
    if (!cfg.url || !cfg.key) {
      errEl.textContent = 'لم يتم ربط السحابة الخاصة بالحلقات بعد! يرجى الدخول عبر الرابط المرسل من المشرف العام أو إدخال رابط ومفتاح السحابة من «إعدادات اتصال السحابة المتقدمة» أدناه.';
      errEl.style.display = 'block';
      const adv = document.getElementById('cloud-advanced-box');
      if (adv) adv.classList.remove('hidden');
      return;
    }

    const btn = document.getElementById('btn-login');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري التحقق...';
    try {
      const res = await callRpc(cfg.url, cfg.key, 'ktb_mobile_login', { p_center_code: centerCode, p_pin: pin });
      if (!res || res.ok === false) throw new Error((res && res.error) || 'رمز المجمع أو الرقم السري غير صحيح');
      const parentCheck = detectAndFilterParentResponse(res);
      const effectiveRole = parentCheck.isParent ? 'parent' : res.role;
      const effectiveUserName = parentCheck.isParent ? 'ولي الأمر' : res.userName;
      const split = splitRemoteDailyAndTeacherLogs(parentCheck.dailyLogs, res.centerMeta || {});
      const circlesList = res.circles || [];
      session = {
        centerCode,
        pin,
        role: effectiveRole,
        parentPhoneKey: parentCheck.parentPhoneKey || '',
        userName: effectiveUserName,
        centerMeta: res.centerMeta || {},
        circles: circlesList,
        teachers: parentCheck.isParent ? [] : extractTeachersForSession(res.centerMeta || {}, circlesList),
        students: parentCheck.students,
        criteria: (res.centerMeta && Array.isArray(res.centerMeta.pointCriteria) && res.centerMeta.pointCriteria.length > 0) ? res.centerMeta.pointCriteria : [
          { id: 'c_discipline', name: 'الانضباط والحضور المبكر', points: 5 },
          { id: 'c_tajweed', name: 'جودة التلاوة والأداء', points: 5 },
          { id: 'c_morals', name: 'الانضباط الأخلاقي والأدب', points: 5 },
          { id: 'c_calm', name: 'الهدوء وقت الحلقة', points: 5 },
          { id: 'c_initiative', name: 'المبادرة والتميز', points: 5 }
        ],
        dailyLogs: split.studentLogs,
        teacherLogs: parentCheck.isParent ? [] : split.teacherLogs,
        pointLogs: parentCheck.pointLogs.filter((p) => !isBeforeClearCutoff(p && p.createdAt, res.centerMeta && res.centerMeta.clearedAt && res.centerMeta.clearedAt.all, res.centerMeta && res.centerMeta.clearedAt && res.centerMeta.clearedAt.pointLogs)),
        lastSyncAt: res.serverTime || new Date().toISOString()
      };
      if (effectiveRole === 'parent') {
        pending = { dailyLogs: [], pointLogs: [] };
        selectedParentStudentId = session.students.length === 1 ? session.students[0].id : 'all';
      }
      persistLocal();
      const progTitle = (session.role === 'supervisor' || session.role === 'parent')
        ? ((session.centerMeta && session.centerMeta.name) || 'برنامج حلقات التحفيظ')
        : buildRoleProgramTitle(session.centerMeta && session.centerMeta.name, session.circles);
      const circlesOrgName = (session.centerMeta && session.centerMeta.organization) || '';
      const remCb = document.getElementById('chk-remember-mobile');
      if (!remCb || remCb.checked) {
        localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify({
          centerCode,
          pin,
          userName: effectiveUserName || '',
          role: effectiveRole || '',
          programTitle: progTitle,
          circlesOrgName: circlesOrgName,
          logo: (session.centerMeta && session.centerMeta.logo) || ''
        }));
      } else {
        localStorage.removeItem(SAVED_CREDS_KEY);
      }
      enterAppView();
      toast(`أهلاً بك ${session.userName}`);
    } catch (err) {
      errEl.textContent = err.message || 'تعذر الاتصال بالسحابة';
      errEl.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> دخول إلى حلقتي';
    }
  };

  function applyMobileHeaderBranding() {
    if (!session) return;
    const isSup = session.role === 'supervisor';
    const isParent = session.role === 'parent';
    document.body.classList.toggle('role-supervisor', isSup);
    document.body.classList.toggle('role-parent', isParent);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isParent ? '#4c1d95' : isSup ? '#1e3a8a' : '#064e3b');

    const progName = ((session.centerMeta && session.centerMeta.name) || 'برنامج حلقات التحفيظ').trim();
    const circlesOrgName = ((session.centerMeta && session.centerMeta.organization) || '').trim();
    const cleanUserName = String(session.userName || '').replace(/^(المشرف|المعلم)\s*:\s*/u, '').trim();

    const headerTitle = (isSup || isParent) ? progName : buildRoleProgramTitle(progName, session.circles);
    document.title = isParent ? `${progName} — بوابة ولي الأمر` : headerTitle;
    document.getElementById('m-user-title').textContent = headerTitle;
    document.getElementById('m-center-title').textContent = isParent
      ? (circlesOrgName ? `${circlesOrgName} — بوابة ولي الأمر` : 'بوابة ولي الأمر — متابعة الأبناء')
      : (circlesOrgName || (isSup ? 'إشراف ومتابعة الحلقات' : 'بوابة المعلم'));
    if (session.centerMeta && session.centerMeta.logo) document.getElementById('m-logo').src = session.centerMeta.logo;

    const rolePill = document.getElementById('m-role-pill');
    if (rolePill) {
      if (isParent) {
        const cnt = (session.students || []).length;
        rolePill.innerHTML = `<i class="fas fa-user-friends"></i> ولي الأمر (${cnt === 1 ? 'ابن واحد' : cnt + ' أبناء'}) • اطلاع فقط`;
      } else if (isSup) {
        rolePill.innerHTML = `<i class="fas fa-user-tie"></i> ${esc(cleanUserName ? `المشرف: ${cleanUserName}` : 'مشرف الحلقات')}`;
      } else if (session.role === 'admin') {
        rolePill.innerHTML = `<i class="fas fa-user-shield"></i> ${esc(cleanUserName || 'المشرف العام')}`;
      } else {
        rolePill.innerHTML = `<i class="fas fa-chalkboard-teacher"></i> ${esc(cleanUserName ? `المعلم: ${cleanUserName}` : 'معلم الحلقة')}`;
      }
    }
    const verPill = document.getElementById('m-version-pill');
    if (verPill) verPill.innerHTML = `<i class="fas fa-code-branch"></i> ${APP_VERSION_LABEL}`;
  }

  function populateMobileCircleSelect() {
    const sel = document.getElementById('m-circle-select');
    if (!sel || !session) return;
    const prev = sel.value;
    const circles = session.circles || [];
    let html = '';
    if ((session.role === 'supervisor' || session.role === 'admin') && circles.length > 1) {
      html += '<option value="all">جميع الحلقات المسندة</option>';
    }
    html += circles.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    if (!html) html = '<option value="">لا توجد حلقة مسندة</option>';
    sel.innerHTML = html;
    if (prev && Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
  }

  // قفل التاريخ على اليوم الحالي فقط لغير المشرف العام (المعلم ومشرف الحلقات لا يرجعان للأيام السابقة أو القادمة)
  function isMobileAdmin() {
    return Boolean(session && session.role === 'admin');
  }

  function applyMobileDateRestriction() {
    const dateEl = document.getElementById('m-date-input');
    const prevBtn = document.getElementById('btn-m-date-prev');
    const nextBtn = document.getElementById('btn-m-date-next');
    const today = todayStr();
    const canChangeDate = isMobileAdmin();
    if (prevBtn) prevBtn.style.display = canChangeDate ? 'inline-flex' : 'none';
    if (nextBtn) nextBtn.style.display = canChangeDate ? 'inline-flex' : 'none';
    if (dateEl) {
      if (!canChangeDate) {
        dateEl.value = today;
        dateEl.min = today;
        dateEl.max = today;
        dateEl.disabled = true;
        dateEl.style.opacity = '0.92';
        dateEl.style.cursor = 'not-allowed';
        dateEl.title = 'التسجيل متاح لليوم الحالي فقط — الرجوع للأيام السابقة متاح للمشرف العام فقط';
      } else {
        dateEl.removeAttribute('min');
        dateEl.removeAttribute('max');
        dateEl.disabled = false;
        dateEl.style.opacity = '1';
        dateEl.style.cursor = 'pointer';
        dateEl.title = '';
        if (!dateEl.value) dateEl.value = today;
      }
    }
  }

  function getEffectiveMobileDate() {
    const today = todayStr();
    if (!isMobileAdmin()) {
      const dateEl = document.getElementById('m-date-input');
      if (dateEl && dateEl.value !== today) {
        dateEl.value = today;
        dateEl.min = today;
        dateEl.max = today;
      }
      return today;
    }
    const el = document.getElementById('m-date-input');
    return (el && el.value) || today;
  }

  window.onMobileDateChange = function () {
    if (!isMobileAdmin()) {
      applyMobileDateRestriction();
      toast('التعامل متاح في اليوم الحالي فقط — الرجوع للأيام السابقة للمشرف العام فقط');
    }
    editingPointStudentId = null;
    renderMobileActiveView();
  };

  function enterAppView() {
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');

    if (!Array.isArray(session.teachers)) session.teachers = extractTeachersForSession(session.centerMeta, session.circles);
    if (!Array.isArray(session.teacherLogs)) session.teacherLogs = [];

    applyMobileHeaderBranding();
    applyMobileDateRestriction();

    populateMobileCircleSelect();

    const isSup = session.role === 'supervisor';
    const isAdmin = session.role === 'admin';
    const isParent = session.role === 'parent';
    const hdrControls = document.getElementById('m-header-controls');
    if (hdrControls) hdrControls.style.display = isParent ? 'none' : 'grid';

    const tchNav = document.getElementById('bnav-teachers_att');
    const attNav = document.getElementById('bnav-attendance');
    const ptsNav = document.getElementById('bnav-points');
    const sumNav = document.getElementById('bnav-summary');
    const pOvNav = document.getElementById('bnav-parent_overview');
    const pDyNav = document.getElementById('bnav-parent_daily');
    const pPtNav = document.getElementById('bnav-parent_points');
    const attLbl = document.getElementById('bnav-att-label');
    const sumLbl = document.getElementById('bnav-summary-label');
    const attActionBar = document.getElementById('m-att-action-bar');

    if (tchNav) tchNav.classList.toggle('hidden', isParent || !(isSup || isAdmin));
    if (attNav) attNav.classList.toggle('hidden', isParent);
    if (ptsNav) ptsNav.classList.toggle('hidden', isParent || isSup);
    if (sumNav) sumNav.classList.toggle('hidden', isParent);
    if (pOvNav) pOvNav.classList.toggle('hidden', !isParent);
    if (pDyNav) pDyNav.classList.toggle('hidden', !isParent);
    if (pPtNav) pPtNav.classList.toggle('hidden', !isParent);

    if (attLbl) attLbl.textContent = isSup ? 'حضور الطلاب' : 'الحضور والحفظ';
    if (sumLbl) sumLbl.textContent = isSup ? 'ملخص الحلقات' : 'الترتيب والطلاب';
    if (attActionBar) attActionBar.style.display = isSup ? 'none' : 'flex';

    if (isParent) {
      if ((session.students || []).length === 1) selectedParentStudentId = session.students[0].id;
      else if (selectedParentStudentId !== 'all' && !(session.students || []).some((s) => s.id === selectedParentStudentId)) {
        selectedParentStudentId = 'all';
      }
    }

    activeTab = isParent ? 'parent_overview' : isSup ? 'teachers_att' : 'attendance';
    switchMobileTab(activeTab);
    updateSyncPill();
    startMobileAutoSyncLoop();
  }

  window.shiftMobileDate = function (daysDelta) {
    if (!isMobileAdmin()) {
      applyMobileDateRestriction();
      toast('التعامل متاح في اليوم الحالي فقط — الرجوع للأيام السابقة للمشرف العام فقط');
      return;
    }
    const el = document.getElementById('m-date-input');
    const cur = el && el.value ? new Date(el.value + 'T12:00:00') : new Date();
    cur.setDate(cur.getDate() + daysDelta);
    const next = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    if (el) el.value = next;
    editingPointStudentId = null;
    renderMobileActiveView();
  };

  window.logoutMobile = function () {
    const cnt = pending.dailyLogs.length + pending.pointLogs.length;
    if (!confirm((cnt > 0 ? `يوجد ${cnt} تعديل لم يُرفع بعد! ` : '') + 'هل تريد تسجيل الخروج؟')) return;
    if (mobileSyncInterval) { clearInterval(mobileSyncInterval); mobileSyncInterval = null; }
    localStorage.removeItem(SESSION_KEY);
    session = null;
    document.body.classList.remove('role-supervisor', 'role-parent');
    document.getElementById('app-view').classList.add('hidden');
    document.getElementById('login-view').classList.remove('hidden');
    applySavedCredsToLoginForm();
  };

  window.switchMobileTab = function (tab) {
    activeTab = tab;
    editingPointStudentId = null;
    ['teachers_att', 'attendance', 'points', 'summary', 'parent_overview', 'parent_daily', 'parent_points'].forEach((t) => {
      const pEl = document.getElementById(`panel-${t}`);
      const nEl = document.getElementById(`bnav-${t}`);
      if (pEl) pEl.classList.toggle('active', t === tab);
      if (nEl) nEl.classList.toggle('active', t === tab);
    });
    renderMobileActiveView();
    // جلب لآخر البيانات السحابية عند التنقل بين التبويبات مع حماية من التكرار المفرط (أقل فاصل 5 ثوانٍ)
    const nowMs = Date.now();
    const hasOut = session && session.role !== 'parent' && (pending.dailyLogs.length + pending.pointLogs.length) > 0;
    if (session && navigator.onLine && !isSyncing && (hasOut || (nowMs - lastSyncFetchAt) >= 5000)) {
      syncMobileNow(false);
    }
  };

  function getSelectedCircleStudents() {
    const cId = document.getElementById('m-circle-select').value;
    return (session.students || []).filter((s) => !cId || cId === 'all' || s.circleId === cId);
  }

  function getSelectedCircleTeachers() {
    const cId = document.getElementById('m-circle-select').value;
    const allT = session.teachers || [];
    if (!cId || cId === 'all') return allT;
    return allT.filter((t) => {
      const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
      return cIds.includes(cId);
    });
  }

  function getCircleNameById(cid) {
    const c = (session.circles || []).find((x) => x.id === cid);
    return c ? c.name : '';
  }

  function getTeacherStatsMobile(teacherId) {
    let attended = 0, absent = 0;
    const seen = new Set();
    (session.teacherLogs || []).forEach((l) => {
      if (!l || l.teacherId !== teacherId || !l.date || seen.has(l.date)) return;
      seen.add(l.date);
      if (l.status === 'present' || l.status === 'late') attended++;
      else if (l.status === 'absent') absent++;
    });
    return { attended, absent };
  }

  window.renderMobileActiveView = function () {
    if (!session) return;
    updateMobileHijriBar();
    if (session.role === 'parent') {
      if (activeTab === 'parent_daily') renderParentDaily();
      else if (activeTab === 'parent_points') renderParentPoints();
      else renderParentOverview();
      return;
    }
    if (activeTab === 'teachers_att') renderMobileTeachersAttendance();
    else if (activeTab === 'attendance') renderMobileAttendance();
    else if (activeTab === 'points') renderMobilePoints();
    else renderMobileSummary();
  };

  // =========================================================================
  // بوابة ولي الأمر (اطلاع فقط — دمج جميع الأبناء بنفس رقم الجوال)
  // =========================================================================
  window.selectParentSon = function (studentId) {
    selectedParentStudentId = studentId || 'all';
    renderMobileActiveView();
  };

  function getParentDetailedStats(stId) {
    let present = 0, late = 0, absent = 0, excused = 0, hifzTotal = 0, hifzDays = 0, attPts = 0;
    const seenDates = new Set();
    (session.dailyLogs || []).forEach((l) => {
      if (!l || l.studentId !== stId || !l.date || seenDates.has(l.date)) return;
      seenDates.add(l.date);
      if (l.status === 'present') present++;
      else if (l.status === 'late') late++;
      else if (l.status === 'absent') absent++;
      else if (l.status === 'excused') excused++;
      attPts += calcMobileDayAttendancePoints(l);
      const sc = extractHifzScore(l);
      if (sc !== null) { hifzTotal += sc; hifzDays++; }
    });
    const activePts = getActivePointLogs().filter((p) => p.studentId === stId);
    const motivation = activePts.reduce((sum, p) => sum + (Number(p.points) || 0), 0);
    const hifzAvg = hifzDays > 0 ? Math.round((hifzTotal / hifzDays) * 10) / 10 : 0;
    return {
      present, late, absent, excused,
      attPts, hifzTotal, hifzDays, hifzAvg,
      motivation,
      grandTotal: attPts + hifzTotal + motivation
    };
  }

  function renderParentSonsSwitcher(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const sons = session.students || [];
    if (sons.length <= 1) { el.innerHTML = ''; return; }
    let html = `<button type="button" class="parent-son-pill ${selectedParentStudentId === 'all' ? 'active' : ''}" onclick="selectParentSon('all')"><i class="fas fa-users"></i> جميع الأبناء (${sons.length})</button>`;
    sons.forEach((s) => {
      const cName = getCircleNameById(s.circleId);
      html += `<button type="button" class="parent-son-pill ${selectedParentStudentId === s.id ? 'active' : ''}" onclick="selectParentSon('${esc(s.id)}')"><i class="fas fa-user-graduate"></i> ${esc(s.name)}${cName ? ` — ${esc(cName)}` : ''}</button>`;
    });
    el.innerHTML = html;
  }

  function getFilteredParentSons() {
    const sons = session.students || [];
    if (selectedParentStudentId === 'all' || sons.length <= 1) return sons;
    return sons.filter((s) => s.id === selectedParentStudentId);
  }

  function renderParentOverview() {
    renderParentSonsSwitcher('parent-sons-switcher-overview');
    const wrap = document.getElementById('m-parent-overview-list');
    if (!wrap) return;
    const sons = getFilteredParentSons();
    const banner = `
      <div style="background:#f5f3ff;border:1.5px solid #c4b5fd;border-radius:0.85rem;padding:0.65rem 0.85rem;margin-bottom:0.75rem;font-size:0.8rem;color:#4c1d95;font-weight:700;">
        <i class="fas fa-eye" style="color:#6d28d9;"></i>
        بوابة ولي الأمر (للاطلاع فقط) — متابعة الحضور والتأخر والغياب والاستئذان والحفظ ونقاط التميز والمجموع الكلي.
      </div>
    `;
    if (sons.length === 0) {
      wrap.innerHTML = banner + '<div class="student-card" style="text-align:center;color:var(--muted);padding:1.5rem;">لا يوجد أبناء مرتبطون بهذا الرقم حالياً.</div>';
      return;
    }

    wrap.innerHTML = banner + sons.map((st) => {
      const cName = getCircleNameById(st.circleId) || 'غير مسند لحلقة';
      const d = getParentDetailedStats(st.id);
      return `
        <div class="student-card" style="border-top:4px solid #6d28d9;">
          <div class="sc-head" style="align-items:flex-start;margin-bottom:0.75rem;">
            <div>
              <div class="sc-name" style="color:#4c1d95;font-size:1.05rem;"><i class="fas fa-user-graduate" style="color:#6d28d9;margin-left:5px;"></i>${esc(st.name)}</div>
              <div style="font-size:0.78rem;color:#6d28d9;font-weight:800;margin-top:3px;"><i class="fas fa-mosque"></i> ${esc(cName)}</div>
            </div>
            <div style="text-align:center;background:linear-gradient(135deg,#fef3c7,#fde68a);border:1.5px solid #f59e0b;border-radius:0.85rem;padding:0.4rem 0.8rem;">
              <div style="font-size:0.68rem;color:#92400e;font-weight:800;">المجموع الكلي</div>
              <div style="font-size:1.25rem;color:#78350f;font-weight:900;line-height:1.15;">${d.grandTotal}</div>
            </div>
          </div>

          <div class="parent-att-grid">
            <div class="parent-att-box" style="background:#ecfdf5;border-color:#a7f3d0;color:#065f46;">
              <strong>${d.present}</strong><span>حضور</span>
            </div>
            <div class="parent-att-box" style="background:#fffbeb;border-color:#fde68a;color:#92400e;">
              <strong>${d.late}</strong><span>تأخر</span>
            </div>
            <div class="parent-att-box" style="background:#fef2f2;border-color:#fecaca;color:#991b1b;">
              <strong>${d.absent}</strong><span>غياب</span>
            </div>
            <div class="parent-att-box" style="background:#eff6ff;border-color:#bfdbfe;color:#1e40af;">
              <strong>${d.excused}</strong><span>استئذان</span>
            </div>
          </div>

          <div class="stat-row" style="margin-bottom:0;">
            <div class="mini-stat" style="background:#f8fafc;">
              <strong style="color:#047857;font-size:1.1rem;">${d.attPts}</strong>
              <span>نقاط الحضور</span>
            </div>
            <div class="mini-stat" style="background:#f8fafc;">
              <strong style="color:#0284c7;font-size:1.1rem;">${d.hifzTotal}</strong>
              <span>الحفظ (متوسط ${d.hifzAvg}/10)</span>
            </div>
            <div class="mini-stat" style="background:#f8fafc;">
              <strong style="color:#d97706;font-size:1.1rem;">${d.motivation}</strong>
              <span>نقاط التميز</span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderParentDaily() {
    renderParentSonsSwitcher('parent-sons-switcher-daily');
    const wrap = document.getElementById('m-parent-daily-list');
    if (!wrap) return;
    const sons = getFilteredParentSons();
    if (sons.length === 0) {
      wrap.innerHTML = '<div class="student-card" style="text-align:center;color:var(--muted);">لا توجد سجلات يومية بعد.</div>';
      return;
    }

    const activePts = getActivePointLogs();
    const statusMap = {
      present: { label: 'حاضر ✓', bg: '#dcfce7', color: '#166534' },
      late: { label: 'متأخر', bg: '#fef3c7', color: '#92400e' },
      absent: { label: 'غائب', bg: '#fee2e2', color: '#991b1b' },
      excused: { label: 'مستأذن', bg: '#e0f2fe', color: '#075985' }
    };

    wrap.innerHTML = sons.map((st) => {
      const cName = getCircleNameById(st.circleId) || '---';
      const datesSet = new Set();
      const logByDate = new Map();
      (session.dailyLogs || []).forEach((l) => {
        if (l && l.studentId === st.id && l.date) { datesSet.add(l.date); logByDate.set(l.date, l); }
      });
      const ptsByDate = new Map();
      activePts.forEach((p) => {
        if (p && p.studentId === st.id && p.date) {
          datesSet.add(p.date);
          if (!ptsByDate.has(p.date)) ptsByDate.set(p.date, []);
          ptsByDate.get(p.date).push(p);
        }
      });
      const sortedDates = Array.from(datesSet).sort((a, b) => b.localeCompare(a));
      const d = getParentDetailedStats(st.id);

      const daysHtml = sortedDates.length === 0
        ? '<div style="text-align:center;color:var(--muted);font-size:0.82rem;padding:0.9rem;">لا توجد أيام مسجلة بعد لهذا الطالب.</div>'
        : sortedDates.map((dt) => {
            const log = logByDate.get(dt) || null;
            const dayPts = ptsByDate.get(dt) || [];
            const stInfo = log && statusMap[log.status] ? statusMap[log.status] : { label: 'غير مسجل', bg: '#f1f5f9', color: '#64748b' };
            const attP = log ? calcMobileDayAttendancePoints(log) : 0;
            const sc = log ? extractHifzScore(log) : null;
            const ptsSum = dayPts.reduce((a, x) => a + (Number(x.points) || 0), 0);
            const dayTotal = attP + (sc !== null ? sc : 0) + ptsSum;

            return `
              <div class="parent-day-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:0.45rem;flex-wrap:wrap;">
                  <strong style="font-size:0.84rem;color:#4c1d95;"><i class="fas fa-calendar-day" style="color:#d97706;"></i> ${esc(formatHijriDate(dt, true))}</strong>
                  <div style="display:flex;gap:5px;align-items:center;">
                    <span style="background:${stInfo.bg};color:${stInfo.color};padding:2px 9px;border-radius:999px;font-size:0.75rem;font-weight:800;">${stInfo.label}${log ? ` (+${attP})` : ''}</span>
                    <span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:900;">المجموع: ${dayTotal}</span>
                  </div>
                </div>
                <div style="font-size:0.8rem;color:#334155;line-height:1.7;">
                  ${sc !== null ? `<div><i class="fas fa-quran" style="color:#047857;"></i> <strong>الحفظ:</strong> ${sc}/10${log && log.hifzSurah ? ` — ${esc(log.hifzSurah)}` : ''}</div>` : (log && log.hifzSurah ? `<div><i class="fas fa-quran" style="color:#047857;"></i> <strong>الحفظ:</strong> ${esc(log.hifzSurah)}</div>` : '')}
                  ${log && log.reviewText ? `<div><i class="fas fa-book-open" style="color:#0284c7;"></i> <strong>المراجعة:</strong> ${esc(log.reviewText)}</div>` : ''}
                  ${dayPts.length > 0 ? `<div><i class="fas fa-star" style="color:#d97706;"></i> <strong>نقاط التميز:</strong> ${dayPts.map((p) => `${esc(p.criteriaName || 'تميز')} (+${p.points})`).join('، ')}</div>` : ''}
                  ${log && log.notes ? `<div style="color:#64748b;"><i class="fas fa-comment-alt"></i> <strong>ملاحظة:</strong> ${esc(log.notes)}</div>` : ''}
                </div>
              </div>
            `;
          }).join('');

      return `
        <div class="student-card">
          <div class="sc-head">
            <div>
              <div class="sc-name" style="color:#4c1d95;">${esc(st.name)}</div>
              <div style="font-size:0.76rem;color:#6d28d9;font-weight:700;">${esc(cName)} • ${sortedDates.length} يوم مسجل</div>
            </div>
            <span class="pts-badge">الإجمالي: ${d.grandTotal}</span>
          </div>
          ${daysHtml}
        </div>
      `;
    }).join('');
  }

  function renderParentPoints() {
    renderParentSonsSwitcher('parent-sons-switcher-points');
    const wrap = document.getElementById('m-parent-points-list');
    if (!wrap) return;
    const sons = getFilteredParentSons();
    const activePts = getActivePointLogs();

    if (sons.length === 0) {
      wrap.innerHTML = '<div class="student-card" style="text-align:center;color:var(--muted);">لا توجد نقاط تميز بعد.</div>';
      return;
    }

    wrap.innerHTML = sons.map((st) => {
      const list = activePts
        .filter((p) => p.studentId === st.id)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
      const total = list.reduce((a, x) => a + (Number(x.points) || 0), 0);

      const rowsHtml = list.length === 0
        ? '<div style="text-align:center;color:var(--muted);font-size:0.82rem;padding:0.85rem;">لم تُسجل نقاط تميز بعد.</div>'
        : list.map((p) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0.55rem 0.7rem;background:#faf5ff;border:1px solid #e9d5ff;border-radius:0.7rem;margin-bottom:0.45rem;">
              <div>
                <div style="font-weight:800;font-size:0.85rem;color:#4c1d95;">⭐ ${esc(p.criteriaName || p.note || 'نقطة تميز')}</div>
                <div style="font-size:0.74rem;color:#64748b;">${esc(formatHijriDate(p.date, true))}</div>
              </div>
              <span class="pts-badge">+${Number(p.points) || 0}</span>
            </div>
          `).join('');

      return `
        <div class="student-card">
          <div class="sc-head">
            <div class="sc-name" style="color:#4c1d95;">${esc(st.name)}</div>
            <span class="pts-badge"><i class="fas fa-star"></i> مجموع التميز: ${total}</span>
          </div>
          ${rowsHtml}
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // 0. شاشة تحضير المعلمين (لمشرف الحلقات والمشرف العام)
  // =========================================================================
  function renderMobileTeachersAttendance() {
    const date = getEffectiveMobileDate();
    const list = getSelectedCircleTeachers();
    const wrap = document.getElementById('m-teachers-att-list');
    if (!wrap) return;

    const banner = `
      <div style="background:#eff6ff;border:1.5px solid #93c5fd;border-radius:0.85rem;padding:0.65rem 0.85rem;margin-bottom:0.75rem;font-size:0.8rem;color:#1e3a8a;font-weight:700;">
        <i class="fas fa-user-tie" style="color:#1d4ed8;"></i>
        تحضير معلمي الحلقات — <strong>${esc(formatHijriDate(date, true))}</strong> (يُحفظ ويُرفع تلقائياً للمشرف العام).
      </div>
    `;

    if (list.length === 0) {
      wrap.innerHTML = banner + '<div class="student-card" style="text-align:center;color:var(--muted);padding:1.4rem;">لا يوجد معلمون مسندون في هذه الحلقات بعد.<br><small>تأكد من مزامنة برنامج المشرف العام لرفع أسماء المعلمين.</small></div>';
      return;
    }

    wrap.innerHTML = banner + list.map((t) => {
      const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
      const cNames = cIds.map(getCircleNameById).filter(Boolean).join('، ') || 'حلقة غير محددة';
      const log = (session.teacherLogs || []).find((l) => l.teacherId === t.id && l.date === date) || null;
      const status = (log && log.status) || '';
      const stats = getTeacherStatsMobile(t.id);
      const statusArabic = status === 'present' ? 'حاضر ✓' : status === 'absent' ? 'غائب' : status === 'late' ? 'متأخر' : status === 'excused' ? 'مستأذن' : '';

      return `
        <div class="student-card" id="mtcard-${esc(t.id)}">
          <div class="sc-head" style="align-items:flex-start;">
            <div>
              <div class="sc-name" style="color:#1e3a8a;"><i class="fas fa-chalkboard-teacher" style="color:#1d4ed8;margin-left:4px;"></i> ${esc(t.name)}</div>
              <div class="teacher-circle-pill"><i class="fas fa-mosque"></i> الحلقة: ${esc(cNames)}</div>
            </div>
            <div style="text-align:left;font-size:0.74rem;font-weight:800;">
              <span style="display:inline-block;background:#dcfce7;color:#166534;padding:2px 7px;border-radius:999px;">حضور: ${stats.attended}</span>
              <span style="display:inline-block;background:${stats.absent > 0 ? '#fee2e2' : '#e0f2fe'};color:${stats.absent > 0 ? '#991b1b' : '#075985'};padding:2px 7px;border-radius:999px;margin-top:3px;">غياب: ${stats.absent}</span>
            </div>
          </div>

          ${statusArabic ? `
            <div style="background:${status === 'absent' ? '#fef2f2' : '#eff6ff'};border:1px solid ${status === 'absent' ? '#fca5a5' : '#93c5fd'};border-radius:0.6rem;padding:0.35rem 0.65rem;margin-bottom:0.55rem;font-size:0.78rem;font-weight:800;color:${status === 'absent' ? '#991b1b' : '#1e40af'};">
              الحالة المسجلة (${esc(formatHijriDate(date, true))}): ${statusArabic}
            </div>
          ` : ''}

          <div class="att-grid">
            <button type="button" class="att-btn present ${status === 'present' ? 'active' : ''}" onclick="mSetTeacherStatus('${esc(t.id)}','${date}','present')">حاضر</button>
            <button type="button" class="att-btn absent ${status === 'absent' ? 'active' : ''}" onclick="mSetTeacherStatus('${esc(t.id)}','${date}','absent')">غائب</button>
            <button type="button" class="att-btn late ${status === 'late' ? 'active' : ''}" onclick="mSetTeacherStatus('${esc(t.id)}','${date}','late')">متأخر</button>
            <button type="button" class="att-btn excused ${status === 'excused' ? 'active' : ''}" onclick="mSetTeacherStatus('${esc(t.id)}','${date}','excused')">مستأذن</button>
          </div>

          <div style="display:flex;gap:6px;align-items:center;">
            <input type="text" id="mtnote-${esc(t.id)}" class="m-input" style="flex:1;" placeholder="ملاحظة حول المعلم (اختياري)..." value="${esc((log && log.notes) || '')}">
            <button type="button" onclick="mSaveTeacherNote('${esc(t.id)}','${date}')" style="padding:0.5rem 0.8rem;border-radius:0.6rem;border:none;background:#1d4ed8;color:#fff;font-weight:800;font-size:0.8rem;cursor:pointer;white-space:nowrap;">
              <i class="fas fa-save"></i> حفظ
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  function upsertMobileTeacherLog(teacherId, date, patch) {
    const t = (session.teachers || []).find((x) => x.id === teacherId);
    if (!t) return;
    const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
    const primaryCircleId = cIds[0] || ((session.circles && session.circles[0] && session.circles[0].id) || '');
    const logId = `${teacherId}_${date}`;
    const nowIso = new Date().toISOString();

    if (!Array.isArray(session.teacherLogs)) session.teacherLogs = [];
    let log = session.teacherLogs.find((l) => l.teacherId === teacherId && l.date === date);
    if (!log) {
      log = {
        id: logId,
        teacherId,
        circleId: primaryCircleId,
        date,
        status: 'present',
        notes: '',
        recordedBy: session.userName || 'مشرف الحلقات',
        updatedAt: nowIso
      };
      session.teacherLogs.push(log);
    }
    Object.assign(log, patch, { id: logId, recordedBy: session.userName || 'مشرف الحلقات', updatedAt: nowIso });

    // ترميز سجل تحضير المعلم داخل قناة TATT_ السحابية لضمان المزامنة الفورية مع المشرف العام
    const anchorStudent = (session.students || []).find((s) => cIds.includes(s.circleId)) || (session.students || [])[0] || null;
    if (anchorStudent) {
      const encodedId = `TATT_${teacherId}_${date}`;
      const encodedRow = {
        id: encodedId,
        studentId: anchorStudent.id,
        circleId: anchorStudent.circleId || primaryCircleId,
        date,
        status: log.status,
        hifzSurah: `TCH_ATT:${teacherId}:${primaryCircleId}`,
        hifzGrade: '',
        reviewText: '',
        reviewGrade: '',
        notes: log.notes || '',
        recordedBy: log.recordedBy,
        updatedAt: nowIso
      };
      const pIdx = pending.dailyLogs.findIndex((x) => x.id === encodedId);
      if (pIdx >= 0) pending.dailyLogs[pIdx] = encodedRow;
      else pending.dailyLogs.push(encodedRow);
    }
    persistLocal();
  }

  window.mSetTeacherStatus = function (teacherId, date, status) {
    date = isMobileAdmin() ? date : todayStr();
    const noteEl = document.getElementById(`mtnote-${teacherId}`);
    const patch = { status };
    if (noteEl) patch.notes = noteEl.value.trim();
    upsertMobileTeacherLog(teacherId, date, patch);
    renderMobileTeachersAttendance();
    const labelMap = { present: 'حاضر', absent: 'غائب', late: 'متأخر', excused: 'مستأذن' };
    toast(`تم تسجيل المعلم (${labelMap[status] || status}) ✓`);
    scheduleAutoMobileSync();
  };

  window.mSaveTeacherNote = function (teacherId, date) {
    date = isMobileAdmin() ? date : todayStr();
    const noteEl = document.getElementById(`mtnote-${teacherId}`);
    const existing = (session.teacherLogs || []).find((l) => l.teacherId === teacherId && l.date === date);
    upsertMobileTeacherLog(teacherId, date, {
      status: (existing && existing.status) || 'present',
      notes: noteEl ? noteEl.value.trim() : ''
    });
    renderMobileTeachersAttendance();
    toast('✓ تم حفظ تحضير المعلم وملاحظته');
    syncMobileNow(false);
  };

  window.mobileMarkAllTeachersPresent = function () {
    const date = getEffectiveMobileDate();
    const list = getSelectedCircleTeachers();
    if (list.length === 0) return toast('لا يوجد معلمون لتحضيرهم');
    list.forEach((t) => upsertMobileTeacherLog(t.id, date, { status: 'present' }));
    renderMobileTeachersAttendance();
    toast(`✓ تم تحضير ${list.length} معلماً كـ حاضر`);
    scheduleAutoMobileSync();
  };

  function calcMobileDayAttendancePoints(log) {
    if (!log || !log.status) return 0;
    if (log.status === 'present') return 10;
    if (log.status === 'late') return 7;
    if (log.status === 'absent') return 0;
    if (log.status === 'excused') {
      const sc = extractHifzScore(log);
      if (sc !== null && sc > 5) return 10;
      if (sc !== null && sc >= 1 && sc <= 5) return 2;
      return 0;
    }
    return 0;
  }

  function getStudentTotals(stId) {
    let attended = 0, absences = 0, hifzTotal = 0, attPts = 0;
    const seenDates = new Set();
    (session.dailyLogs || []).forEach((l) => {
      if (l.studentId !== stId || !l.date || seenDates.has(l.date)) return;
      seenDates.add(l.date);
      if (l.status === 'present' || l.status === 'late') attended++;
      else if (l.status === 'absent') absences++;
      attPts += calcMobileDayAttendancePoints(l);
      const sc = extractHifzScore(l);
      if (sc !== null) hifzTotal += sc;
    });
    const activePts = getActivePointLogs();
    const motivation = activePts.reduce((sum, p) => sum + (p.studentId === stId ? (Number(p.points) || 0) : 0), 0);
    return { attended, absences, attPts, hifzTotal, motivation, grandTotal: attPts + hifzTotal + motivation };
  }

  // =========================================================================
  // 1. شاشة الحضور وتقييم الحفظ والملاحظات (يُمنع الحفظ للطالب الغائب)
  // =========================================================================
  function renderMobileAttendance() {
    const date = getEffectiveMobileDate();
    const list = getSelectedCircleStudents();
    const wrap = document.getElementById('m-attendance-list');
    const isReadOnly = session.role === 'supervisor';

    const supNotice = isReadOnly ? `
      <div style="background:#eff6ff;border:1.5px solid #93c5fd;border-radius:0.85rem;padding:0.65rem 0.85rem;margin-bottom:0.75rem;font-size:0.8rem;color:#1e3a8a;font-weight:700;">
        <i class="fas fa-eye" style="color:#1d4ed8;"></i>
        متابعة حركة حضور الطلاب — <strong>${esc(formatHijriDate(date, true))}</strong> (للاطلاع فقط).
      </div>
    ` : '';

    if (list.length === 0) {
      wrap.innerHTML = supNotice + '<div class="student-card" style="text-align:center;color:var(--muted);">لا يوجد طلاب في هذه الحلقة حالياً.</div>';
      return;
    }

    wrap.innerHTML = supNotice + list.map((st) => {
      const log = (session.dailyLogs || []).find((l) => l.studentId === st.id && l.date === date) || null;
      const status = (log && log.status) || '';
      const isAbsent = status === 'absent';
      const score = isAbsent ? null : extractHifzScore(log);
      const totals = getStudentTotals(st.id);
      const dis = isReadOnly ? 'disabled' : '';
      const hifzDis = (isReadOnly || isAbsent) ? 'disabled' : '';
      const isSaved = Boolean(log && (log.status || score !== null || log.hifzSurah || log.notes));
      const cName = getCircleNameById(st.circleId);

      if (isReadOnly) {
        const stBadge = status === 'present' ? '<span style="background:#dcfce7;color:#166534;padding:3px 10px;border-radius:999px;font-size:0.78rem;font-weight:800;">حاضر ✓</span>'
          : status === 'absent' ? '<span style="background:#fee2e2;color:#991b1b;padding:3px 10px;border-radius:999px;font-size:0.78rem;font-weight:800;">غائب</span>'
          : status === 'late' ? '<span style="background:#fef3c7;color:#92400e;padding:3px 10px;border-radius:999px;font-size:0.78rem;font-weight:800;">متأخر</span>'
          : status === 'excused' ? '<span style="background:#e0f2fe;color:#075985;padding:3px 10px;border-radius:999px;font-size:0.78rem;font-weight:800;">مستأذن</span>'
          : '<span style="background:#f1f5f9;color:#64748b;padding:3px 10px;border-radius:999px;font-size:0.78rem;font-weight:800;">لم يُحضّر بعد</span>';
        return `
          <div class="student-card">
            <div class="sc-head" style="margin-bottom:0.35rem;">
              <div>
                <div class="sc-name">${esc(st.name)}</div>
                ${cName ? `<div style="font-size:0.76rem;color:#1d4ed8;font-weight:700;">الحلقة: ${esc(cName)}</div>` : ''}
              </div>
              ${stBadge}
            </div>
            <div style="font-size:0.79rem;color:var(--muted);display:flex;gap:12px;flex-wrap:wrap;">
              <span>إجمالي الحضور: <strong style="color:#059669;">${totals.attended} يوم</strong></span>
              <span>إجمالي الغياب: <strong style="color:${totals.absences > 0 ? '#dc2626' : '#059669'};">${totals.absences}</strong></span>
              <span>التميز الكلي: <strong style="color:#b45309;">${totals.grandTotal}</strong></span>
            </div>
          </div>
        `;
      }

      let scoreOpts = '<option value="">درجة الحفظ (0 إلى 10)</option>';
      for (let sc = 10; sc >= 0; sc--) {
        scoreOpts += `<option value="${sc}" ${score === sc ? 'selected' : ''}>${sc} / 10</option>`;
      }

      const savedSummaryBanner = isSaved ? `
        <div style="background:${isAbsent ? '#fef2f2' : '#ecfdf5'};border:1px solid ${isAbsent ? '#fca5a5' : '#86efac'};border-radius:0.65rem;padding:0.42rem 0.65rem;margin-bottom:0.55rem;font-size:0.78rem;color:${isAbsent ? '#991b1b' : '#065f46'};font-weight:700;display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;">
          <span>✓ محفوظ (${esc(formatHijriDate(date, true))}): ${status === 'present' ? 'حاضر (+10)' : status === 'absent' ? 'غائب (0 — لا يُقبل حفظ أو تميز)' : status === 'late' ? 'متأخر (+7)' : status === 'excused' ? (score !== null && score > 5 ? 'مستأذن (+10)' : score !== null && score >= 1 ? 'مستأذن (+2)' : 'مستأذن (0)') : 'مسجل'}</span>
          <span>${!isAbsent && score !== null ? `الدرجة: ${score}/10` : ''}${!isAbsent && log.hifzSurah ? ` • ${esc(log.hifzSurah)}` : ''}</span>
        </div>
      ` : '';

      return `
        <div class="student-card" id="mcard-${esc(st.id)}">
          <div class="sc-head">
            <span class="sc-name">${esc(st.name)}</span>
            <span class="pts-badge"><i class="fas fa-trophy"></i> ${totals.grandTotal}</span>
          </div>
          ${savedSummaryBanner}
          <div class="att-grid">
            <button type="button" ${dis} class="att-btn present ${status === 'present' ? 'active' : ''}" onclick="mSetStatus('${st.id}','${date}','present')">حاضر</button>
            <button type="button" ${dis} class="att-btn absent ${status === 'absent' ? 'active' : ''}" onclick="mSetStatus('${st.id}','${date}','absent')">غائب</button>
            <button type="button" ${dis} class="att-btn late ${status === 'late' ? 'active' : ''}" onclick="mSetStatus('${st.id}','${date}','late')">متأخر</button>
            <button type="button" ${dis} class="att-btn excused ${status === 'excused' ? 'active' : ''}" onclick="mSetStatus('${st.id}','${date}','excused')">مستأذن</button>
          </div>
          ${!isReadOnly ? (isAbsent ? `
            <div style="background:#fef2f2;border:1px dashed #f87171;border-radius:0.65rem;padding:0.55rem;text-align:center;color:#991b1b;font-size:0.8rem;font-weight:800;margin-bottom:0.45rem;">
              <i class="fas fa-ban"></i> الطالب غائب اليوم — لا يمكن إدخال درجة حفظ أو نقاط تميز له
            </div>
            <input type="text" id="mnotes-${esc(st.id)}" class="m-input" placeholder="ملاحظة حول الغياب (اختياري)..." value="${esc((log && log.notes) || '')}">
            <button type="button" onclick="saveStudentMobileCard('${st.id}','${date}')" style="width:100%;margin-top:0.35rem;padding:0.52rem;border-radius:0.65rem;border:none;background:#991b1b;color:#fff;font-weight:800;font-size:0.84rem;cursor:pointer;">
              <i class="fas fa-save"></i> حفظ حالة الغياب والملاحظة
            </button>
          ` : `
            <div class="hifz-row">
              <input type="text" ${hifzDis} id="msurah-${esc(st.id)}" class="m-input" placeholder="السورة والآيات (مثال: النبأ 1-15)" value="${esc((log && log.hifzSurah) || '')}">
              <select ${hifzDis} id="mscore-${esc(st.id)}" class="m-input" style="font-weight:800;color:${score !== null && score >= 8 ? '#047857' : '#92400e'};">${scoreOpts}</select>
            </div>
            <div class="hifz-row" style="grid-template-columns:1fr 1fr;">
              <input type="text" ${hifzDis} id="mrev-${esc(st.id)}" class="m-input" placeholder="المراجعة اليوم..." value="${esc((log && log.reviewText) || '')}">
              <input type="text" id="mnotes-${esc(st.id)}" class="m-input" placeholder="ملاحظات المعلم..." value="${esc((log && log.notes) || '')}">
            </div>
            <button type="button" onclick="saveStudentMobileCard('${st.id}','${date}')" style="width:100%;margin-top:0.35rem;padding:0.55rem;border-radius:0.65rem;border:none;background:linear-gradient(135deg,#047857,#065f46);color:#fff;font-weight:800;font-size:0.86rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;">
              <i class="fas fa-save"></i> ${isSaved ? 'حفظ التعديلات ليوم ' + date : 'حفظ الحضور والدرجة والملاحظات'}
            </button>
          `) : `<div style="font-size:0.8rem;color:var(--muted);">أيام الحضور: <strong>${totals.attended}</strong> | الغياب: <strong>${totals.absences}</strong></div>`}
        </div>
      `;
    }).join('');
  }

  function upsertMobileDaily(stId, date, patch) {
    const st = (session.students || []).find((s) => s.id === stId);
    if (!st) return;
    const logId = `${stId}_${date}`;
    let log = session.dailyLogs.find((l) => l.studentId === stId && l.date === date);
    if (!log) {
      log = {
        id: logId, studentId: st.id, circleId: st.circleId || '', date,
        status: 'present', hifzSurah: '', hifzGrade: '', hifzScore: '',
        reviewText: '', reviewGrade: '', notes: '',
        recordedBy: session.userName, updatedAt: new Date().toISOString()
      };
      session.dailyLogs.push(log);
    }
    Object.assign(log, patch, { id: logId, recordedBy: session.userName, updatedAt: new Date().toISOString() });
    const pIdx = pending.dailyLogs.findIndex((x) => x.id === logId);
    if (pIdx >= 0) pending.dailyLogs[pIdx] = log;
    else pending.dailyLogs.push(log);
    persistLocal();
  }

  window.mSetStatus = function (stId, date, status) {
    if (session.role === 'supervisor') return;
    date = isMobileAdmin() ? date : todayStr();
    const surahEl = document.getElementById(`msurah-${stId}`);
    const scoreEl = document.getElementById(`mscore-${stId}`);
    const revEl = document.getElementById(`mrev-${stId}`);
    const notesEl = document.getElementById(`mnotes-${stId}`);

    if (status === 'absent') {
      // في حال الغياب تُمسح درجة الحفظ ونقطة التميز لهذا اليوم تلقائياً
      upsertMobileDaily(stId, date, {
        status: 'absent',
        hifzSurah: '', hifzScore: '', hifzGrade: '', reviewGrade: '', reviewText: '',
        notes: notesEl ? notesEl.value.trim() : ''
      });
      const dayPt = getStudentDayPointLog(stId, date);
      if (dayPt) revokePointRecord(dayPt);
      persistLocal();
      renderMobileAttendance();
      toast('تم تسجيل غائب (لا يُقبل رصد حفظ أو تميز للغائب)');
      scheduleAutoMobileSync();
      return;
    }

    const patch = { status };
    if (surahEl) patch.hifzSurah = surahEl.value.trim();
    if (revEl) patch.reviewText = revEl.value.trim();
    if (notesEl) patch.notes = notesEl.value.trim();
    if (scoreEl && scoreEl.value !== '') {
      const n = Math.max(0, Math.min(10, Number(scoreEl.value) || 0));
      patch.hifzScore = n;
      patch.hifzGrade = formatHifzGradeWithScore(n);
      patch.reviewGrade = `SCORE:${n}`;
    }
    upsertMobileDaily(stId, date, patch);
    renderMobileAttendance();
    scheduleAutoMobileSync();
  };

  window.saveStudentMobileCard = function (stId, date, silent) {
    if (session.role === 'supervisor') return;
    date = isMobileAdmin() ? date : todayStr();
    const existing = (session.dailyLogs || []).find((l) => l.studentId === stId && l.date === date);
    const isAbsent = existing && existing.status === 'absent';
    const notesEl = document.getElementById(`mnotes-${stId}`);

    if (isAbsent) {
      upsertMobileDaily(stId, date, {
        status: 'absent', hifzSurah: '', hifzScore: '', hifzGrade: '', reviewGrade: '', reviewText: '',
        notes: notesEl ? notesEl.value.trim() : ''
      });
      if (!silent) {
        renderMobileAttendance();
        toast(`✓ تم حفظ الغياب والملاحظة ليوم ${date}`);
        syncMobileNow(false);
      }
      return;
    }

    const surahEl = document.getElementById(`msurah-${stId}`);
    const scoreEl = document.getElementById(`mscore-${stId}`);
    const revEl = document.getElementById(`mrev-${stId}`);
    const rawScore = scoreEl ? scoreEl.value : '';
    const hasScore = rawScore !== '';
    const numScore = hasScore ? Math.max(0, Math.min(10, Number(rawScore) || 0)) : '';

    upsertMobileDaily(stId, date, {
      status: (existing && existing.status) || 'present',
      hifzSurah: surahEl ? surahEl.value.trim() : '',
      hifzScore: numScore,
      hifzGrade: hasScore ? formatHifzGradeWithScore(numScore) : '',
      reviewGrade: hasScore ? `SCORE:${numScore}` : '',
      reviewText: revEl ? revEl.value.trim() : '',
      notes: notesEl ? notesEl.value.trim() : ''
    });
    if (!silent) {
      renderMobileAttendance();
      const st = (session.students || []).find((s) => s.id === stId);
      toast(`✓ تم حفظ بيانات ${st ? st.name : 'الطالب'} ليوم ${date}`);
      syncMobileNow(false);
    }
  };

  window.saveAllMobileAttendanceCards = function () {
    if (session.role === 'supervisor') return syncMobileNow(true);
    const date = getEffectiveMobileDate();
    const list = getSelectedCircleStudents();
    list.forEach((st) => {
      const existing = (session.dailyLogs || []).find((l) => l.studentId === st.id && l.date === date);
      const surahEl = document.getElementById(`msurah-${st.id}`);
      const scoreEl = document.getElementById(`mscore-${st.id}`);
      const revEl = document.getElementById(`mrev-${st.id}`);
      const notesEl = document.getElementById(`mnotes-${st.id}`);
      if (existing || (surahEl && surahEl.value.trim()) || (scoreEl && scoreEl.value !== '') || (revEl && revEl.value.trim()) || (notesEl && notesEl.value.trim())) {
        window.saveStudentMobileCard(st.id, date, true);
      }
    });
    renderMobileAttendance();
    toast('✓ تم حفظ جميع التعديلات وجاري الرفع للسحابة...');
    syncMobileNow(true);
  };

  window.mobileMarkAllPresent = function () {
    if (session.role === 'supervisor') return toast('صلاحية مشرف الحلقات للمتابعة فقط');
    const date = getEffectiveMobileDate();
    const list = getSelectedCircleStudents();
    list.forEach((st) => upsertMobileDaily(st.id, date, { status: 'present' }));
    renderMobileAttendance();
    toast(`تم تحضير ${list.length} طالباً (+10 نقاط لكل طالب)`);
    scheduleAutoMobileSync();
  };

  // =========================================================================
  // 2. شاشة نقاط التميز (قائمة منسدلة + ظهور الصيغة المختارة عند اسم الطالب + منع للغائب)
  // =========================================================================
  function renderMobilePoints() {
    const date = getEffectiveMobileDate();
    const list = getSelectedCircleStudents().map((s) => ({
      student: s,
      totals: getStudentTotals(s.id),
      absentToday: isStudentAbsentOnDate(s.id, date),
      todayPoint: getStudentDayPointLog(s.id, date)
    })).sort((a, b) => b.totals.motivation - a.totals.motivation);

    const wrap = document.getElementById('m-points-list');
    if (list.length === 0) {
      wrap.innerHTML = '<div class="student-card" style="text-align:center;color:var(--muted);">لا يوجد طلاب في هذه الحلقة.</div>';
      return;
    }

    const ruleBanner = `
      <div style="background:#fffbeb;border:1.5px solid #fde68a;border-radius:0.85rem;padding:0.65rem 0.85rem;margin-bottom:0.75rem;font-size:0.8rem;color:#78350f;font-weight:700;">
        <i class="fas fa-star" style="color:#d97706;"></i>
        نقاط التميز — <strong>${esc(formatHijriDate(date, true))}</strong>: اختر قاعدة التميز من القائمة حسب قواعد الحلقات المعتمدة (نقطة واحدة كحد أقصى يومياً، وتُمنع عن الغائب).
      </div>
    `;

    const critList = session.criteria || [];
    wrap.innerHTML = ruleBanner + list.map((item, idx) => {
      const st = item.student;
      const tp = item.todayPoint;
      const isEditing = editingPointStudentId === st.id;

      // شارة الصيغة المختارة ظاهرة مباشرة بجانب اسم الطالب!
      const chosenBadge = tp ? `
        <span style="display:inline-flex;align-items:center;gap:4px;background:#dcfce7;color:#166534;border:1px solid #86efac;padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:800;margin-right:4px;">
          ⭐ ${esc(tp.criteriaName)} (+${tp.points})
        </span>
      ` : '';

      let bodyHtml = '';
      if (item.absentToday) {
        bodyHtml = `
          <div style="background:#fef2f2;border:1px dashed #f87171;border-radius:0.65rem;padding:0.5rem;text-align:center;color:#991b1b;font-size:0.8rem;font-weight:800;">
            <i class="fas fa-ban"></i> الطالب غائب يوم ${esc(date)} — لا يُقبل منحه نقطة تميز
          </div>
        `;
      } else if (tp && !isEditing) {
        bodyHtml = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:0.7rem;padding:0.5rem 0.7rem;">
            <span style="font-size:0.8rem;color:#065f46;font-weight:800;">✓ تم اعتماد نقطة تميز اليوم</span>
            <div style="display:flex;gap:6px;">
              <button type="button" onclick="mStartEditDayPoint('${st.id}')" style="padding:0.35rem 0.65rem;border-radius:0.55rem;border:1px solid #d97706;background:#fffbeb;color:#92400e;font-size:0.78rem;font-weight:800;cursor:pointer;"><i class="fas fa-edit"></i> تعديل</button>
              <button type="button" onclick="mDeleteDayPoint('${st.id}','${date}')" style="padding:0.35rem 0.65rem;border-radius:0.55rem;border:none;background:#dc2626;color:#fff;font-size:0.78rem;font-weight:800;cursor:pointer;"><i class="fas fa-trash"></i> حذف</button>
            </div>
          </div>
        `;
      } else {
        const opts = '<option value="">-- اختر قاعدة التميز --</option>' +
          critList.map((c) => {
            const cPts = Math.max(1, Number(c.points) || 5);
            return `<option value="${esc(c.id)}" ${tp && tp.criteriaId === c.id ? 'selected' : ''}>${esc(c.name)} (+${cPts} نقطة)</option>`;
          }).join('');
        bodyHtml = `
          <div style="display:flex;gap:6px;align-items:center;">
            <select id="mpt-sel-${esc(st.id)}" class="m-input" style="flex:1;font-weight:700;">${opts}</select>
            <button type="button" onclick="mSubmitPointFromDropdown('${st.id}','${date}')" style="padding:0.52rem 0.85rem;border-radius:0.65rem;border:none;background:linear-gradient(135deg,#d97706,#b45309);color:#fff;font-weight:800;font-size:0.82rem;cursor:pointer;white-space:nowrap;">
              ${isEditing ? 'حفظ التعديل' : 'اعتماد'}
            </button>
            ${isEditing ? `<button type="button" onclick="mCancelEditDayPoint()" style="padding:0.52rem 0.6rem;border-radius:0.65rem;border:1px solid #cbd5e1;background:#fff;color:#475569;font-weight:800;font-size:0.8rem;cursor:pointer;">إلغاء</button>` : ''}
          </div>
        `;
      }

      return `
        <div class="student-card">
          <div class="sc-head" style="flex-wrap:wrap;">
            <div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;">
              <span class="sc-name">#${idx + 1} — ${esc(st.name)}</span>
              ${chosenBadge}
            </div>
            <span class="pts-badge"><i class="fas fa-star"></i> ${item.totals.motivation} نقطة</span>
          </div>
          ${bodyHtml}
        </div>
      `;
    }).join('');
  }

  window.mStartEditDayPoint = function (stId) { editingPointStudentId = stId; renderMobilePoints(); };
  window.mCancelEditDayPoint = function () { editingPointStudentId = null; renderMobilePoints(); };

  function revokePointRecord(origEntry) {
    if (!origEntry || !origEntry.id) return;
    const pIdx = pending.pointLogs.findIndex((p) => p.id === origEntry.id);
    if (pIdx >= 0) {
      pending.pointLogs.splice(pIdx, 1);
      session.pointLogs = session.pointLogs.filter((p) => p.id !== origEntry.id);
      return;
    }
    const revEntry = {
      id: `rev_${origEntry.id}`,
      studentId: origEntry.studentId,
      circleId: origEntry.circleId || '',
      date: origEntry.date || todayStr(),
      criteriaId: 'revoke',
      criteriaName: `إلغاء: ${origEntry.criteriaName || ''}`,
      points: -(Number(origEntry.points) || 5),
      note: `REV:${origEntry.id}`,
      recordedBy: session.userName,
      createdAt: new Date().toISOString()
    };
    session.pointLogs.push(revEntry);
    pending.pointLogs.push(revEntry);
  }

  window.mDeleteDayPoint = function (stId, date) {
    date = isMobileAdmin() ? date : todayStr();
    const existing = getStudentDayPointLog(stId, date);
    if (!existing) return;
    if (!confirm(`حذف نقطة تميز اليوم (${existing.criteriaName}) لهذا الطالب؟`)) return;
    revokePointRecord(existing);
    editingPointStudentId = null;
    persistLocal();
    renderMobilePoints();
    toast('تم حذف نقطة تميز اليوم بنجاح');
    syncMobileNow(false);
  };

  window.mSubmitPointFromDropdown = function (stId, date) {
    date = isMobileAdmin() ? date : todayStr();
    if (isStudentAbsentOnDate(stId, date)) {
      toast('الطالب غائب اليوم ولا يمكن منحه نقطة تميز!');
      return;
    }
    const sel = document.getElementById(`mpt-sel-${stId}`);
    const critId = sel ? sel.value : '';
    if (!critId) { toast('اختر صيغة نقطة التميز من القائمة أولاً'); return; }
    const crit = (session.criteria || []).find((c) => c.id === critId);
    const critName = crit ? crit.name : 'نقطة تميز';
    const critPts = Math.max(1, Number(crit && crit.points) || 5);

    const st = (session.students || []).find((s) => s.id === stId);
    if (!st) return;
    const existing = getStudentDayPointLog(stId, date);
    if (existing && editingPointStudentId !== stId) {
      toast('تم منح هذا الطالب نقطة تميز اليوم بالفعل (الحد الأقصى نقطة واحدة يومياً)');
      return;
    }
    if (existing && editingPointStudentId === stId) {
      revokePointRecord(existing);
    }

    const entry = {
      id: `pt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      studentId: st.id,
      circleId: st.circleId || '',
      date,
      criteriaId: critId,
      criteriaName: critName,
      points: critPts,
      note: '',
      recordedBy: session.userName,
      createdAt: new Date().toISOString()
    };
    session.pointLogs.push(entry);
    pending.pointLogs.push(entry);
    editingPointStudentId = null;
    persistLocal();
    renderMobilePoints();
    toast(existing ? `✓ تم تعديل نقطة التميز إلى: ${critName} (+${critPts})` : `✓ تم اعتماد +${critPts} نقطة (${critName}) لـ ${st.name}`);
    syncMobileNow(false);
  };

  // =========================================================================
  // 3. شاشة الترتيب والطلاب
  // =========================================================================
  function renderMobileSummary() {
    const date = getEffectiveMobileDate();
    const list = getSelectedCircleStudents();
    let pres = 0, abs = 0;
    const rows = list.map((st) => {
      const todayLog = (session.dailyLogs || []).find((l) => l.studentId === st.id && l.date === date);
      if (todayLog) {
        if (todayLog.status === 'present' || todayLog.status === 'late') pres++;
        else if (todayLog.status === 'absent') abs++;
      }
      return { student: st, totals: getStudentTotals(st.id), todayPoint: getStudentDayPointLog(st.id, date) };
    }).sort((a, b) => b.totals.grandTotal - a.totals.grandTotal);

    document.getElementById('ms-students').textContent = list.length;
    document.getElementById('ms-present').textContent = pres;
    document.getElementById('ms-absent').textContent = abs;

    document.getElementById('m-summary-list').innerHTML = rows.map((r, i) => {
      let phoneClean = String(r.student.guardianPhone || '').replace(/[^\d]/g, '');
      if (phoneClean.startsWith('05')) phoneClean = '966' + phoneClean.slice(1);
      const waLink = phoneClean ? `https://wa.me/${phoneClean}` : '';
      return `
        <div class="student-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <div class="sc-name">${i + 1}. ${esc(r.student.name)} ${r.todayPoint ? `<span style="font-size:0.72rem;color:#059669;">(⭐ ${esc(r.todayPoint.criteriaName)})</span>` : ''}</div>
            <div style="font-size:0.76rem;color:var(--muted);margin-top:2px;">
              حضور: ${r.totals.attPts} | حفظ: ${r.totals.hifzTotal} | تحفيز: ${r.totals.motivation} | غياب: <strong style="color:${r.totals.absences > 0 ? '#dc2626' : '#059669'};">${r.totals.absences}</strong>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="pts-badge">${r.totals.grandTotal}</span>
            ${waLink ? `<a href="${waLink}" target="_blank" style="width:34px;height:34px;border-radius:50%;background:#16a34a;color:#fff;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;"><i class="fab fa-whatsapp"></i></a>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function updateSyncPill() {
    const btn = document.getElementById('m-sync-btn');
    const txt = document.getElementById('m-sync-text');
    if (!btn || !txt) return;
    const cnt = pending.dailyLogs.length + pending.pointLogs.length;
    btn.classList.remove('pending', 'offline');
    if (!navigator.onLine) { btn.classList.add('offline'); txt.textContent = cnt > 0 ? `أوفلاين (${cnt})` : 'أوفلاين'; }
    else if (isSyncing) { txt.textContent = 'جاري الرفع...'; }
    else if (cnt > 0) { btn.classList.add('pending'); txt.textContent = `معلق (${cnt})`; }
    else { txt.textContent = 'متزامن ✓'; }
  }

  let autoSyncTimer = null;
  function scheduleAutoMobileSync() {
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(() => { if (navigator.onLine) syncMobileNow(false); }, 800);
  }

  function getSmartMobileSyncIntervalMs() {
    if (!session) return 60000;
    // تقليل الضغط واستهلاك السحابة بنسبة تتجاوز 95% مع الحفاظ على الرفع الفوري عند كل حفظ للمعلم
    if (session.role === 'parent') return 60000; // ولي الأمر: كل 60 ثانية + تحديث فوري عند الفتح والتنقل والعودة للتطبيق
    return 18000; // المعلم ومشرف الحلقات: كل 18 ثانية للخلفية (والرفع فوري لحظي عند كل حفظ/تحضير)
  }

  function startMobileAutoSyncLoop() {
    if (mobileSyncInterval) clearInterval(mobileSyncInterval);
    const intervalMs = getSmartMobileSyncIntervalMs();
    mobileSyncInterval = setInterval(() => {
      // إيقاف المزامنة التلقائية عندما يكون التطبيق في الخلفية أو شاشة الجوال مقفلة لتوفير باقة السحابة
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (session && navigator.onLine && !isSyncing) {
        syncMobileNow(false);
      }
    }, intervalMs);
  }

  function isMobileUserTyping() {
    const ae = document.activeElement;
    if (!ae) return false;
    const tag = (ae.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      const type = String(ae.type || 'text').toLowerCase();
      return type === 'text' || type === 'search' || type === 'number' || type === 'tel' || type === 'password' || type === 'email';
    }
    // لا نمنع التحديث التلقائي لمجرد أن التركيز بقي على قائمة اختيار <select> أو تاريخ
    return false;
  }

  function getMobileSessionFingerprint() {
    if (!session) return '';
    return JSON.stringify({
      u: session.userName || '',
      n: (session.centerMeta && session.centerMeta.name) || '',
      o: (session.centerMeta && session.centerMeta.organization) || '',
      ho: Number((session.centerMeta && session.centerMeta.hijriOffset) || 0),
      cl: (session.centerMeta && session.centerMeta.clearedAt) || {},
      cr: (session.criteria || []).map((x) => `${x.id}:${x.name}:${x.points}`),
      c: (session.circles || []).map((x) => `${x.id}:${x.name}`),
      t: (session.teachers || []).map((x) => `${x.id}:${x.name}:${(x.circleIds || []).join(',')}`),
      s: (session.students || []).map((x) => `${x.id}:${x.name}:${x.circleId}`),
      dl: (session.dailyLogs || []).map((x) => `${x.id}:${x.status}:${extractHifzScore(x)}:${x.hifzGrade || ''}:${x.hifzSurah || ''}:${x.reviewText || ''}:${x.notes || ''}:${x.updatedAt || ''}`),
      tl: (session.teacherLogs || []).map((x) => `${x.id}:${x.status}:${x.notes || ''}:${x.updatedAt || ''}`),
      pl: (session.pointLogs || []).map((x) => `${x.id}:${x.points}:${x.note || ''}`)
    });
  }

  function mergeDailyLogsByTimestamp(localArr, remoteArr) {
    const map = new Map();
    (localArr || []).forEach((x) => {
      if (x && x.studentId && x.date && !isTeacherAttRow(x)) map.set(`${x.studentId}_${x.date}`, Object.assign({}, x, { id: `${x.studentId}_${x.date}` }));
    });
    (remoteArr || []).forEach((r) => {
      if (!r || !r.studentId || !r.date || isTeacherAttRow(r)) return;
      const k = `${r.studentId}_${r.date}`;
      const ex = map.get(k);
      if (!ex) {
        map.set(k, Object.assign({}, r, { id: k }));
      } else {
        const lt = Date.parse(ex.updatedAt || 0) || 0;
        const rt = Date.parse(r.updatedAt || 0) || 0;
        if (rt >= lt) {
          const merged = Object.assign({}, ex, r, { id: k });
          const sc = extractHifzScore(merged);
          if (sc !== null) merged.hifzScore = sc;
          map.set(k, merged);
        }
      }
    });
    return Array.from(map.values());
  }

  window.syncMobileNow = async function (showMsg) {
    if (!session || isSyncing) return;
    if (!navigator.onLine) { if (showMsg) toast('لا يوجد إنترنت — محفوظ وسيُرفع تلقائياً'); updateSyncPill(); return; }
    const cfg = getSavedCloudCfg();
    if (!cfg.url || !cfg.key) return;
    isSyncing = true;
    const hadPending = (pending.dailyLogs.length + pending.pointLogs.length) > 0;
    if (showMsg || hadPending) updateSyncPill();
    const beforeFp = getMobileSessionFingerprint();
    const dailyToSend = session.role === 'parent' ? [] : pending.dailyLogs.slice();
    const pointsToSend = session.role === 'parent' ? [] : pending.pointLogs.slice();
    const hasOutbound = session.role !== 'parent' && (dailyToSend.length > 0 || pointsToSend.length > 0);
    try {
      // عند وجود تعديلات معلّقة نرفعها عبر ktb_mobile_sync، وعند الجلب فقط نستخدم ktb_mobile_login السريع لتفادي أي تأخير أو قفل
      const res = hasOutbound
        ? await callRpc(cfg.url, cfg.key, 'ktb_mobile_sync', {
            p_center_code: session.centerCode,
            p_pin: session.pin,
            p_daily_logs: dailyToSend,
            p_point_logs: pointsToSend,
            p_since: session.lastSyncAt || null
          })
        : await callRpc(cfg.url, cfg.key, 'ktb_mobile_login', {
            p_center_code: session.centerCode,
            p_pin: session.pin
          });
      if (!res || res.ok === false) throw new Error((res && res.error) || 'فشل المزامنة');

      // إزالة فقط العناصر التي تم إرسالها بنجاح (مع الاحتفاظ بأي تعديل أُضيف أثناء انتظار الشبكة)
      if (hasOutbound) {
        const sentDailyIds = new Set(dailyToSend.map((x) => `${x.id}|${x.updatedAt || ''}`));
        const sentPointIds = new Set(pointsToSend.map((x) => x.id));
        pending.dailyLogs = pending.dailyLogs.filter((x) => !sentDailyIds.has(`${x.id}|${x.updatedAt || ''}`));
        pending.pointLogs = pending.pointLogs.filter((x) => !sentPointIds.has(x.id));
      }

      const parentCheck = detectAndFilterParentResponse(res);
      if (parentCheck.isParent) {
        session.role = 'parent';
        session.userName = 'ولي الأمر';
        session.parentPhoneKey = parentCheck.parentPhoneKey || session.parentPhoneKey || '';
        pending = { dailyLogs: [], pointLogs: [] };
      } else if (res.userName) {
        session.userName = res.userName;
      }
      if (res.centerMeta) {
        session.centerMeta = res.centerMeta;
        if (Array.isArray(res.centerMeta.pointCriteria) && res.centerMeta.pointCriteria.length > 0) {
          session.criteria = res.centerMeta.pointCriteria;
        }
      }
      if (Array.isArray(res.circles)) session.circles = res.circles;
      if (Array.isArray(parentCheck.students)) session.students = parentCheck.students;
      session.teachers = session.role === 'parent' ? [] : extractTeachersForSession(session.centerMeta || {}, session.circles || []);

      // اعتماد اللقطة السحابية الكاملة كمصدر موثوق (تمنع أي تضارب ساعات أو كاش قديم) مع دمج أي تعديل محلي لم يُرسل بعد
      const split = splitRemoteDailyAndTeacherLogs(parentCheck.dailyLogs || [], session.centerMeta || {});
      const pendingStudentLogs = pending.dailyLogs.filter((x) => !isTeacherAttRow(x));
      const pendingTeacherLogs = pending.dailyLogs.filter((x) => isTeacherAttRow(x)).map(decodeTeacherAttRow).filter(Boolean);

      session.dailyLogs = pendingStudentLogs.length > 0
        ? mergeDailyLogsByTimestamp(split.studentLogs, pendingStudentLogs)
        : split.studentLogs.map((l) => {
            const sc = extractHifzScore(l);
            return sc !== null ? Object.assign({}, l, { hifzScore: sc }) : l;
          });

      session.teacherLogs = session.role === 'parent' ? [] : (pendingTeacherLogs.length > 0
        ? mergeTeacherLogsByTimestamp(split.teacherLogs, pendingTeacherLogs)
        : split.teacherLogs);

      if (Array.isArray(parentCheck.pointLogs)) {
        const cl = (session.centerMeta && session.centerMeta.clearedAt) || {};
        const validRemotePts = parentCheck.pointLogs.filter((p) => !isBeforeClearCutoff(p && p.createdAt, cl.all, cl.pointLogs));
        if (pending.pointLogs.length > 0) {
          const pMap = new Map(validRemotePts.map((x) => [x.id, x]));
          pending.pointLogs.forEach((x) => pMap.set(x.id, x));
          session.pointLogs = Array.from(pMap.values());
        } else {
          session.pointLogs = validRemotePts;
        }
      }
      session.lastSyncAt = res.serverTime || new Date().toISOString();
      lastSyncFetchAt = Date.now();
      persistLocal();

      const afterFp = getMobileSessionFingerprint();
      if (!isMobileAdmin()) applyMobileDateRestriction();
      if (beforeFp !== afterFp || showMsg) {
        applyMobileHeaderBranding();
        populateMobileCircleSelect();
        if (isMobileUserTyping() && !showMsg) {
          pendingMobileRender = true;
        } else {
          renderMobileActiveView();
        }
      }
      if (showMsg) toast('تمت المزامنة وجلب أحدث البيانات بنجاح ✓');
    } catch (err) {
      if (showMsg) toast('تعذر الرفع: ' + err.message);
    } finally {
      isSyncing = false;
      updateSyncPill();
    }
  };

  let swReloadQueued = false;
  function triggerLiveAppReload() {
    if (swReloadQueued) return;
    swReloadQueued = true;
    toast('يتوفر إصدار جديد — جاري التحديث التلقائي الآن...');
    const doReload = () => {
      if (isMobileUserTyping()) { setTimeout(doReload, 1500); return; }
      window.location.reload();
    };
    setTimeout(doReload, 1000);
  }

  let swRegRef = null;
  function setupLivePwaAutoUpdate() {
    if (!('serviceWorker' in navigator)) return;
    let hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) triggerLiveAppReload();
      hadController = true;
    });
    navigator.serviceWorker.addEventListener('message', (ev) => {
      if (ev && ev.data && ev.data.type === 'SW_UPDATED') {
        triggerLiveAppReload();
      }
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      swRegRef = reg;
      reg.update().catch(() => {});
      setInterval(() => { if (navigator.onLine) reg.update().catch(() => {}); }, 25000);
    }).catch(() => {});
  }

  window.addEventListener('online', () => { updateSyncPill(); syncMobileNow(false); if (swRegRef) swRegRef.update().catch(() => {}); });
  window.addEventListener('offline', () => updateSyncPill());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (swRegRef && navigator.onLine) swRegRef.update().catch(() => {});
      if (session) {
        applyMobileDateRestriction();
        if (navigator.onLine) syncMobileNow(false);
      }
    }
  });
  window.addEventListener('focus', () => {
    if (session) {
      applyMobileDateRestriction();
      if (navigator.onLine && (Date.now() - lastSyncFetchAt) >= 5000) syncMobileNow(false);
    }
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (pendingMobileRender && !isMobileUserTyping()) {
        pendingMobileRender = false;
        renderMobileActiveView();
      }
    }, 150);
  });

  document.addEventListener('DOMContentLoaded', () => {
    setupLivePwaAutoUpdate();
    const loginVer = document.getElementById('login-version-badge');
    if (loginVer) loginVer.innerHTML = `<i class="fas fa-code-branch"></i> ${APP_VERSION_LABEL}`;
    loadLocalSession();
    parseQueryParams();
    if (session && session.centerCode && session.pin) {
      enterAppView();
      if (navigator.onLine) syncMobileNow(false);
    }
  });
})();
