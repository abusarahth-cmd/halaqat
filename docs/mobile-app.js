/**
 * ============================================================================
 * Katateeb Mobile PWA App — بوابة المعلم والمشرف على الجوال (أوفلاين + سحابي)
 * ============================================================================
 */
(function () {
  'use strict';

  const SESSION_KEY = 'katateeb_mobile_session_v1';
  const PENDING_KEY = 'katateeb_mobile_pending_v1';
  const CLOUD_CFG_KEY = 'katateeb_mobile_cloud_cfg_v1';

  // رابط ومفتاح سحابة كتاتيب المثبتان افتراضياً ليعمل تطبيق الجوال تلقائياً لجميع المجمعات
  const DEFAULT_CLOUD_URL = 'https://wsyybmnvftpfqgjddpjb.supabase.co';
  const DEFAULT_CLOUD_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndzeXlibW52ZnRwZnFnamRkcGpiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5NDMxNDcsImV4cCI6MjExMzUxOTE0N30.FnhAFZfe4cytkOP42_eGN_mcKy5vzOZ3QPKYpqFS6kg';

  let session = null; // { centerCode, pin, role, userName, centerMeta, circles, students, criteria, dailyLogs, pointLogs, lastSyncAt }
  let pending = { dailyLogs: [], pointLogs: [] };
  let activeTab = 'attendance';
  let isSyncing = false;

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
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 2800);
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

  function loadLocalSession() {
    try {
      const s = localStorage.getItem(SESSION_KEY);
      if (s) session = JSON.parse(s);
    } catch (e) { session = null; }
    try {
      const p = localStorage.getItem(PENDING_KEY);
      if (p) pending = JSON.parse(p);
    } catch (e) { pending = { dailyLogs: [], pointLogs: [] }; }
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
      headers: {
        'Content-Type': 'application/json',
        'apikey': key,
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify(body || {})
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) {}
    if (!res.ok) {
      throw new Error((json && (json.message || json.error)) || `HTTP ${res.status}`);
    }
    return json;
  }

  // قراءة معاملات الرابط القادمة من باركود أو رسالة واتساب المشرف (?c=KTB-XXXX&u=...&k=...)
  function parseQueryParams() {
    const q = new URLSearchParams(window.location.search);
    const c = q.get('c');
    const u = q.get('u');
    const k = q.get('k');
    const p = q.get('p');
    if (u && k) saveCloudCfg(u, k);
    if (c) document.getElementById('inp-center-code').value = c.toUpperCase();
    if (p) document.getElementById('inp-pin').value = p;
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
      document.getElementById('cloud-advanced-box').classList.remove('hidden');
      errEl.textContent = 'يرجى استخدام الرابط المرسل من المشرف أو إدخال رابط ومفتاح السحابة أعلاه.';
      errEl.style.display = 'block';
      return;
    }

    const btn = document.getElementById('btn-login');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري التحقق...';
    try {
      const res = await callRpc(cfg.url, cfg.key, 'ktb_mobile_login', {
        p_center_code: centerCode,
        p_pin: pin
      });
      if (!res || res.ok === false) {
        throw new Error((res && res.error) || 'رمز المجمع أو الرقم السري غير صحيح');
      }
      session = {
        centerCode,
        pin,
        role: res.role,
        userName: res.userName,
        centerMeta: res.centerMeta || {},
        circles: res.circles || [],
        students: res.students || [],
        criteria: (res.centerMeta && res.centerMeta.pointCriteria) || [
          { id: 'c_discipline', name: 'الانضباط والحضور', points: 5 },
          { id: 'c_hifz', name: 'جودة الحفظ', points: 10 },
          { id: 'c_morals', name: 'الانضباط الأخلاقي', points: 5 },
          { id: 'c_calm', name: 'الهدوء وقت الحلقة', points: 5 }
        ],
        dailyLogs: res.dailyLogs || [],
        pointLogs: res.pointLogs || [],
        lastSyncAt: res.serverTime || new Date().toISOString()
      };
      persistLocal();
      enterAppView();
      toast(`أهلاً بك ${session.userName}`);
    } catch (err) {
      errEl.textContent = err.message || 'تعذر الاتصال بالسحابة، تحقق من الإنترنت';
      errEl.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> دخول إلى حلقتي';
    }
  };

  function enterAppView() {
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');
    document.getElementById('m-user-title').textContent = session.userName || 'المعلم';
    document.getElementById('m-center-title').textContent = (session.centerMeta && session.centerMeta.name) || session.centerCode;
    if (session.centerMeta && session.centerMeta.logo) {
      document.getElementById('m-logo').src = session.centerMeta.logo;
    }

    const dateEl = document.getElementById('m-date-input');
    if (!dateEl.value) dateEl.value = todayStr();

    const sel = document.getElementById('m-circle-select');
    sel.innerHTML = (session.circles || []).map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('') ||
      '<option value="">لا توجد حلقة مسندة</option>';

    updateSyncPill();
    renderMobileActiveView();
  }

  window.logoutMobile = function () {
    const pendingTotal = pending.dailyLogs.length + pending.pointLogs.length;
    const warn = pendingTotal > 0 ? `يوجد ${pendingTotal} تعديل لم يُرفع بعد للسحابة! ` : '';
    if (!confirm(warn + 'هل تريد تسجيل الخروج؟')) return;
    localStorage.removeItem(SESSION_KEY);
    session = null;
    document.getElementById('app-view').classList.add('hidden');
    document.getElementById('login-view').classList.remove('hidden');
  };

  window.switchMobileTab = function (tab) {
    activeTab = tab;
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

  function getStudentPoints(stId) {
    return (session.pointLogs || []).reduce((sum, p) => sum + (p.studentId === stId ? (Number(p.points) || 0) : 0), 0);
  }

  function getStudentAbsences(stId) {
    return (session.dailyLogs || []).filter((l) => l.studentId === stId && l.status === 'absent').length;
  }

  window.renderMobileActiveView = function () {
    if (!session) return;
    if (activeTab === 'attendance') renderMobileAttendance();
    else if (activeTab === 'points') renderMobilePoints();
    else renderMobileSummary();
  };

  function renderMobileAttendance() {
    const date = document.getElementById('m-date-input').value || todayStr();
    const list = getSelectedCircleStudents();
    const wrap = document.getElementById('m-attendance-list');
    if (list.length === 0) {
      wrap.innerHTML = '<div class="student-card" style="text-align:center;color:var(--muted);">لا يوجد طلاب في هذه الحلقة حالياً.</div>';
      return;
    }

    wrap.innerHTML = list.map((st) => {
      const logId = `${st.id}_${date}`;
      const log = (session.dailyLogs || []).find((l) => l.id === logId) || {};
      const status = log.status || '';
      return `
        <div class="student-card">
          <div class="sc-head">
            <span class="sc-name">${esc(st.name)}</span>
            <span class="pts-badge"><i class="fas fa-star"></i> ${getStudentPoints(st.id)}</span>
          </div>
          <div class="att-grid">
            <button type="button" class="att-btn present ${status === 'present' ? 'active' : ''}" onclick="mSetStatus('${st.id}','${date}','present')">حاضر</button>
            <button type="button" class="att-btn absent ${status === 'absent' ? 'active' : ''}" onclick="mSetStatus('${st.id}','${date}','absent')">غائب</button>
            <button type="button" class="att-btn late ${status === 'late' ? 'active' : ''}" onclick="mSetStatus('${st.id}','${date}','late')">متأخر</button>
            <button type="button" class="att-btn excused ${status === 'excused' ? 'active' : ''}" onclick="mSetStatus('${st.id}','${date}','excused')">مستأذن</button>
          </div>
          <div class="hifz-row">
            <input type="text" class="m-input" placeholder="الحفظ (السورة والآيات)" value="${esc(log.hifzSurah || '')}"
              onchange="mUpdateField('${st.id}','${date}','hifzSurah',this.value)">
            <select class="m-input" onchange="mUpdateField('${st.id}','${date}','hifzGrade',this.value)">
              <option value="" ${!log.hifzGrade ? 'selected' : ''}>التقدير</option>
              <option value="ممتاز" ${log.hifzGrade === 'ممتاز' ? 'selected' : ''}>ممتاز</option>
              <option value="جيد جداً" ${log.hifzGrade === 'جيد جداً' ? 'selected' : ''}>جيد جداً</option>
              <option value="جيد" ${log.hifzGrade === 'جيد' ? 'selected' : ''}>جيد</option>
              <option value="يحتاج إعادة" ${log.hifzGrade === 'يحتاج إعادة' ? 'selected' : ''}>يحتاج إعادة</option>
            </select>
          </div>
          <input type="text" class="m-input" placeholder="المراجعة / ملاحظة المعلم..." value="${esc(log.reviewText || '')}"
            onchange="mUpdateField('${st.id}','${date}','reviewText',this.value)">
        </div>
      `;
    }).join('');
  }

  function upsertMobileDaily(stId, date, patch) {
    const st = (session.students || []).find((s) => s.id === stId);
    if (!st) return;
    const logId = `${stId}_${date}`;
    let log = session.dailyLogs.find((l) => l.id === logId);
    if (!log) {
      log = {
        id: logId,
        studentId: st.id,
        circleId: st.circleId || '',
        date,
        status: 'present',
        hifzSurah: '',
        hifzGrade: '',
        reviewText: '',
        notes: '',
        recordedBy: session.userName,
        updatedAt: new Date().toISOString()
      };
      session.dailyLogs.push(log);
    }
    Object.assign(log, patch, { recordedBy: session.userName, updatedAt: new Date().toISOString() });

    // إضافة لقائمة الانتظار للرفع للسحابة
    const pIdx = pending.dailyLogs.findIndex((x) => x.id === logId);
    if (pIdx >= 0) pending.dailyLogs[pIdx] = log;
    else pending.dailyLogs.push(log);

    persistLocal();
    scheduleAutoMobileSync();
  }

  window.mSetStatus = function (stId, date, status) {
    upsertMobileDaily(stId, date, { status });
    renderMobileAttendance();
  };

  window.mUpdateField = function (stId, date, field, val) {
    const p = {};
    p[field] = val;
    upsertMobileDaily(stId, date, p);
  };

  window.mobileMarkAllPresent = function () {
    const date = document.getElementById('m-date-input').value || todayStr();
    const list = getSelectedCircleStudents();
    list.forEach((st) => upsertMobileDaily(st.id, date, { status: 'present' }));
    renderMobileAttendance();
    toast(`تم تحضير ${list.length} طالباً`);
  };

  function renderMobilePoints() {
    const list = getSelectedCircleStudents().map((s) => ({ student: s, points: getStudentPoints(s.id) }))
      .sort((a, b) => b.points - a.points);
    const wrap = document.getElementById('m-points-list');
    if (list.length === 0) {
      wrap.innerHTML = '<div class="student-card" style="text-align:center;color:var(--muted);">لا يوجد طلاب في هذه الحلقة.</div>';
      return;
    }

    wrap.innerHTML = list.map((item, idx) => {
      const chips = (session.criteria || []).map((c) => `
        <button type="button" class="pt-chip" onclick="mAwardPoints('${item.student.id}','${esc(c.id)}','${esc(c.name)}',${Number(c.points) || 5})">
          +${Number(c.points) || 5} ${esc(c.name)}
        </button>
      `).join('');
      return `
        <div class="student-card">
          <div class="sc-head">
            <span class="sc-name">#${idx + 1} — ${esc(item.student.name)}</span>
            <span class="pts-badge"><i class="fas fa-star"></i> ${item.points} نقطة</span>
          </div>
          <div class="chips-wrap">${chips}</div>
        </div>
      `;
    }).join('');
  }

  window.mAwardPoints = function (stId, critId, critName, pts) {
    const st = (session.students || []).find((s) => s.id === stId);
    if (!st) return;
    const entry = {
      id: `pt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      studentId: st.id,
      circleId: st.circleId || '',
      date: document.getElementById('m-date-input').value || todayStr(),
      criteriaId: critId,
      criteriaName: critName,
      points: Number(pts) || 5,
      note: '',
      recordedBy: session.userName,
      createdAt: new Date().toISOString()
    };
    session.pointLogs.push(entry);
    pending.pointLogs.push(entry);
    persistLocal();
    renderMobilePoints();
    toast(`+${pts} نقطة للطالب ${st.name}`);
    scheduleAutoMobileSync();
  };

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
      return {
        student: st,
        points: getStudentPoints(st.id),
        absences: getStudentAbsences(st.id)
      };
    }).sort((a, b) => b.points - a.points);

    document.getElementById('ms-students').textContent = list.length;
    document.getElementById('ms-present').textContent = pres;
    document.getElementById('ms-absent').textContent = abs;

    const wrap = document.getElementById('m-summary-list');
    wrap.innerHTML = rows.map((r, i) => {
      let phoneClean = String(r.student.guardianPhone || '').replace(/[^\d]/g, '');
      if (phoneClean.startsWith('05')) phoneClean = '966' + phoneClean.slice(1);
      const waLink = phoneClean ? `https://wa.me/${phoneClean}` : '';
      return `
        <div class="student-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <div class="sc-name">${i + 1}. ${esc(r.student.name)}</div>
            <div style="font-size:0.78rem;color:var(--muted);margin-top:2px;">
              الغياب الكلي: <strong style="color:${r.absences > 0 ? '#dc2626' : '#059669'};">${r.absences}</strong>
              ${r.absences === 0 ? ' (مواظب ✓)' : ''}
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="pts-badge">${r.points} نقطة</span>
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
    if (!navigator.onLine) {
      btn.classList.add('offline');
      txt.textContent = cnt > 0 ? `أوفلاين (${cnt})` : 'أوفلاين';
    } else if (isSyncing) {
      txt.textContent = 'جاري الرفع...';
    } else if (cnt > 0) {
      btn.classList.add('pending');
      txt.textContent = `معلق (${cnt})`;
    } else {
      txt.textContent = 'متزامن ✓';
    }
  }

  let autoSyncTimer = null;
  function scheduleAutoMobileSync() {
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(() => {
      if (navigator.onLine) syncMobileNow(false);
    }, 3000);
  }

  window.syncMobileNow = async function (showMsg) {
    if (!session || isSyncing) return;
    if (!navigator.onLine) {
      if (showMsg) toast('لا يوجد إنترنت — التعديلات محفوظة وستُرفع تلقائياً عند الاتصال');
      updateSyncPill();
      return;
    }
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
      if (Array.isArray(res.circles)) session.circles = res.circles;
      if (Array.isArray(res.students)) session.students = res.students;
      if (Array.isArray(res.dailyLogs)) {
        const dMap = new Map(session.dailyLogs.map((x) => [x.id, x]));
        res.dailyLogs.forEach((x) => dMap.set(x.id, x));
        session.dailyLogs = Array.from(dMap.values());
      }
      if (Array.isArray(res.pointLogs)) {
        const pMap = new Map(session.pointLogs.map((x) => [x.id, x]));
        res.pointLogs.forEach((x) => pMap.set(x.id, x));
        session.pointLogs = Array.from(pMap.values());
      }
      session.lastSyncAt = res.serverTime || new Date().toISOString();
      persistLocal();
      renderMobileActiveView();
      if (showMsg) toast('تمت المزامنة والرفع للسحابة بنجاح ✓');
    } catch (err) {
      if (showMsg) toast('تعذر الرفع: ' + err.message);
    } finally {
      isSyncing = false;
      updateSyncPill();
    }
  };

  window.addEventListener('online', () => {
    updateSyncPill();
    syncMobileNow(false);
  });
  window.addEventListener('offline', () => updateSyncPill());

  document.addEventListener('DOMContentLoaded', () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    loadLocalSession();
    parseQueryParams();
    if (session && session.centerCode && session.pin) {
      enterAppView();
      if (navigator.onLine) syncMobileNow(false);
    }
  });
})();
