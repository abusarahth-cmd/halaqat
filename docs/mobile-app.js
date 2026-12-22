/**
 * ============================================================================
 * Katateeb Mobile PWA App v6 — تطبيق المعلم ومشرف الحلقات على الجوال
 * - عرض «اسم البرنامج — اسم الحلقة / الحلقات» كعنوان رئيسي في الشاشة والترويسة
 * - منع تسجيل درجة الحفظ (0-10) أو نقاط التميز (+5) للطالب الغائب في نفس اليوم
 * - اختيار نقطة التميز من قائمة منسدلة مع إظهار الصيغة المختارة بجانب اسم الطالب + تعديل وحذف (بحد أقصى نقطة واحدة يومياً)
 * - ثبات تام للبيانات اليومية مع زر «حفظ» لكل طالب وحفظ بيانات الدخول بضغطة زر
 * ============================================================================
 */
(function () {
  'use strict';

  const SESSION_KEY = 'katateeb_mobile_session_v1';
  const SAVED_CREDS_KEY = 'katateeb_mobile_saved_creds_v1';
  const PENDING_KEY = 'katateeb_mobile_pending_v1';
  const CLOUD_CFG_KEY = 'katateeb_mobile_cloud_cfg_v1';

  const DEFAULT_CLOUD_URL = 'https://wsyybmnvftpfqgjddpjb.supabase.co';
  const DEFAULT_CLOUD_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndzeXlibW52ZnRwZnFnamRkcGpiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5NDMxNDcsImV4cCI6MjExMzUxOTE0N30.FnhAFZfe4cytkOP42_eGN_mcKy5vzOZ3QPKYpqFS6kg';

  let session = null;
  let pending = { dailyLogs: [], pointLogs: [] };
  let activeTab = 'attendance';
  let isSyncing = false;
  let editingPointStudentId = null;

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

  function getSavedCloudCfg() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLOUD_CFG_KEY) || '{}');
      return {
        url: (saved.url || DEFAULT_CLOUD_URL || '').trim().replace(/\/+$/, ''),
        key: (saved.key || DEFAULT_CLOUD_ANON_KEY || '').trim()
      };
    } catch (e) {
      return { url: DEFAULT_CLOUD_URL, key: DEFAULT_CLOUD_ANON_KEY };
    }
  }

  function saveCloudCfg(url, key) {
    localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify({
      url: String(url || '').trim().replace(/\/+$/, ''),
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

  function deduplicateMobileDailyLogs(logs) {
    const byKey = new Map();
    (logs || []).forEach((l) => {
      if (!l || !l.studentId || !l.date) return;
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
    const res = await fetch(`${url}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': key, 'Authorization': `Bearer ${key}` },
      body: JSON.stringify(body || {})
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) {}
    if (!res.ok) throw new Error((json && (json.message || json.error)) || `HTTP ${res.status}`);
    return json;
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
    const pn = q.get('pn'), cn = q.get('cn'), on = q.get('on');
    if (u && k) saveCloudCfg(u, k);
    if (c) document.getElementById('inp-center-code').value = c.toUpperCase();
    if (p) document.getElementById('inp-pin').value = p;

    // إذا جاء اسم البرنامج واسم الحلقة واسم الحلقات من رابط الواتساب المرسل من المشرف، نعرضها فوراً حتى قبل أول تسجيل دخول
    if (pn || cn || on) {
      const urlTitle = (pn && cn) ? `${pn} — ${cn}` : (pn || cn || 'برنامج حلقات التحفيظ');
      const titleEl = document.getElementById('login-program-title');
      const subEl = document.getElementById('login-circles-subtitle');
      if (titleEl) { titleEl.textContent = urlTitle; document.title = urlTitle; }
      if (subEl && on) subEl.textContent = on;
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

    const btn = document.getElementById('btn-login');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري التحقق...';
    try {
      const res = await callRpc(cfg.url, cfg.key, 'ktb_mobile_login', { p_center_code: centerCode, p_pin: pin });
      if (!res || res.ok === false) throw new Error((res && res.error) || 'رمز المجمع أو الرقم السري غير صحيح');
      session = {
        centerCode,
        pin,
        role: res.role,
        userName: res.userName,
        centerMeta: res.centerMeta || {},
        circles: res.circles || [],
        students: res.students || [],
        criteria: (res.centerMeta && res.centerMeta.pointCriteria) || [
          { id: 'c_discipline', name: 'الانضباط والحضور المبكر', points: 5 },
          { id: 'c_tajweed', name: 'جودة التلاوة والأداء', points: 5 },
          { id: 'c_morals', name: 'الانضباط الأخلاقي والأدب', points: 5 },
          { id: 'c_calm', name: 'الهدوء وقت الحلقة', points: 5 },
          { id: 'c_initiative', name: 'المبادرة والتميز', points: 5 }
        ],
        dailyLogs: deduplicateMobileDailyLogs(res.dailyLogs || []),
        pointLogs: res.pointLogs || [],
        lastSyncAt: res.serverTime || new Date().toISOString()
      };
      persistLocal();
      const progTitle = buildRoleProgramTitle(session.centerMeta && session.centerMeta.name, session.circles);
      const circlesOrgName = (session.centerMeta && session.centerMeta.organization) || '';
      const remCb = document.getElementById('chk-remember-mobile');
      if (!remCb || remCb.checked) {
        localStorage.setItem(SAVED_CREDS_KEY, JSON.stringify({
          centerCode,
          pin,
          userName: res.userName || '',
          role: res.role || '',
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

  function enterAppView() {
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');

    const fullTitle = buildRoleProgramTitle(session.centerMeta && session.centerMeta.name, session.circles);
    const circlesOrgName = (session.centerMeta && session.centerMeta.organization) || '';
    document.title = fullTitle;
    document.getElementById('m-user-title').textContent = fullTitle;
    document.getElementById('m-center-title').textContent = circlesOrgName
      ? `${circlesOrgName} • ${session.userName || ''}`
      : (session.userName || '');
    if (session.centerMeta && session.centerMeta.logo) document.getElementById('m-logo').src = session.centerMeta.logo;

    const dateEl = document.getElementById('m-date-input');
    if (!dateEl.value) dateEl.value = todayStr();

    const sel = document.getElementById('m-circle-select');
    sel.innerHTML = (session.circles || []).map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('') ||
      '<option value="">لا توجد حلقة مسندة</option>';

    const ptsNav = document.getElementById('bnav-points');
    if (ptsNav) ptsNav.style.display = session.role === 'supervisor' ? 'none' : 'flex';

    updateSyncPill();
    renderMobileActiveView();
  }

  window.shiftMobileDate = function (daysDelta) {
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
    localStorage.removeItem(SESSION_KEY);
    session = null;
    document.getElementById('app-view').classList.add('hidden');
    document.getElementById('login-view').classList.remove('hidden');
    applySavedCredsToLoginForm();
  };

  window.switchMobileTab = function (tab) {
    activeTab = tab;
    editingPointStudentId = null;
    ['attendance', 'points', 'summary'].forEach((t) => {
      document.getElementById(`panel-${t}`).classList.toggle('active', t === tab);
      document.getElementById(`bnav-${t}`).classList.toggle('active', t === tab);
    });
    renderMobileActiveView();
  };

  function getSelectedCircleStudents() {
    const cId = document.getElementById('m-circle-select').value;
    return (session.students || []).filter((s) => !cId || s.circleId === cId);
  }

  function getStudentTotals(stId) {
    let attended = 0, absences = 0, hifzTotal = 0;
    const seenDates = new Set();
    (session.dailyLogs || []).forEach((l) => {
      if (l.studentId !== stId || !l.date || seenDates.has(l.date)) return;
      seenDates.add(l.date);
      if (l.status === 'present' || l.status === 'late') attended++;
      else if (l.status === 'absent') absences++;
      const sc = extractHifzScore(l);
      if (sc !== null) hifzTotal += sc;
    });
    const activePts = getActivePointLogs();
    const motivation = activePts.reduce((sum, p) => sum + (p.studentId === stId ? (Number(p.points) || 0) : 0), 0);
    const attPts = attended * 5;
    return { attended, absences, attPts, hifzTotal, motivation, grandTotal: attPts + hifzTotal + motivation };
  }

  window.renderMobileActiveView = function () {
    if (!session) return;
    if (activeTab === 'attendance') renderMobileAttendance();
    else if (activeTab === 'points') renderMobilePoints();
    else renderMobileSummary();
  };

  // =========================================================================
  // 1. شاشة الحضور وتقييم الحفظ والملاحظات (يُمنع الحفظ للطالب الغائب)
  // =========================================================================
  function renderMobileAttendance() {
    const date = document.getElementById('m-date-input').value || todayStr();
    const list = getSelectedCircleStudents();
    const wrap = document.getElementById('m-attendance-list');
    const isReadOnly = session.role === 'supervisor';

    if (list.length === 0) {
      wrap.innerHTML = '<div class="student-card" style="text-align:center;color:var(--muted);">لا يوجد طلاب في هذه الحلقة حالياً.</div>';
      return;
    }

    wrap.innerHTML = list.map((st) => {
      const log = (session.dailyLogs || []).find((l) => l.studentId === st.id && l.date === date) || null;
      const status = (log && log.status) || '';
      const isAbsent = status === 'absent';
      const score = isAbsent ? null : extractHifzScore(log);
      const totals = getStudentTotals(st.id);
      const dis = isReadOnly ? 'disabled' : '';
      const hifzDis = (isReadOnly || isAbsent) ? 'disabled' : '';
      const isSaved = Boolean(log && (log.status || score !== null || log.hifzSurah || log.notes));

      let scoreOpts = '<option value="">درجة الحفظ (0 إلى 10)</option>';
      for (let sc = 10; sc >= 0; sc--) {
        scoreOpts += `<option value="${sc}" ${score === sc ? 'selected' : ''}>${sc} / 10</option>`;
      }

      const savedSummaryBanner = isSaved ? `
        <div style="background:${isAbsent ? '#fef2f2' : '#ecfdf5'};border:1px solid ${isAbsent ? '#fca5a5' : '#86efac'};border-radius:0.65rem;padding:0.42rem 0.65rem;margin-bottom:0.55rem;font-size:0.78rem;color:${isAbsent ? '#991b1b' : '#065f46'};font-weight:700;display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;">
          <span>✓ محفوظ ليوم ${esc(date)}: ${status === 'present' ? 'حاضر (+5)' : status === 'absent' ? 'غائب (لا يُقبل حفظ أو تميز)' : status === 'late' ? 'متأخر' : status === 'excused' ? 'مستأذن' : 'مسجل'}</span>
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
    const date = document.getElementById('m-date-input').value || todayStr();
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
    const date = document.getElementById('m-date-input').value || todayStr();
    const list = getSelectedCircleStudents();
    list.forEach((st) => upsertMobileDaily(st.id, date, { status: 'present' }));
    renderMobileAttendance();
    toast(`تم تحضير ${list.length} طالباً (+5 نقاط لكل طالب)`);
    scheduleAutoMobileSync();
  };

  // =========================================================================
  // 2. شاشة نقاط التميز (قائمة منسدلة + ظهور الصيغة المختارة عند اسم الطالب + منع للغائب)
  // =========================================================================
  function renderMobilePoints() {
    const date = document.getElementById('m-date-input').value || todayStr();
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
        نقاط التميز ليوم <strong>${esc(date)}</strong>: اختر صيغة التميز من القائمة (<strong>+5 نقاط</strong> — نقطة واحدة كحد أقصى يومياً، وتُمنع عن الغائب).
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
        const opts = '<option value="">-- اختر صيغة نقطة التميز (+5 نقاط) --</option>' +
          critList.map((c) => `<option value="${esc(c.id)}" ${tp && tp.criteriaId === c.id ? 'selected' : ''}>${esc(c.name)} (+5 نقاط)</option>`).join('');
        bodyHtml = `
          <div style="display:flex;gap:6px;align-items:center;">
            <select id="mpt-sel-${esc(st.id)}" class="m-input" style="flex:1;font-weight:700;">${opts}</select>
            <button type="button" onclick="mSubmitPointFromDropdown('${st.id}','${date}')" style="padding:0.52rem 0.85rem;border-radius:0.65rem;border:none;background:linear-gradient(135deg,#d97706,#b45309);color:#fff;font-weight:800;font-size:0.82rem;cursor:pointer;white-space:nowrap;">
              ${isEditing ? 'حفظ التعديل' : 'اعتماد (+5)'}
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
    if (isStudentAbsentOnDate(stId, date)) {
      toast('الطالب غائب اليوم ولا يمكن منحه نقطة تميز!');
      return;
    }
    const sel = document.getElementById(`mpt-sel-${stId}`);
    const critId = sel ? sel.value : '';
    if (!critId) { toast('اختر صيغة نقطة التميز من القائمة أولاً'); return; }
    const crit = (session.criteria || []).find((c) => c.id === critId);
    const critName = crit ? crit.name : 'نقطة تميز';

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
      points: 5,
      note: '',
      recordedBy: session.userName,
      createdAt: new Date().toISOString()
    };
    session.pointLogs.push(entry);
    pending.pointLogs.push(entry);
    editingPointStudentId = null;
    persistLocal();
    renderMobilePoints();
    toast(existing ? `✓ تم تعديل نقطة التميز إلى: ${critName}` : `✓ تم اعتماد +5 نقاط (${critName}) لـ ${st.name}`);
    syncMobileNow(false);
  };

  // =========================================================================
  // 3. شاشة الترتيب والطلاب
  // =========================================================================
  function renderMobileSummary() {
    const date = document.getElementById('m-date-input').value || todayStr();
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
    autoSyncTimer = setTimeout(() => { if (navigator.onLine) syncMobileNow(false); }, 2500);
  }

  function mergeDailyLogsByTimestamp(localArr, remoteArr) {
    const map = new Map();
    (localArr || []).forEach((x) => {
      if (x && x.studentId && x.date) map.set(`${x.studentId}_${x.date}`, Object.assign({}, x, { id: `${x.studentId}_${x.date}` }));
    });
    (remoteArr || []).forEach((r) => {
      if (!r || !r.studentId || !r.date) return;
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
    updateSyncPill();
    try {
      const res = await callRpc(cfg.url, cfg.key, 'ktb_mobile_sync', {
        p_center_code: session.centerCode,
        p_pin: session.pin,
        p_daily_logs: pending.dailyLogs,
        p_point_logs: pending.pointLogs,
        p_since: session.lastSyncAt || null
      });
      if (!res || res.ok === false) throw new Error((res && res.error) || 'فشل المزامنة');
      pending = { dailyLogs: [], pointLogs: [] };
      if (res.centerMeta) session.centerMeta = res.centerMeta;
      if (Array.isArray(res.circles)) session.circles = res.circles;
      if (Array.isArray(res.students)) session.students = res.students;
      if (Array.isArray(res.dailyLogs)) {
        session.dailyLogs = mergeDailyLogsByTimestamp(session.dailyLogs, res.dailyLogs);
      }
      if (Array.isArray(res.pointLogs)) {
        const pMap = new Map(session.pointLogs.map((x) => [x.id, x]));
        res.pointLogs.forEach((x) => pMap.set(x.id, x));
        session.pointLogs = Array.from(pMap.values());
      }
      session.lastSyncAt = res.serverTime || new Date().toISOString();
      persistLocal();
      const fullTitle = buildRoleProgramTitle(session.centerMeta && session.centerMeta.name, session.circles);
      document.title = fullTitle;
      const tEl = document.getElementById('m-user-title');
      if (tEl) tEl.textContent = fullTitle;
      renderMobileActiveView();
      if (showMsg) toast('تمت المزامنة والرفع للسحابة بنجاح ✓');
    } catch (err) {
      if (showMsg) toast('تعذر الرفع: ' + err.message);
    } finally {
      isSyncing = false;
      updateSyncPill();
    }
  };

  window.addEventListener('online', () => { updateSyncPill(); syncMobileNow(false); });
  window.addEventListener('offline', () => updateSyncPill());

  document.addEventListener('DOMContentLoaded', () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
    loadLocalSession();
    parseQueryParams();
    if (session && session.centerCode && session.pin) {
      enterAppView();
      if (navigator.onLine) syncMobileNow(false);
    }
  });
})();
