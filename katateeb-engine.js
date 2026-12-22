/**
 * ============================================================================
 * Katateeb Engine — المحرك الشامل لبرنامج كتاتيب لإدارة حلقات التحفيظ (الإصدار 1)
 * ============================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'katateeb_app_data_v1';
  const TERMS_KEY = 'katateeb_terms_accepted_v1';

  // حالة الجلسة الحالية (مشرف عام / مشرف فرعي / معلم)
  let currentSession = {
    role: 'admin',      // 'admin' | 'supervisor' | 'teacher'
    userId: 'admin',
    userName: 'المشرف العام',
    allowedCircleIds: null // null = جميع الحلقات
  };
  let selectedLoginRole = 'admin';
  let syncInProgress = false;
  let syncAutoTimer = null;
  let bulkWaCancelled = false;

  // =========================================================================
  // 1. البنية الافتراضية لقاعدة بيانات كتاتيب
  // =========================================================================
  function randomHex(len) {
    const chars = 'abcdef0123456789';
    let out = '';
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function generateCenterCode() {
    const num = Math.floor(1000 + Math.random() * 9000);
    return `KTB-${num}`;
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function defaultCriteria() {
    return [
      { id: 'c_discipline', name: 'الانضباط والحضور', points: 5, color: '#059669' },
      { id: 'c_hifz', name: 'جودة الحفظ', points: 10, color: '#d97706' },
      { id: 'c_morals', name: 'الانضباط الأخلاقي', points: 5, color: '#0284c7' },
      { id: 'c_calm', name: 'الهدوء وقت الحلقة', points: 5, color: '#7c3aed' },
      { id: 'c_review', name: 'إتقان المراجعة', points: 5, color: '#0f766e' }
    ];
  }

  function createDefaultData() {
    return {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      center: {
        centerCode: generateCenterCode(),
        syncSecret: randomHex(32),
        name: 'مجمع حلقات تحفيظ القرآن الكريم',
        organization: 'الجمعية الخيرية لتحفيظ القرآن الكريم',
        gender: 'boys',
        generalSupervisor: 'المشرف العام',
        pin: '2129',
        logo: '',
        mobileUrl: 'https://abusarahth-cmd.github.io/halaqat/',
        cloudUrl: (window.KatateebCloud && window.KatateebCloud.DEFAULT_CLOUD_URL) || '',
        cloudAnonKey: (window.KatateebCloud && window.KatateebCloud.DEFAULT_CLOUD_ANON_KEY) || '',
        autoSync: true,
        lastSyncAt: null
      },
      supervisors: [],
      circles: [],
      teachers: [],
      students: [],
      pointCriteria: defaultCriteria(),
      dailyLogs: [],
      pointLogs: [],
      syncMeta: {
        lastServerPullAt: null,
        pendingCount: 0
      }
    };
  }

  let appData = createDefaultData();

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        appData = mergeDefaults(parsed);
        return;
      }
    } catch (e) {}

    // محاولة الاسترجاع من ملف القرص backup_data.json إن وجد
    try {
      if (typeof require === 'function') {
        const { ipcRenderer } = require('electron');
        const res = ipcRenderer.sendSync('get-backup-json-sync');
        if (res && res.success && res.data && res.data.center) {
          appData = mergeDefaults(res.data);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
          return;
        }
      }
    } catch (e) {}

    appData = createDefaultData();
    saveData(true);
  }

  function mergeDefaults(parsed) {
    const def = createDefaultData();
    const merged = Object.assign({}, def, parsed || {});
    merged.center = Object.assign({}, def.center, (parsed && parsed.center) || {});
    if (!merged.center.centerCode) merged.center.centerCode = generateCenterCode();
    if (!merged.center.syncSecret) merged.center.syncSecret = randomHex(32);
    if (!merged.center.pin) merged.center.pin = '2129';
    if (!merged.center.cloudUrl && window.KatateebCloud && window.KatateebCloud.DEFAULT_CLOUD_URL) {
      merged.center.cloudUrl = window.KatateebCloud.DEFAULT_CLOUD_URL;
    }
    if (!merged.center.cloudAnonKey && window.KatateebCloud && window.KatateebCloud.DEFAULT_CLOUD_ANON_KEY) {
      merged.center.cloudAnonKey = window.KatateebCloud.DEFAULT_CLOUD_ANON_KEY;
    }
    if (!Array.isArray(merged.supervisors)) merged.supervisors = [];
    if (!Array.isArray(merged.circles)) merged.circles = [];
    if (!Array.isArray(merged.teachers)) merged.teachers = [];
    if (!Array.isArray(merged.students)) merged.students = [];
    if (!Array.isArray(merged.pointCriteria) || merged.pointCriteria.length === 0) {
      merged.pointCriteria = defaultCriteria();
    }
    if (!Array.isArray(merged.dailyLogs)) merged.dailyLogs = [];
    if (!Array.isArray(merged.pointLogs)) merged.pointLogs = [];
    merged.syncMeta = Object.assign({}, def.syncMeta, (parsed && parsed.syncMeta) || {});
    return merged;
  }

  function saveData(skipAutoSync) {
    appData.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch (e) {
      showToast('تنبيه: اقتربت مساحة التخزين المحلي من الامتلاء، يرجى أخذ نسخة احتياطية.', 'warning');
    }
    try {
      if (window.electronAPI && window.electronAPI.saveBackupJson) {
        window.electronAPI.saveBackupJson(appData);
      }
    } catch (e) {}
    if (!skipAutoSync && appData.center.autoSync) {
      scheduleBackgroundSync();
    }
  }
  window.saveKatateebData = saveData;

  let bgSyncDebounce = null;
  function scheduleBackgroundSync() {
    if (bgSyncDebounce) clearTimeout(bgSyncDebounce);
    bgSyncDebounce = setTimeout(() => {
      if (navigator.onLine && window.KatateebCloud && window.KatateebCloud.getConfig(appData.center).configured) {
        triggerCloudSync(false);
      }
    }, 3500);
  }

  // =========================================================================
  // 2. أدوات مساعدة عامة (Escaping, Toast, Modals, Helpers)
  // =========================================================================
  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type || 'info'}`;
    const icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-times-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle';
    el.innerHTML = `<i class="fas ${icon}"></i><span>${escapeHtml(msg)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(10px)';
      el.style.transition = '0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }
  window.showToast = showToast;

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('open');
  }
  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }
  window.openModal = openModal;
  window.closeModal = closeModal;

  function copyTextQuick(text, toastMsg) {
    const val = String(text || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(() => showToast(toastMsg || 'تم النسخ', 'success'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = val;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(toastMsg || 'تم النسخ', 'success');
    }
  }
  window.copyTextQuick = copyTextQuick;

  function generateUniquePin() {
    const used = new Set([String(appData.center.pin || '2129')]);
    appData.teachers.forEach((t) => used.add(String(t.pin)));
    appData.supervisors.forEach((s) => used.add(String(s.pin)));
    for (let i = 0; i < 200; i++) {
      const candidate = String(Math.floor(1000 + Math.random() * 9000));
      if (!used.has(candidate)) return candidate;
    }
    return String(Math.floor(10000 + Math.random() * 89999));
  }
  window.generateUniquePin = generateUniquePin;

  function getAccessibleCircles() {
    if (currentSession.allowedCircleIds === null) return appData.circles;
    const set = new Set(currentSession.allowedCircleIds);
    return appData.circles.filter((c) => set.has(c.id));
  }

  function getAccessibleStudents(circleFilter) {
    const circles = getAccessibleCircles();
    const allowedSet = new Set(circles.map((c) => c.id));
    return appData.students.filter((s) => {
      if (currentSession.allowedCircleIds !== null && !allowedSet.has(s.circleId)) return false;
      if (circleFilter && circleFilter !== 'all') {
        if (circleFilter === 'unassigned') return !s.circleId;
        return s.circleId === circleFilter;
      }
      return true;
    });
  }

  function getCircleById(id) {
    return appData.circles.find((c) => c.id === id) || null;
  }

  function getTeacherForCircle(circleId) {
    return appData.teachers.find((t) => Array.isArray(t.circleIds) ? t.circleIds.includes(circleId) : t.circleId === circleId) || null;
  }

  function getStudentPoints(studentId) {
    let sum = 0;
    for (let i = 0; i < appData.pointLogs.length; i++) {
      if (appData.pointLogs[i].studentId === studentId) {
        sum += Number(appData.pointLogs[i].points) || 0;
      }
    }
    return sum;
  }

  function getStudentAttendanceStats(studentId, fromDate, toDate) {
    let present = 0, absent = 0, late = 0, excused = 0, total = 0;
    for (let i = 0; i < appData.dailyLogs.length; i++) {
      const log = appData.dailyLogs[i];
      if (log.studentId !== studentId) continue;
      if (fromDate && log.date < fromDate) continue;
      if (toDate && log.date > toDate) continue;
      total++;
      if (log.status === 'present') present++;
      else if (log.status === 'absent') absent++;
      else if (log.status === 'late') late++;
      else if (log.status === 'excused') excused++;
    }
    return { present, absent, late, excused, total };
  }

  function getLatestHifzLog(studentId) {
    let latest = null;
    for (let i = 0; i < appData.dailyLogs.length; i++) {
      const log = appData.dailyLogs[i];
      if (log.studentId === studentId && (log.hifzSurah || log.reviewText)) {
        if (!latest || log.date > latest.date) latest = log;
      }
    }
    return latest;
  }

  // =========================================================================
  // 3. شاشة الاتفاقية وشاشة الدخول بالصلاحيات
  // =========================================================================
  function initTermsAndLock() {
    const accepted = localStorage.getItem(TERMS_KEY) === 'true';
    const termsEl = document.getElementById('terms-screen');
    const lockEl = document.getElementById('lock-screen');
    if (accepted && termsEl) {
      termsEl.classList.add('hidden');
    }
    if (lockEl) {
      lockEl.classList.remove('hidden');
      const sub = document.getElementById('lock-center-subtitle');
      if (sub && appData.center.name) {
        sub.textContent = appData.center.name;
      }
    }
  }

  window.acceptTermsAndProceed = function () {
    localStorage.setItem(TERMS_KEY, 'true');
    const termsEl = document.getElementById('terms-screen');
    if (termsEl) termsEl.classList.add('hidden');
    const pinInput = document.getElementById('unlock-pin-input');
    if (pinInput) pinInput.focus();
  };

  window.selectLoginRole = function (role) {
    selectedLoginRole = role;
    ['admin', 'supervisor', 'teacher'].forEach((r) => {
      const btn = document.getElementById(`role-btn-${r}`);
      if (btn) btn.classList.toggle('active', r === role);
    });
    const hint = document.getElementById('login-role-hint');
    if (hint) {
      if (role === 'admin') hint.textContent = 'أدخل الرقم السري للمشرف العام (الافتراضي لأول مرة: 2129)';
      else if (role === 'supervisor') hint.textContent = 'أدخل الرقم السري الخاص بمشرف الحلقات';
      else hint.textContent = 'أدخل الرقم السري الخاص بالمعلم لفتح حلقته وطلابه فقط';
    }
    const err = document.getElementById('lock-error');
    if (err) err.style.display = 'none';
    const inp = document.getElementById('unlock-pin-input');
    if (inp) { inp.value = ''; inp.focus(); }
  };

  window.unlockApp = function () {
    const inp = document.getElementById('unlock-pin-input');
    const err = document.getElementById('lock-error');
    const entered = String((inp && inp.value) || '').trim();
    if (!entered) {
      if (err) { err.textContent = 'يرجى إدخال الرقم السري'; err.style.display = 'block'; }
      return;
    }

    if (selectedLoginRole === 'admin') {
      if (entered !== String(appData.center.pin || '2129')) {
        if (err) { err.textContent = 'الرقم السري للمشرف العام غير صحيح!'; err.style.display = 'block'; }
        return;
      }
      currentSession = {
        role: 'admin',
        userId: 'admin',
        userName: appData.center.generalSupervisor || 'المشرف العام',
        allowedCircleIds: null
      };
    } else if (selectedLoginRole === 'supervisor') {
      const sup = appData.supervisors.find((s) => String(s.pin).trim() === entered);
      if (!sup) {
        if (err) { err.textContent = 'لم يتم العثور على مشرف بهذا الرقم السري!'; err.style.display = 'block'; }
        return;
      }
      currentSession = {
        role: 'supervisor',
        userId: sup.id,
        userName: `المشرف: ${sup.name}`,
        allowedCircleIds: (Array.isArray(sup.circleIds) && sup.circleIds.length > 0) ? sup.circleIds : null
      };
    } else {
      const tch = appData.teachers.find((t) => String(t.pin).trim() === entered);
      if (!tch) {
        if (err) { err.textContent = 'الرقم السري للمعلم غير صحيح! تواصل مع المشرف للحصول على رقمك السري.'; err.style.display = 'block'; }
        return;
      }
      const cIds = Array.isArray(tch.circleIds) ? tch.circleIds : (tch.circleId ? [tch.circleId] : []);
      currentSession = {
        role: 'teacher',
        userId: tch.id,
        userName: `المعلم: ${tch.name}`,
        allowedCircleIds: cIds
      };
    }

    if (err) err.style.display = 'none';
    if (inp) inp.value = '';
    const lockEl = document.getElementById('lock-screen');
    if (lockEl) lockEl.classList.add('hidden');

    applyRoleVisibility();
    refreshAllUI();

    // المعلم يفتح مباشرة على تبويب الحضور وتقييم الحفظ الخاص بحلقته
    if (currentSession.role === 'teacher') {
      switchTab('attendance');
    } else {
      switchTab('dashboard');
    }

    // التحقق من حالة الترخيص بعد الدخول
    if (window.LicenseGuard && typeof window.LicenseGuard.evaluate === 'function') {
      const st = window.LicenseGuard.evaluate();
      if (st && st.isLocked) {
        window.LicenseGuard.openActivationModal(false);
      }
    }

    showToast(`أهلاً بك ${currentSession.userName}`, 'success');
  };

  window.lockApp = function () {
    const lockEl = document.getElementById('lock-screen');
    if (lockEl) lockEl.classList.remove('hidden');
    const inp = document.getElementById('unlock-pin-input');
    if (inp) { inp.value = ''; inp.focus(); }
  };

  window.exitApp = function () {
    if (confirm('هل ترغب في إغلاق برنامج كتاتيب؟ (جميع بياناتك محفوظة تلقائياً)')) {
      saveData(true);
      if (window.electronAPI && window.electronAPI.quitApp) {
        window.electronAPI.quitApp();
      } else {
        window.close();
      }
    }
  };

  function applyRoleVisibility() {
    const roleBadge = document.getElementById('sidebar-role-badge');
    if (roleBadge) {
      const icon = currentSession.role === 'admin' ? 'fa-user-shield' : currentSession.role === 'supervisor' ? 'fa-user-tie' : 'fa-chalkboard-teacher';
      roleBadge.innerHTML = `<i class="fas ${icon}"></i> <span>${escapeHtml(currentSession.userName)}</span>`;
    }
    document.querySelectorAll('.nav-item[data-roles]').forEach((item) => {
      const allowed = (item.getAttribute('data-roles') || '').split(',');
      item.classList.toggle('hidden-role', !allowed.includes(currentSession.role));
    });
    const critBtn = document.getElementById('btn-manage-criteria');
    if (critBtn) critBtn.style.display = currentSession.role === 'admin' ? '' : 'none';
  }

  window.switchTab = function (tabId, navEl) {
    document.querySelectorAll('.tab-section').forEach((sec) => sec.classList.remove('active'));
    const target = document.getElementById(`tab-${tabId}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-item').forEach((item) => {
      const t = item.getAttribute('data-tab');
      if (t) item.classList.toggle('active', t === tabId);
    });

    if (tabId === 'dashboard') renderDashboard();
    else if (tabId === 'attendance') renderAttendanceTab();
    else if (tabId === 'points') renderPointsTab();
    else if (tabId === 'circles') renderCirclesAndTeachersTab();
    else if (tabId === 'students') renderStudentsTab();
    else if (tabId === 'reports') renderReportsTab();
    else if (tabId === 'settings') renderSettingsTab();
    else if (tabId === 'subscription') window.updateSubscriptionUI();
  };

  // =========================================================================
  // 4. تحديث الهوية والترويسة والقوائم المنسدلة
  // =========================================================================
  function applyThemeAndHeader() {
    const g = appData.center.gender === 'girls' ? 'girls' : 'boys';
    document.documentElement.className = g === 'girls' ? 'theme-girls' : 'theme-boys';
    document.body.classList.toggle('theme-girls', g === 'girls');
    document.body.classList.toggle('theme-boys', g === 'boys');

    const nameEl = document.getElementById('top-center-name');
    if (nameEl) nameEl.textContent = appData.center.name || 'مجمع حلقات تحفيظ القرآن الكريم';

    const orgEl = document.getElementById('top-center-org');
    if (orgEl) {
      const secLabel = g === 'girls' ? 'دور التحفيظ النسائية' : 'حلقات البنين';
      orgEl.textContent = `${appData.center.organization || 'تحفيظ القرآن الكريم'} — ${secLabel}`;
    }

    const codeBadge = document.getElementById('top-center-code-badge');
    if (codeBadge) codeBadge.textContent = `رمز المجمع: ${appData.center.centerCode}`;

    const logoSrc = appData.center.logo || 'icon.png';
    const topLogo = document.getElementById('top-center-logo');
    const setLogo = document.getElementById('set-logo-preview');
    if (topLogo) topLogo.src = logoSrc;
    if (setLogo) setLogo.src = logoSrc;

    updateCloudStatusIndicators();
  }

  function populateCircleDropdowns() {
    const circles = getAccessibleCircles();
    const fill = (selectId, includeAll, includeUnassigned, allLabel) => {
      const sel = document.getElementById(selectId);
      if (!sel) return;
      const prev = sel.value;
      let html = '';
      if (includeAll) html += `<option value="all">${allLabel || 'جميع الحلقات'}</option>`;
      if (includeUnassigned) html += `<option value="unassigned">طلاب غير مسندين لحلقة</option>`;
      circles.forEach((c) => {
        const count = appData.students.filter((s) => s.circleId === c.id).length;
        html += `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${count} طالب)</option>`;
      });
      if (!html) html = '<option value="">لا توجد حلقات مضافة بعد</option>';
      sel.innerHTML = html;
      if (prev && Array.from(sel.options).some((o) => o.value === prev)) {
        sel.value = prev;
      }
    };

    fill('dash-circle-filter', currentSession.role !== 'teacher', false, 'جميع الحلقات المتاحة');
    fill('att-circle-select', false, false);
    fill('pts-circle-select', false, false);
    fill('std-circle-filter', true, true, 'جميع الحلقات');
    fill('std-bulk-assign-circle', false, false);
    fill('rep-circle-select', currentSession.role !== 'teacher', false, 'جميع الحلقات');
    fill('bulk-wa-circle', true, false, 'جميع طلاب المجمع');

    // قوائم المودالات
    const modalCircleOpts = '<option value="">-- بدون حلقة حالياً --</option>' +
      appData.circles.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
    ['tch-circle', 'std-circle'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = modalCircleOpts;
    });
  }

  function refreshAllUI() {
    applyThemeAndHeader();
    populateCircleDropdowns();
    renderDashboard();
    renderCirclesAndTeachersTab();
    renderStudentsTab();
    renderAttendanceTab();
    renderPointsTab();
    renderSettingsTab();
    window.updateSubscriptionUI();
  }

  // =========================================================================
  // 5. لوحة التحكم والشرف والمواظبين والأكثر غياباً
  // =========================================================================
  window.renderDashboard = function () {
    const filterEl = document.getElementById('dash-circle-filter');
    const selectedCircle = (filterEl && filterEl.value) || 'all';
    const circles = getAccessibleCircles();
    const visibleCircles = selectedCircle === 'all' ? circles : circles.filter((c) => c.id === selectedCircle);
    const students = getAccessibleStudents(selectedCircle);
    const today = todayStr();

    document.getElementById('stat-circles').textContent = visibleCircles.length;
    document.getElementById('stat-teachers-sub').textContent = `المعلمون: ${appData.teachers.length}`;
    document.getElementById('stat-students').textContent = students.length;
    const unassigned = appData.students.filter((s) => !s.circleId).length;
    document.getElementById('stat-unassigned-sub').textContent = `غير مسندين: ${unassigned}`;

    let todayPresent = 0, todayAbsent = 0, totalPoints = 0;
    const studentMetrics = students.map((st) => {
      const pts = getStudentPoints(st.id);
      const att = getStudentAttendanceStats(st.id);
      totalPoints += pts;
      const todayLog = appData.dailyLogs.find((l) => l.studentId === st.id && l.date === today);
      if (todayLog) {
        if (todayLog.status === 'present' || todayLog.status === 'late') todayPresent++;
        else if (todayLog.status === 'absent') todayAbsent++;
      }
      const cir = getCircleById(st.circleId);
      const tch = cir ? getTeacherForCircle(cir.id) : null;
      return {
        student: st,
        circleName: cir ? cir.name : 'غير مسند',
        teacherName: tch ? tch.name : '---',
        points: pts,
        present: att.present + att.late,
        absent: att.absent,
        totalLogs: att.total
      };
    });

    document.getElementById('stat-today-present').textContent = todayPresent;
    document.getElementById('stat-today-absent-sub').textContent = `الغياب اليوم: ${todayAbsent}`;
    document.getElementById('stat-total-points').textContent = totalPoints;

    // 1) لوحة الشرف — ترتيب بالنقاط
    const ranked = [...studentMetrics].sort((a, b) => b.points - a.points || a.absent - b.absent || b.present - a.present);
    document.getElementById('stat-top-student-sub').textContent = ranked[0] && ranked[0].points > 0
      ? `المتصدر: ${ranked[0].student.name} (${ranked[0].points})`
      : 'المتصدر: ---';

    const lbTbody = document.getElementById('dash-leaderboard-tbody');
    if (ranked.length === 0) {
      lbTbody.innerHTML = '<tr><td colspan="8" class="empty-state"><i class="fas fa-book-open"></i>لا يوجد طلاب مضافون بعد. ابدأ بإضافة الحلقات والطلاب من القائمة الجانبية.</td></tr>';
    } else {
      lbTbody.innerHTML = ranked.slice(0, 25).map((item, idx) => {
        const rankCls = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : 'rank-other';
        return `
          <tr>
            <td><span class="rank-medal ${rankCls}">${idx + 1}</span></td>
            <td><strong>${escapeHtml(item.student.name)}</strong></td>
            <td>${escapeHtml(item.circleName)}</td>
            <td>${escapeHtml(item.teacherName)}</td>
            <td><span class="badge badge-success">${item.present}</span></td>
            <td><span class="badge ${item.absent > 0 ? 'badge-danger' : 'badge-info'}">${item.absent}</span></td>
            <td><span class="badge badge-gold" style="font-size: 0.9rem;"><i class="fas fa-star"></i> ${item.points}</span></td>
            <td style="text-align: center;">
              <button type="button" class="btn btn-sm btn-outline" onclick="openStudentProfile('${item.student.id}')" title="ملف الطالب"><i class="fas fa-eye"></i></button>
              <button type="button" class="btn btn-sm btn-success" onclick="sendPraiseWhatsApp('${item.student.id}')" title="تهنئة ولي الأمر واتساب"><i class="fab fa-whatsapp"></i></button>
            </td>
          </tr>
        `;
      }).join('');
    }

    // 2) الطلاب المواظبون (صفر غياب)
    const perfect = studentMetrics.filter((m) => m.absent === 0).sort((a, b) => b.present - a.present || b.points - a.points);
    document.getElementById('dash-perfect-count').textContent = `${perfect.length} طالب`;
    const perfTbody = document.getElementById('dash-perfect-tbody');
    perfTbody.innerHTML = perfect.length === 0
      ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.2rem;">لا توجد بيانات حالياً</td></tr>'
      : perfect.slice(0, 30).map((m) => `
          <tr>
            <td><strong>${escapeHtml(m.student.name)}</strong></td>
            <td>${escapeHtml(m.circleName)}</td>
            <td><span class="badge badge-success">${m.present} يوم</span></td>
            <td><span class="badge badge-gold">${m.points}</span></td>
            <td>
              <button type="button" class="btn btn-sm btn-success" onclick="sendPraiseWhatsApp('${m.student.id}')" title="إرسال شكر لولي الأمر"><i class="fab fa-whatsapp"></i></button>
            </td>
          </tr>
        `).join('');

    // 3) الطلاب الأكثر غياباً
    const mostAbsent = studentMetrics.filter((m) => m.absent > 0).sort((a, b) => b.absent - a.absent);
    document.getElementById('dash-absent-count').textContent = `${mostAbsent.length} طالب`;
    const absTbody = document.getElementById('dash-most-absent-tbody');
    absTbody.innerHTML = mostAbsent.length === 0
      ? '<tr><td colspan="5" style="text-align:center;color:#059669;padding:1.2rem;font-weight:700;">ممتاز! لم يُسجل أي غياب حتى الآن.</td></tr>'
      : mostAbsent.slice(0, 30).map((m) => `
          <tr>
            <td><strong>${escapeHtml(m.student.name)}</strong></td>
            <td>${escapeHtml(m.circleName)}</td>
            <td><span class="badge badge-danger">${m.absent} يوم</span></td>
            <td dir="ltr">${escapeHtml(m.student.guardianPhone || '---')}</td>
            <td>
              <button type="button" class="btn btn-sm btn-danger" onclick="sendAbsenceAlertWhatsApp('${m.student.id}', ${m.absent})" title="إرسال تنبيه غياب لولي الأمر"><i class="fab fa-whatsapp"></i> تنبيه</button>
            </td>
          </tr>
        `).join('');

    // 4) ملخص الحلقات
    document.getElementById('dash-today-label').textContent = `تاريخ اليوم: ${today}`;
    const cirTbody = document.getElementById('dash-circles-summary-tbody');
    if (visibleCircles.length === 0) {
      cirTbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1.2rem;">لم تتم إضافة حلقات بعد. انتقل إلى «الحلقات والمعلمين» لإضافة حلقاتك.</td></tr>';
    } else {
      cirTbody.innerHTML = visibleCircles.map((c) => {
        const tch = getTeacherForCircle(c.id);
        const cStudents = appData.students.filter((s) => s.circleId === c.id);
        let cPres = 0, cAbs = 0, cPts = 0;
        cStudents.forEach((st) => {
          cPts += getStudentPoints(st.id);
          const l = appData.dailyLogs.find((x) => x.studentId === st.id && x.date === today);
          if (l) {
            if (l.status === 'present' || l.status === 'late') cPres++;
            else if (l.status === 'absent') cAbs++;
          }
        });
        const avgPts = cStudents.length ? Math.round(cPts / cStudents.length) : 0;
        return `
          <tr>
            <td><strong>${escapeHtml(c.name)}</strong></td>
            <td>${escapeHtml(tch ? tch.name : 'لم يُسند معلم')}</td>
            <td><span class="badge badge-info">${escapeHtml(c.period || 'العصر')}</span></td>
            <td><strong>${cStudents.length}</strong> / ${c.targetCapacity || 20}</td>
            <td><span class="badge badge-success">${cPres}</span></td>
            <td><span class="badge ${cAbs > 0 ? 'badge-danger' : 'badge-info'}">${cAbs}</span></td>
            <td><span class="badge badge-gold">${avgPts} نقطة</span></td>
            <td style="text-align: center;">
              <button type="button" class="btn btn-sm btn-primary" onclick="openCircleAttendance('${c.id}')"><i class="fas fa-book-reader"></i> المتابعة</button>
            </td>
          </tr>
        `;
      }).join('');
    }
  };

  window.openCircleAttendance = function (circleId) {
    const sel = document.getElementById('att-circle-select');
    if (sel) sel.value = circleId;
    switchTab('attendance');
  };

  // =========================================================================
  // 6. الحضور اليومي وتقييم الحفظ والمراجعة
  // =========================================================================
  window.renderAttendanceTab = function () {
    const dateInput = document.getElementById('att-date-input');
    if (dateInput && !dateInput.value) dateInput.value = todayStr();
    const date = (dateInput && dateInput.value) || todayStr();

    const sel = document.getElementById('att-circle-select');
    const circleId = sel ? sel.value : '';
    const circle = getCircleById(circleId);
    const tbody = document.getElementById('att-tbody');
    const heading = document.getElementById('att-circle-heading');
    const statsWrap = document.getElementById('att-quick-stats');

    if (!circle) {
      heading.innerHTML = '<i class="fas fa-users"></i> يرجى اختيار حلقة لبدء المتابعة';
      statsWrap.innerHTML = '';
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><i class="fas fa-mosque"></i>لا توجد حلقة محددة. أضف حلقات وأسند الطلاب لها أولاً.</td></tr>';
      return;
    }

    const tch = getTeacherForCircle(circle.id);
    heading.innerHTML = `<i class="fas fa-mosque"></i> ${escapeHtml(circle.name)} — المعلم: ${escapeHtml(tch ? tch.name : 'غير محدد')} — (${date})`;

    const students = appData.students.filter((s) => s.circleId === circle.id);
    if (students.length === 0) {
      statsWrap.innerHTML = '';
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><i class="fas fa-user-graduate"></i>لا يوجد طلاب مسندون لهذه الحلقة بعد.</td></tr>';
      return;
    }

    let cPresent = 0, cAbsent = 0, cLate = 0, cExcused = 0;
    tbody.innerHTML = students.map((st, idx) => {
      const logId = `${st.id}_${date}`;
      const log = appData.dailyLogs.find((l) => l.id === logId) || {};
      const status = log.status || '';
      if (status === 'present') cPresent++;
      else if (status === 'absent') cAbsent++;
      else if (status === 'late') cLate++;
      else if (status === 'excused') cExcused++;

      return `
        <tr data-student-id="${escapeHtml(st.id)}">
          <td>${idx + 1}</td>
          <td>
            <strong>${escapeHtml(st.name)}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);">النقاط: <strong style="color:#b45309;">${getStudentPoints(st.id)}</strong></div>
          </td>
          <td>
            <div class="att-btn-group">
              <button type="button" class="att-btn present ${status === 'present' ? 'active' : ''}" onclick="setAttendanceStatus('${st.id}','${date}','present')">حاضر</button>
              <button type="button" class="att-btn absent ${status === 'absent' ? 'active' : ''}" onclick="setAttendanceStatus('${st.id}','${date}','absent')">غائب</button>
              <button type="button" class="att-btn late ${status === 'late' ? 'active' : ''}" onclick="setAttendanceStatus('${st.id}','${date}','late')">متأخر</button>
              <button type="button" class="att-btn excused ${status === 'excused' ? 'active' : ''}" onclick="setAttendanceStatus('${st.id}','${date}','excused')">مستأذن</button>
            </div>
          </td>
          <td>
            <input type="text" class="form-control" style="padding:0.35rem 0.5rem;font-size:0.82rem;width:100%;" placeholder="مثال: النبأ 1-20"
              value="${escapeHtml(log.hifzSurah || '')}"
              onchange="updateDailyLogField('${st.id}','${date}','hifzSurah',this.value)">
          </td>
          <td>
            <select class="form-control" style="padding:0.35rem 0.45rem;font-size:0.82rem;width:100%;"
              onchange="updateDailyLogField('${st.id}','${date}','hifzGrade',this.value)">
              <option value="" ${!log.hifzGrade ? 'selected' : ''}>-- التقدير --</option>
              <option value="ممتاز" ${log.hifzGrade === 'ممتاز' ? 'selected' : ''}>ممتاز</option>
              <option value="جيد جداً" ${log.hifzGrade === 'جيد جداً' ? 'selected' : ''}>جيد جداً</option>
              <option value="جيد" ${log.hifzGrade === 'جيد' ? 'selected' : ''}>جيد</option>
              <option value="يحتاج إعادة" ${log.hifzGrade === 'يحتاج إعادة' ? 'selected' : ''}>يحتاج إعادة</option>
            </select>
          </td>
          <td>
            <input type="text" class="form-control" style="padding:0.35rem 0.5rem;font-size:0.82rem;width:100%;" placeholder="المراجعة..."
              value="${escapeHtml(log.reviewText || '')}"
              onchange="updateDailyLogField('${st.id}','${date}','reviewText',this.value)">
          </td>
          <td style="white-space:nowrap;">
            <input type="text" class="form-control" style="padding:0.32rem 0.45rem;font-size:0.8rem;width:110px;display:inline-block;" placeholder="ملاحظة"
              value="${escapeHtml(log.notes || '')}"
              onchange="updateDailyLogField('${st.id}','${date}','notes',this.value)">
            <button type="button" class="btn btn-sm btn-success" onclick="sendDailyReportWhatsApp('${st.id}','${date}')" title="إرسال تقرير اليوم لولي الأمر واتساب"><i class="fab fa-whatsapp"></i></button>
          </td>
        </tr>
      `;
    }).join('');

    statsWrap.innerHTML = `
      <span class="badge badge-success">حاضر: ${cPresent}</span>
      <span class="badge badge-danger">غائب: ${cAbsent}</span>
      <span class="badge badge-warning">متأخر: ${cLate}</span>
      <span class="badge badge-info">مستأذن: ${cExcused}</span>
    `;
  };

  function upsertDailyLog(studentId, date, patch) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    const logId = `${studentId}_${date}`;
    let log = appData.dailyLogs.find((l) => l.id === logId);
    if (!log) {
      log = {
        id: logId,
        studentId: st.id,
        circleId: st.circleId || '',
        date: date,
        status: 'present',
        hifzSurah: '',
        hifzGrade: '',
        reviewText: '',
        reviewGrade: '',
        notes: '',
        recordedBy: currentSession.userName,
        updatedAt: new Date().toISOString()
      };
      appData.dailyLogs.push(log);
    }
    Object.assign(log, patch, {
      circleId: st.circleId || log.circleId,
      recordedBy: currentSession.userName,
      updatedAt: new Date().toISOString()
    });
    saveData();
  }

  window.setAttendanceStatus = function (studentId, date, status) {
    upsertDailyLog(studentId, date, { status });
    renderAttendanceTab();
  };

  window.updateDailyLogField = function (studentId, date, field, value) {
    const patch = {};
    patch[field] = value;
    upsertDailyLog(studentId, date, patch);
  };

  window.markAllPresent = function () {
    const circleId = document.getElementById('att-circle-select').value;
    const date = document.getElementById('att-date-input').value || todayStr();
    const students = appData.students.filter((s) => s.circleId === circleId);
    if (students.length === 0) return showToast('لا يوجد طلاب في هذه الحلقة', 'warning');
    students.forEach((st) => upsertDailyLog(st.id, date, { status: 'present' }));
    renderAttendanceTab();
    showToast(`تم تحضير جميع طلاب الحلقة (${students.length} طالب) كـ حاضر`, 'success');
  };

  window.saveAttendanceAndSync = function () {
    saveData(true);
    showToast('تم حفظ بيانات الحضور والحفظ محلياً', 'success');
    triggerCloudSync(true);
  };

  // =========================================================================
  // 7. نظام النقاط التحفيزية
  // =========================================================================
  window.renderPointsTab = function () {
    const legend = document.getElementById('pts-criteria-legend');
    legend.innerHTML = appData.pointCriteria.map((c) => `
      <span class="badge" style="background:#fff;border:1.5px solid ${escapeHtml(c.color || '#d97706')};color:#1f2937;padding:0.4rem 0.75rem;">
        <i class="fas fa-star" style="color:${escapeHtml(c.color || '#d97706')};"></i>
        ${escapeHtml(c.name)}
        <strong style="color:${escapeHtml(c.color || '#d97706')};">(+${c.points})</strong>
      </span>
    `).join('');

    const circleId = document.getElementById('pts-circle-select').value;
    const students = appData.students.filter((s) => s.circleId === circleId);
    const tbody = document.getElementById('pts-students-tbody');

    if (students.length === 0) {
      document.getElementById('pts-circle-total-badge').textContent = 'إجمالي نقاط الحلقة: 0';
      tbody.innerHTML = '<tr><td colspan="5" class="empty-state"><i class="fas fa-star"></i>اختر حلقة تحتوي على طلاب لمنح النقاط التحفيزية.</td></tr>';
    } else {
      const sorted = students.map((s) => ({ student: s, points: getStudentPoints(s.id) }))
        .sort((a, b) => b.points - a.points);
      const total = sorted.reduce((acc, x) => acc + x.points, 0);
      document.getElementById('pts-circle-total-badge').textContent = `إجمالي نقاط الحلقة: ${total} نقطة`;

      tbody.innerHTML = sorted.map((item, idx) => {
        const rankCls = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : 'rank-other';
        const chips = appData.pointCriteria.map((c) => `
          <button type="button" class="criteria-chip" style="border-color:${escapeHtml(c.color || '#d97706')}55;"
            onclick="awardQuickPoints('${item.student.id}','${c.id}')">
            <span style="color:${escapeHtml(c.color || '#d97706')};">+${c.points}</span>
            <span>${escapeHtml(c.name)}</span>
          </button>
        `).join(' ');
        return `
          <tr>
            <td><span class="rank-medal ${rankCls}">${idx + 1}</span></td>
            <td><strong>${escapeHtml(item.student.name)}</strong></td>
            <td><span class="badge badge-gold" style="font-size:0.95rem;"><i class="fas fa-star"></i> ${item.points}</span></td>
            <td><div style="display:flex;gap:5px;flex-wrap:wrap;">${chips}</div></td>
            <td style="text-align:center;">
              <button type="button" class="btn btn-sm btn-outline" onclick="openStudentProfile('${item.student.id}')"><i class="fas fa-history"></i> التفاصيل</button>
            </td>
          </tr>
        `;
      }).join('');
    }

    // أحدث حركات النقاط
    const allowedSet = new Set(getAccessibleCircles().map((c) => c.id));
    const recentLogs = appData.pointLogs
      .filter((p) => currentSession.allowedCircleIds === null || allowedSet.has(p.circleId))
      .slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 30);

    const logsTbody = document.getElementById('pts-recent-logs-tbody');
    logsTbody.innerHTML = recentLogs.length === 0
      ? '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1rem;">لم تُسجل حركات نقاط بعد.</td></tr>'
      : recentLogs.map((p) => {
          const st = appData.students.find((s) => s.id === p.studentId);
          const cir = getCircleById(p.circleId);
          const isNeg = Number(p.points) < 0;
          return `
            <tr>
              <td>${escapeHtml(p.date || '')}</td>
              <td><strong>${escapeHtml(st ? st.name : '---')}</strong></td>
              <td>${escapeHtml(cir ? cir.name : '---')}</td>
              <td>${escapeHtml(p.criteriaName || p.note || 'نقاط')}</td>
              <td><span class="badge ${isNeg ? 'badge-danger' : 'badge-gold'}">${isNeg ? p.points : '+' + p.points}</span></td>
              <td>${escapeHtml(p.recordedBy || '---')}</td>
              <td>
                <button type="button" class="btn btn-sm btn-danger" onclick="deletePointLog('${p.id}')"><i class="fas fa-trash"></i></button>
              </td>
            </tr>
          `;
        }).join('');
  };

  window.awardQuickPoints = function (studentId, criteriaId) {
    const st = appData.students.find((s) => s.id === studentId);
    const crit = appData.pointCriteria.find((c) => c.id === criteriaId);
    if (!st || !crit) return;

    appData.pointLogs.push({
      id: generateId('pt'),
      studentId: st.id,
      circleId: st.circleId || '',
      date: todayStr(),
      criteriaId: crit.id,
      criteriaName: crit.name,
      points: Number(crit.points) || 5,
      note: '',
      recordedBy: currentSession.userName,
      createdAt: new Date().toISOString()
    });
    saveData();
    renderPointsTab();
    showToast(`تم منح +${crit.points} نقطة للطالب ${st.name} (${crit.name})`, 'success');
  };

  window.openCustomPointsModal = function () {
    const circleId = document.getElementById('pts-circle-select').value;
    const list = circleId ? appData.students.filter((s) => s.circleId === circleId) : getAccessibleStudents('all');
    const sel = document.getElementById('cpts-student');
    sel.innerHTML = list.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
    document.getElementById('cpts-value').value = 10;
    document.getElementById('cpts-reason').value = '';
    openModal('modal-custom-points');
  };

  window.submitCustomPoints = function () {
    const studentId = document.getElementById('cpts-student').value;
    const pts = parseInt(document.getElementById('cpts-value').value, 10);
    const reason = (document.getElementById('cpts-reason').value || '').trim() || 'نقاط مخصصة';
    if (!studentId || isNaN(pts) || pts === 0) return showToast('يرجى اختيار طالب وعدد نقاط صحيح', 'warning');
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;

    appData.pointLogs.push({
      id: generateId('pt'),
      studentId: st.id,
      circleId: st.circleId || '',
      date: todayStr(),
      criteriaId: 'custom',
      criteriaName: reason,
      points: pts,
      note: reason,
      recordedBy: currentSession.userName,
      createdAt: new Date().toISOString()
    });
    saveData();
    closeModal('modal-custom-points');
    renderPointsTab();
    showToast(`تم تسجيل (${pts > 0 ? '+' + pts : pts}) نقطة للطالب ${st.name}`, 'success');
  };

  window.deletePointLog = function (logId) {
    if (!confirm('حذف حركة النقاط هذه؟')) return;
    appData.pointLogs = appData.pointLogs.filter((p) => p.id !== logId);
    saveData();
    renderPointsTab();
  };

  window.openCriteriaModal = function () {
    renderCriteriaEditor();
    openModal('modal-criteria');
  };

  function renderCriteriaEditor() {
    const wrap = document.getElementById('criteria-editor-list');
    wrap.innerHTML = appData.pointCriteria.map((c, i) => `
      <div style="display:flex;gap:0.5rem;align-items:center;">
        <input type="text" class="form-control" style="flex:1;" value="${escapeHtml(c.name)}" onchange="updateCriterion(${i},'name',this.value)">
        <input type="number" class="form-control" style="width:85px;" value="${c.points}" onchange="updateCriterion(${i},'points',Number(this.value))">
        <button type="button" class="btn btn-sm btn-danger" onclick="removeCriterion(${i})"><i class="fas fa-trash"></i></button>
      </div>
    `).join('');
  }

  window.updateCriterion = function (idx, field, val) {
    if (appData.pointCriteria[idx]) {
      appData.pointCriteria[idx][field] = val;
      saveData();
      renderPointsTab();
    }
  };
  window.removeCriterion = function (idx) {
    appData.pointCriteria.splice(idx, 1);
    saveData();
    renderCriteriaEditor();
    renderPointsTab();
  };
  window.addPointCriterion = function () {
    const name = (document.getElementById('new-crit-name').value || '').trim();
    const pts = parseInt(document.getElementById('new-crit-points').value, 10) || 5;
    if (!name) return showToast('أدخل اسم المعيار', 'warning');
    appData.pointCriteria.push({ id: generateId('crit'), name, points: pts, color: '#047857' });
    document.getElementById('new-crit-name').value = '';
    saveData();
    renderCriteriaEditor();
    renderPointsTab();
  };

  // =========================================================================
  // 8. إدارة الحلقات والمعلمين (يدوي + إكسل + روابط دخول الجوال)
  // =========================================================================
  window.renderCirclesAndTeachersTab = function () {
    const circles = getAccessibleCircles();
    document.getElementById('circles-count-lbl').textContent = circles.length;
    const cTbody = document.getElementById('circles-tbody');

    if (circles.length === 0) {
      cTbody.innerHTML = '<tr><td colspan="6" class="empty-state"><i class="fas fa-mosque"></i>لم تتم إضافة حلقات بعد. يمكنك استخدام زر «إنشاء حلقات سريعة» لإضافة 15 حلقة بضغطة زر!</td></tr>';
    } else {
      cTbody.innerHTML = circles.map((c, idx) => {
        const tch = getTeacherForCircle(c.id);
        const stCount = appData.students.filter((s) => s.circleId === c.id).length;
        return `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(c.name)}</strong>${c.location ? `<div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(c.location)}</div>` : ''}</td>
            <td><span class="badge badge-info">${escapeHtml(c.period || 'العصر')}</span></td>
            <td>${escapeHtml(tch ? tch.name : '---')}</td>
            <td><span class="badge badge-success">${stCount} طالب</span></td>
            <td style="white-space:nowrap;">
              <button type="button" class="btn btn-sm btn-outline" onclick="openCircleModal('${c.id}')"><i class="fas fa-edit"></i></button>
              <button type="button" class="btn btn-sm btn-danger" onclick="deleteCircle('${c.id}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>
        `;
      }).join('');
    }

    const allowedSet = new Set(circles.map((c) => c.id));
    const teachers = appData.teachers.filter((t) => {
      if (currentSession.allowedCircleIds === null) return true;
      const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
      return cIds.some((id) => allowedSet.has(id));
    });

    document.getElementById('teachers-count-lbl').textContent = teachers.length;
    const tTbody = document.getElementById('teachers-tbody');
    if (teachers.length === 0) {
      tTbody.innerHTML = '<tr><td colspan="5" class="empty-state"><i class="fas fa-chalkboard-teacher"></i>لم تتم إضافة معلمين بعد. أضف معلماً يدوياً أو استوردهم من إكسل.</td></tr>';
    } else {
      tTbody.innerHTML = teachers.map((t) => {
        const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
        const cNames = cIds.map((id) => { const c = getCircleById(id); return c ? c.name : ''; }).filter(Boolean).join('، ') || 'غير مسند';
        return `
          <tr>
            <td><strong>${escapeHtml(t.name)}</strong></td>
            <td dir="ltr">${escapeHtml(t.phone || '---')}</td>
            <td>${escapeHtml(cNames)}</td>
            <td><code style="background:#fef3c7;color:#92400e;padding:3px 8px;border-radius:6px;font-weight:900;font-size:0.9rem;">${escapeHtml(t.pin)}</code></td>
            <td style="white-space:nowrap;">
              <button type="button" class="btn btn-sm btn-gold-sm" onclick="showTeacherAccessModal('${t.id}')" title="رابط وباركود دخول المعلم على الجوال"><i class="fas fa-qrcode"></i></button>
              <button type="button" class="btn btn-sm btn-success" onclick="sendTeacherLoginWhatsApp('${t.id}')" title="إرسال رابط الدخول للمعلم واتساب"><i class="fab fa-whatsapp"></i></button>
              <button type="button" class="btn btn-sm btn-outline" onclick="openTeacherModal('${t.id}')"><i class="fas fa-edit"></i></button>
              <button type="button" class="btn btn-sm btn-danger" onclick="deleteTeacher('${t.id}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>
        `;
      }).join('');
    }
  };

  window.openCircleModal = function (id) {
    const c = id ? getCircleById(id) : null;
    document.getElementById('modal-circle-title').innerHTML = c ? '<i class="fas fa-edit"></i> تعديل الحلقة' : '<i class="fas fa-mosque"></i> إضافة حلقة جديدة';
    document.getElementById('cir-id').value = c ? c.id : '';
    document.getElementById('cir-name').value = c ? c.name : '';
    document.getElementById('cir-period').value = (c && c.period) || 'العصر';
    document.getElementById('cir-location').value = (c && c.location) || '';
    document.getElementById('cir-capacity').value = (c && c.targetCapacity) || 20;
    openModal('modal-circle');
  };

  window.saveCircle = function () {
    const id = document.getElementById('cir-id').value;
    const name = (document.getElementById('cir-name').value || '').trim();
    if (!name) return showToast('يرجى إدخال اسم الحلقة', 'warning');

    const obj = {
      id: id || generateId('cir'),
      name,
      period: document.getElementById('cir-period').value || 'العصر',
      location: (document.getElementById('cir-location').value || '').trim(),
      targetCapacity: parseInt(document.getElementById('cir-capacity').value, 10) || 20,
      active: true,
      updatedAt: new Date().toISOString()
    };

    if (id) {
      const idx = appData.circles.findIndex((c) => c.id === id);
      if (idx >= 0) appData.circles[idx] = Object.assign({}, appData.circles[idx], obj);
    } else {
      appData.circles.push(obj);
    }
    saveData();
    closeModal('modal-circle');
    populateCircleDropdowns();
    renderCirclesAndTeachersTab();
    renderDashboard();
    showToast('تم حفظ الحلقة بنجاح', 'success');
  };

  window.deleteCircle = function (id) {
    if (!confirm('حذف هذه الحلقة؟ (الطلاب المسندون لها سيصبحون غير مسندين ولن يُحذفوا)')) return;
    appData.circles = appData.circles.filter((c) => c.id !== id);
    appData.students.forEach((s) => { if (s.circleId === id) s.circleId = ''; });
    appData.teachers.forEach((t) => {
      if (Array.isArray(t.circleIds)) t.circleIds = t.circleIds.filter((x) => x !== id);
    });
    saveData();
    populateCircleDropdowns();
    renderCirclesAndTeachersTab();
    renderStudentsTab();
    renderDashboard();
    showToast('تم حذف الحلقة', 'info');
  };

  window.quickCreate15Circles = function () {
    const names = [
      'حلقة أبي بكر الصديق', 'حلقة عمر بن الخطاب', 'حلقة عثمان بن عفان', 'حلقة علي بن أبي طالب',
      'حلقة عبد الله بن مسعود', 'حلقة أبي بن كعب', 'حلقة زيد بن ثابت', 'حلقة معاذ بن جبل',
      'حلقة عبد الله بن عباس', 'حلقة أنس بن مالك', 'حلقة سعد بن أبي وقاص', 'حلقة خالد بن الوليد',
      'حلقة بلال بن رباح', 'حلقة سلمان الفارسي', 'حلقة مصعب بن عمير'
    ];
    const countStr = prompt('كم عدد الحلقات التي تريد إنشاءها تلقائياً؟ (الافتراضي: 15 حلقة)', '15');
    const count = parseInt(countStr, 10);
    if (!count || count < 1 || count > 60) return;
    for (let i = 0; i < count; i++) {
      const nm = names[i] || `حلقة التحفيظ (${i + 1})`;
      if (!appData.circles.some((c) => c.name === nm)) {
        appData.circles.push({
          id: generateId('cir'),
          name: nm,
          period: 'العصر',
          location: '',
          targetCapacity: 20,
          active: true,
          updatedAt: new Date().toISOString()
        });
      }
    }
    saveData();
    populateCircleDropdowns();
    renderCirclesAndTeachersTab();
    renderDashboard();
    showToast(`تم تجهيز الحلقات بنجاح (${appData.circles.length} حلقة)`, 'success');
  };

  window.openTeacherModal = function (id) {
    populateCircleDropdowns();
    const t = id ? appData.teachers.find((x) => x.id === id) : null;
    document.getElementById('modal-teacher-title').innerHTML = t ? '<i class="fas fa-edit"></i> تعديل بيانات المعلم' : '<i class="fas fa-user-plus"></i> إضافة معلم حلقة';
    document.getElementById('tch-id').value = t ? t.id : '';
    document.getElementById('tch-name').value = t ? t.name : '';
    document.getElementById('tch-phone').value = t ? (t.phone || '') : '';
    const firstCircle = t ? (Array.isArray(t.circleIds) ? t.circleIds[0] : t.circleId) : '';
    document.getElementById('tch-circle').value = firstCircle || '';
    document.getElementById('tch-pin').value = t ? t.pin : generateUniquePin();
    openModal('modal-teacher');
  };

  window.saveTeacher = function () {
    const id = document.getElementById('tch-id').value;
    const name = (document.getElementById('tch-name').value || '').trim();
    const phone = (document.getElementById('tch-phone').value || '').trim();
    const circleId = document.getElementById('tch-circle').value || '';
    const pin = (document.getElementById('tch-pin').value || '').trim();

    if (!name) return showToast('يرجى إدخال اسم المعلم', 'warning');
    if (!pin) return showToast('يرجى تحديد رقم سري للمعلم', 'warning');

    // منع تكرار الرقم السري مع معلم آخر أو المشرف العام
    const dupPin = pin === String(appData.center.pin) ||
      appData.teachers.some((t) => t.id !== id && String(t.pin) === pin) ||
      appData.supervisors.some((s) => String(s.pin) === pin);
    if (dupPin) {
      return showToast('هذا الرقم السري مستخدم لمستخدم آخر! يرجى اختيار رقم سري فريد.', 'error');
    }

    const obj = {
      id: id || generateId('tch'),
      name,
      phone,
      pin,
      circleIds: circleId ? [circleId] : [],
      active: true,
      updatedAt: new Date().toISOString()
    };

    if (id) {
      const idx = appData.teachers.findIndex((t) => t.id === id);
      if (idx >= 0) appData.teachers[idx] = Object.assign({}, appData.teachers[idx], obj);
    } else {
      appData.teachers.push(obj);
    }
    saveData();
    closeModal('modal-teacher');
    renderCirclesAndTeachersTab();
    renderDashboard();
    showToast('تم حفظ بيانات المعلم ورقمه السري بنجاح', 'success');
  };

  window.deleteTeacher = function (id) {
    if (!confirm('حذف هذا المعلم؟')) return;
    appData.teachers = appData.teachers.filter((t) => t.id !== id);
    saveData();
    renderCirclesAndTeachersTab();
    renderDashboard();
    showToast('تم حذف المعلم', 'info');
  };

  function buildMobilePortalUrl(pinOptional) {
    const base = (appData.center.mobileUrl || 'https://abusarahth-cmd.github.io/halaqat/').replace(/\/+$/, '');
    const params = new URLSearchParams();
    params.set('c', appData.center.centerCode);
    const defUrl = (window.KatateebCloud && window.KatateebCloud.DEFAULT_CLOUD_URL) || '';
    if (appData.center.cloudUrl && appData.center.cloudAnonKey && appData.center.cloudUrl !== defUrl) {
      params.set('u', appData.center.cloudUrl);
      params.set('k', appData.center.cloudAnonKey);
    }
    if (pinOptional) params.set('p', pinOptional);
    return `${base}/?${params.toString()}`;
  }

  window.showTeacherAccessModal = async function (teacherId) {
    const t = appData.teachers.find((x) => x.id === teacherId);
    if (!t) return;
    const cIds = Array.isArray(t.circleIds) ? t.circleIds : [];
    const cName = (cIds[0] && getCircleById(cIds[0])) ? getCircleById(cIds[0]).name : 'غير مسندة';
    const url = buildMobilePortalUrl();

    let qrImgHtml = '';
    try {
      if (window.electronAPI && window.electronAPI.generateQR) {
        const res = await window.electronAPI.generateQR(url);
        if (res && res.success) {
          qrImgHtml = `<img src="${res.dataUrl}" style="width:180px;height:180px;border-radius:10px;border:2px solid #d1fae5;margin:0.5rem auto;display:block;">`;
        }
      }
    } catch (e) {}

    document.getElementById('teacher-access-body').innerHTML = `
      <h4 style="color:var(--secondary);margin-bottom:0.3rem;">الأستاذ: ${escapeHtml(t.name)}</h4>
      <p style="font-size:0.86rem;color:var(--text-muted);margin-bottom:0.8rem;">الحلقة المسندة: <strong>${escapeHtml(cName)}</strong></p>
      ${qrImgHtml}
      <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:0.8rem;padding:0.85rem;margin:0.8rem 0;text-align:right;">
        <div style="margin-bottom:0.35rem;"><strong>رمز المجمع:</strong> <code style="font-size:1rem;color:#065f46;">${escapeHtml(appData.center.centerCode)}</code></div>
        <div><strong>الرقم السري للمعلم:</strong> <code style="font-size:1.1rem;color:#b45309;font-weight:900;">${escapeHtml(t.pin)}</code></div>
      </div>
      <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-outline" onclick="copyTextQuick('${escapeHtml(url)}', 'تم نسخ رابط الجوال')"><i class="fas fa-copy"></i> نسخ رابط الجوال</button>
        <button type="button" class="btn btn-sm btn-success" onclick="sendTeacherLoginWhatsApp('${t.id}')"><i class="fab fa-whatsapp"></i> إرسال البيانات للمعلم واتساب</button>
      </div>
    `;
    openModal('modal-teacher-access');
  };

  window.downloadTeachersTemplate = function () {
    if (typeof XLSX === 'undefined') return showToast('مكتبة إكسل غير متوفرة', 'error');
    const rows = [
      ['اسم المعلم', 'رقم الجوال', 'الحلقة المسندة', 'الرقم السري'],
      ['الشيخ عبدالله بن محمد', '0551234567', 'حلقة أبي بكر الصديق', '4101'],
      ['الأستاذ سعد بن خالد', '0557654321', 'حلقة عمر بن الخطاب', '4102']
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'المعلمين');
    XLSX.writeFile(wb, 'قالب_معلمين_كتاتيب.xlsx');
    showToast('تم تحميل قالب إكسل للمعلمين', 'success');
  };

  window.importTeachersExcel = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (rows.length < 2) return showToast('الملف فارغ أو لا يحتوي على بيانات', 'warning');

        const headers = rows[0].map((h) => String(h || '').trim());
        const findCol = (kws, fallback) => {
          const idx = headers.findIndex((h) => kws.some((k) => h.includes(k)));
          return idx >= 0 ? idx : fallback;
        };
        const cName = findCol(['اسم', 'المعلم', 'name'], 0);
        const cPhone = findCol(['جوال', 'هاتف', 'رقم', 'phone'], 1);
        const cCircle = findCol(['حلق', 'circle'], 2);
        const cPin = findCol(['سري', 'كود', 'pin', 'رمز'], 3);

        let added = 0;
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          const name = String(r[cName] || '').trim();
          if (!name) continue;
          const phone = String(r[cPhone] || '').trim();
          const circleName = String(r[cCircle] || '').trim();
          let pin = String(r[cPin] || '').trim();
          if (!pin || pin === String(appData.center.pin) || appData.teachers.some((t) => String(t.pin) === pin)) {
            pin = generateUniquePin();
          }

          let circleId = '';
          if (circleName) {
            let existingCircle = appData.circles.find((c) => c.name.trim() === circleName);
            if (!existingCircle) {
              existingCircle = { id: generateId('cir'), name: circleName, period: 'العصر', location: '', targetCapacity: 20, active: true, updatedAt: new Date().toISOString() };
              appData.circles.push(existingCircle);
            }
            circleId = existingCircle.id;
          }

          appData.teachers.push({
            id: generateId('tch'),
            name,
            phone,
            pin,
            circleIds: circleId ? [circleId] : [],
            active: true,
            updatedAt: new Date().toISOString()
          });
          added++;
        }
        saveData();
        populateCircleDropdowns();
        renderCirclesAndTeachersTab();
        renderDashboard();
        showToast(`تم استيراد ${added} معلماً بنجاح`, 'success');
      } catch (err) {
        showToast('تعذر قراءة ملف إكسل: ' + err.message, 'error');
      }
      ev.target.value = '';
    };
    reader.readAsArrayBuffer(file);
  };

  // =========================================================================
  // 9. إدارة الطلاب وتوزيعهم (يدوي + إكسل + توزيع فردي وجماعي وتلقائي)
  // =========================================================================
  window.renderStudentsTab = function () {
    const query = (document.getElementById('std-search-input').value || '').trim().toLowerCase();
    const filterCircle = document.getElementById('std-circle-filter').value || 'all';
    const list = getAccessibleStudents(filterCircle).filter((s) => {
      if (!query) return true;
      return (s.name || '').toLowerCase().includes(query) ||
        (s.nationalId || '').toLowerCase().includes(query) ||
        (s.guardianPhone || '').toLowerCase().includes(query);
    });

    const tbody = document.getElementById('students-tbody');
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state"><i class="fas fa-user-graduate"></i>لا يوجد طلاب مطابقون للبحث. أضف طالباً يدوياً أو استورد كشف الطلاب من إكسل.</td></tr>';
      return;
    }

    const circleOptions = '<option value="">-- غير مسند --</option>' +
      appData.circles.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');

    tbody.innerHTML = list.map((s, idx) => {
      const pts = getStudentPoints(s.id);
      const att = getStudentAttendanceStats(s.id);
      return `
        <tr>
          <td><input type="checkbox" class="std-row-cb" value="${escapeHtml(s.id)}"></td>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(s.name)}</strong>${s.notes ? `<div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(s.notes)}</div>` : ''}</td>
          <td dir="ltr">${escapeHtml(s.nationalId || '---')}</td>
          <td dir="ltr">${escapeHtml(s.guardianPhone || '---')}</td>
          <td>
            <select class="form-control" style="padding:0.28rem 0.45rem;font-size:0.82rem;min-width:155px;" onchange="assignStudentCircle('${s.id}', this.value)">
              ${circleOptions.replace(`value="${escapeHtml(s.circleId || '')}"`, `value="${escapeHtml(s.circleId || '')}" selected`)}
            </select>
          </td>
          <td><span class="badge badge-gold">${pts}</span></td>
          <td><span class="badge ${att.absent > 0 ? 'badge-danger' : 'badge-success'}">${att.absent}</span></td>
          <td style="text-align:center;white-space:nowrap;">
            <button type="button" class="btn btn-sm btn-outline" onclick="openStudentProfile('${s.id}')" title="ملف الطالب"><i class="fas fa-eye"></i></button>
            <button type="button" class="btn btn-sm btn-outline" onclick="openStudentModal('${s.id}')" title="تعديل"><i class="fas fa-edit"></i></button>
            <button type="button" class="btn btn-sm btn-danger" onclick="deleteStudent('${s.id}')" title="حذف"><i class="fas fa-trash"></i></button>
          </td>
        </tr>
      `;
    }).join('');
  };

  window.toggleSelectAllStudents = function (checked) {
    document.querySelectorAll('.std-row-cb').forEach((cb) => { cb.checked = checked; });
  };

  window.assignStudentCircle = function (studentId, circleId) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    st.circleId = circleId || '';
    st.updatedAt = new Date().toISOString();
    saveData();
    populateCircleDropdowns();
    renderCirclesAndTeachersTab();
    renderDashboard();
    showToast(`تم تحديث حلقة الطالب ${st.name}`, 'success');
  };

  window.bulkAssignSelectedStudents = function () {
    const targetCircleId = document.getElementById('std-bulk-assign-circle').value;
    if (!targetCircleId) return showToast('اختر الحلقة المستهدفة أولاً', 'warning');
    const selectedIds = Array.from(document.querySelectorAll('.std-row-cb:checked')).map((cb) => cb.value);
    if (selectedIds.length === 0) return showToast('حدد طالباً واحداً على الأقل أولاً', 'warning');

    const idSet = new Set(selectedIds);
    appData.students.forEach((s) => {
      if (idSet.has(s.id)) {
        s.circleId = targetCircleId;
        s.updatedAt = new Date().toISOString();
      }
    });
    saveData();
    populateCircleDropdowns();
    renderStudentsTab();
    renderCirclesAndTeachersTab();
    renderDashboard();
    showToast(`تم إسناد ${selectedIds.length} طالباً إلى الحلقة بنجاح`, 'success');
  };

  window.autoDistributeUnassigned = function () {
    if (appData.circles.length === 0) return showToast('أضف الحلقات أولاً قبل التوزيع التلقائي', 'warning');
    const unassigned = appData.students.filter((s) => !s.circleId);
    if (unassigned.length === 0) return showToast('جميع الطلاب مسندون بالفعل لحلقات!', 'info');

    // توزيع متوازن يراعي أقل الحلقات عدداً
    unassigned.forEach((st) => {
      let bestCircle = appData.circles[0];
      let minCount = Infinity;
      appData.circles.forEach((c) => {
        const cnt = appData.students.filter((s) => s.circleId === c.id).length;
        if (cnt < minCount) { minCount = cnt; bestCircle = c; }
      });
      st.circleId = bestCircle.id;
      st.updatedAt = new Date().toISOString();
    });

    saveData();
    populateCircleDropdowns();
    renderStudentsTab();
    renderCirclesAndTeachersTab();
    renderDashboard();
    showToast(`تم توزيع ${unassigned.length} طالباً بالتساوي على ${appData.circles.length} حلقة`, 'success');
  };

  window.openStudentModal = function (id) {
    populateCircleDropdowns();
    const s = id ? appData.students.find((x) => x.id === id) : null;
    document.getElementById('modal-student-title').innerHTML = s ? '<i class="fas fa-edit"></i> تعديل بيانات الطالب' : '<i class="fas fa-user-plus"></i> إضافة طالب جديد';
    document.getElementById('std-id').value = s ? s.id : '';
    document.getElementById('std-name').value = s ? s.name : '';
    document.getElementById('std-nid').value = s ? (s.nationalId || '') : '';
    document.getElementById('std-phone').value = s ? (s.guardianPhone || '') : '';
    document.getElementById('std-circle').value = s ? (s.circleId || '') : '';
    document.getElementById('std-notes').value = s ? (s.notes || '') : '';
    openModal('modal-student');
  };

  window.saveStudent = function () {
    const id = document.getElementById('std-id').value;
    const name = (document.getElementById('std-name').value || '').trim();
    if (!name) return showToast('يرجى إدخال اسم الطالب', 'warning');

    const obj = {
      id: id || generateId('std'),
      name,
      nationalId: (document.getElementById('std-nid').value || '').trim(),
      guardianPhone: (document.getElementById('std-phone').value || '').trim(),
      circleId: document.getElementById('std-circle').value || '',
      notes: (document.getElementById('std-notes').value || '').trim(),
      active: true,
      updatedAt: new Date().toISOString()
    };

    if (id) {
      const idx = appData.students.findIndex((s) => s.id === id);
      if (idx >= 0) appData.students[idx] = Object.assign({}, appData.students[idx], obj);
    } else {
      obj.joinDate = todayStr();
      appData.students.push(obj);
    }

    saveData();
    closeModal('modal-student');
    populateCircleDropdowns();
    renderStudentsTab();
    renderCirclesAndTeachersTab();
    renderDashboard();
    showToast('تم حفظ بيانات الطالب بنجاح', 'success');
  };

  window.deleteStudent = function (id) {
    if (!confirm('حذف هذا الطالب وسجلاته؟')) return;
    appData.students = appData.students.filter((s) => s.id !== id);
    appData.dailyLogs = appData.dailyLogs.filter((l) => l.studentId !== id);
    appData.pointLogs = appData.pointLogs.filter((p) => p.studentId !== id);
    saveData();
    populateCircleDropdowns();
    renderStudentsTab();
    renderDashboard();
    showToast('تم حذف الطالب', 'info');
  };

  window.downloadStudentsTemplate = function () {
    if (typeof XLSX === 'undefined') return showToast('مكتبة إكسل غير متوفرة', 'error');
    const rows = [
      ['اسم الطالب', 'الهوية الوطنية', 'رقم جوال ولي الأمر', 'الحلقة المسندة'],
      ['أحمد بن سعد العتيبي', '1122334455', '0551112233', 'حلقة أبي بكر الصديق'],
      ['عمر بن خالد القحطاني', '1133445566', '0552223344', 'حلقة عمر بن الخطاب']
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'الطلاب');
    XLSX.writeFile(wb, 'قالب_طلاب_كتاتيب.xlsx');
    showToast('تم تحميل قالب إكسل للطلاب', 'success');
  };

  window.importStudentsExcel = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (rows.length < 2) return showToast('الملف فارغ أو لا يحتوي على صفوف بيانات', 'warning');

        const headers = rows[0].map((h) => String(h || '').trim());
        const findCol = (kws, fallback) => {
          const idx = headers.findIndex((h) => kws.some((k) => h.includes(k)));
          return idx >= 0 ? idx : fallback;
        };
        const cName = findCol(['اسم', 'طالب', 'name'], 0);
        const cNid = findCol(['هوية', 'سجل', 'إقامة', 'id'], 1);
        const cPhone = findCol(['جوال', 'هاتف', 'ولي', 'phone'], 2);
        const cCircle = findCol(['حلق', 'صف', 'circle'], 3);

        let added = 0;
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          const name = String(r[cName] || '').trim();
          if (!name) continue;
          const nationalId = String(r[cNid] || '').trim();
          const guardianPhone = String(r[cPhone] || '').trim();
          const circleName = String(r[cCircle] || '').trim();

          let circleId = '';
          if (circleName) {
            let cir = appData.circles.find((c) => c.name.trim() === circleName);
            if (!cir) {
              cir = { id: generateId('cir'), name: circleName, period: 'العصر', location: '', targetCapacity: 20, active: true, updatedAt: new Date().toISOString() };
              appData.circles.push(cir);
            }
            circleId = cir.id;
          }

          appData.students.push({
            id: generateId('std'),
            name,
            nationalId,
            guardianPhone,
            circleId,
            joinDate: todayStr(),
            notes: '',
            active: true,
            updatedAt: new Date().toISOString()
          });
          added++;
        }

        saveData();
        populateCircleDropdowns();
        renderStudentsTab();
        renderCirclesAndTeachersTab();
        renderDashboard();
        showToast(`تم استيراد ${added} طالباً بنجاح`, 'success');
      } catch (err) {
        showToast('تعذر قراءة ملف إكسل: ' + err.message, 'error');
      }
      ev.target.value = '';
    };
    reader.readAsArrayBuffer(file);
  };

  // =========================================================================
  // 10. ملف الطالب التفصيلي
  // =========================================================================
  window.openStudentProfile = function (studentId) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    const cir = getCircleById(st.circleId);
    const pts = getStudentPoints(st.id);
    const att = getStudentAttendanceStats(st.id);
    const logs = appData.dailyLogs.filter((l) => l.studentId === st.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
    const pLogs = appData.pointLogs.filter((p) => p.studentId === st.id).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 15);

    document.getElementById('profile-modal-title').innerHTML = `<i class="fas fa-user-graduate"></i> ملف الطالب: ${escapeHtml(st.name)}`;
    document.getElementById('profile-modal-body').innerHTML = `
      <div class="grid-4" style="margin-bottom:1rem;">
        <div class="stat-card" style="padding:0.75rem;"><div class="stat-info"><h4>الحلقة</h4><div style="font-weight:800;font-size:0.95rem;">${escapeHtml(cir ? cir.name : 'غير مسند')}</div></div></div>
        <div class="stat-card gold" style="padding:0.75rem;"><div class="stat-info"><h4>النقاط</h4><div class="val" style="font-size:1.35rem;color:#b45309;">${pts}</div></div></div>
        <div class="stat-card" style="padding:0.75rem;"><div class="stat-info"><h4>الحضور</h4><div class="val" style="font-size:1.35rem;color:#059669;">${att.present + att.late}</div></div></div>
        <div class="stat-card danger" style="padding:0.75rem;"><div class="stat-info"><h4>الغياب</h4><div class="val" style="font-size:1.35rem;color:#dc2626;">${att.absent}</div></div></div>
      </div>
      <h4 style="margin-bottom:0.5rem;color:var(--secondary);"><i class="fas fa-book-open"></i> أحدث سجلات الحضور والحفظ</h4>
      <div class="table-responsive" style="margin-bottom:1rem;">
        <table>
          <thead><tr><th>التاريخ</th><th>الحالة</th><th>الحفظ</th><th>التقدير</th><th>المراجعة</th></tr></thead>
          <tbody>
            ${logs.length === 0 ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">لا توجد سجلات بعد</td></tr>' :
              logs.map((l) => `<tr><td>${l.date}</td><td>${translateStatus(l.status)}</td><td>${escapeHtml(l.hifzSurah || '---')}</td><td>${escapeHtml(l.hifzGrade || '---')}</td><td>${escapeHtml(l.reviewText || '---')}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <h4 style="margin-bottom:0.5rem;color:var(--secondary);"><i class="fas fa-star" style="color:var(--gold);"></i> أحدث النقاط التحفيزية</h4>
      <div class="table-responsive">
        <table>
          <thead><tr><th>التاريخ</th><th>السبب / المعيار</th><th>النقاط</th><th>بواسطة</th></tr></thead>
          <tbody>
            ${pLogs.length === 0 ? '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">لا توجد نقاط مسجلة بعد</td></tr>' :
              pLogs.map((p) => `<tr><td>${p.date || ''}</td><td>${escapeHtml(p.criteriaName || '')}</td><td><strong>${p.points > 0 ? '+' + p.points : p.points}</strong></td><td>${escapeHtml(p.recordedBy || '')}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById('profile-wa-btn').onclick = () => sendPraiseWhatsApp(st.id);
    openModal('modal-student-profile');
  };

  function translateStatus(st) {
    if (st === 'present') return '<span class="badge badge-success">حاضر</span>';
    if (st === 'absent') return '<span class="badge badge-danger">غائب</span>';
    if (st === 'late') return '<span class="badge badge-warning">متأخر</span>';
    if (st === 'excused') return '<span class="badge badge-info">مستأذن</span>';
    return '---';
  }

  // =========================================================================
  // 11. الإعدادات + المشرفين الفرعيين + السحابة + النسخ الاحتياطي
  // =========================================================================
  window.renderSettingsTab = async function () {
    document.getElementById('set-center-name').value = appData.center.name || '';
    document.getElementById('set-org-name').value = appData.center.organization || '';
    document.getElementById('set-general-supervisor').value = appData.center.generalSupervisor || '';
    document.getElementById('set-gender').value = appData.center.gender || 'boys';
    document.getElementById('set-center-code-display').textContent = appData.center.centerCode;
    document.getElementById('set-mobile-url').value = appData.center.mobileUrl || 'https://abusarahth-cmd.github.io/halaqat/';
    document.getElementById('set-cloud-url').value = appData.center.cloudUrl || '';
    document.getElementById('set-cloud-key').value = appData.center.cloudAnonKey || '';
    document.getElementById('settings-last-sync-text').textContent = appData.center.lastSyncAt
      ? `آخر مزامنة ناجحة: ${new Date(appData.center.lastSyncAt).toLocaleString('ar-SA')}`
      : 'آخر مزامنة: لم تتم بعد';

    // توليد QR لرابط الجوال
    const portalUrl = buildMobilePortalUrl();
    const qrEl = document.getElementById('mobile-portal-qr');
    if (qrEl && window.electronAPI && window.electronAPI.generateQR) {
      try {
        const res = await window.electronAPI.generateQR(portalUrl);
        if (res && res.success) qrEl.src = res.dataUrl;
      } catch (e) {}
    }

    // جدول المشرفين الفرعيين
    const sTbody = document.getElementById('supervisors-tbody');
    if (appData.supervisors.length === 0) {
      sTbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1rem;">لم تتم إضافة مشرفين فرعيين بعد. يمكنك إضافة مشرف وتحديد الحلقات التي يتابعها.</td></tr>';
    } else {
      sTbody.innerHTML = appData.supervisors.map((s) => {
        const assignedNames = (!s.circleIds || s.circleIds.length === 0)
          ? '<span class="badge badge-gold">جميع الحلقات</span>'
          : s.circleIds.map((id) => { const c = getCircleById(id); return c ? `<span class="badge badge-info" style="margin:2px;">${escapeHtml(c.name)}</span>` : ''; }).join('');
        return `
          <tr>
            <td><strong>${escapeHtml(s.name)}</strong></td>
            <td dir="ltr">${escapeHtml(s.phone || '---')}</td>
            <td><code style="background:#fef3c7;color:#92400e;padding:3px 8px;border-radius:6px;font-weight:900;">${escapeHtml(s.pin)}</code></td>
            <td>${assignedNames}</td>
            <td style="white-space:nowrap;">
              <button type="button" class="btn btn-sm btn-outline" onclick="openSupervisorModal('${s.id}')"><i class="fas fa-edit"></i></button>
              <button type="button" class="btn btn-sm btn-danger" onclick="deleteSupervisor('${s.id}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>
        `;
      }).join('');
    }
  };

  window.saveCenterSettings = function () {
    appData.center.name = (document.getElementById('set-center-name').value || '').trim() || 'مجمع حلقات تحفيظ القرآن الكريم';
    appData.center.organization = (document.getElementById('set-org-name').value || '').trim();
    appData.center.generalSupervisor = (document.getElementById('set-general-supervisor').value || '').trim() || 'المشرف العام';
    appData.center.gender = document.getElementById('set-gender').value || 'boys';
    saveData();
    applyThemeAndHeader();
    showToast('تم حفظ بيانات المجمع والهوية بنجاح', 'success');
  };

  window.handleCenterLogoUpload = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      // ضغط الشعار ليبقى خفيفاً للمزامنة السحابية
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement('canvas');
        const maxDim = 220;
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        appData.center.logo = canvas.toDataURL('image/png', 0.85);
        saveData();
        applyThemeAndHeader();
        showToast('تم رفع وتحديث شعار المجمع بنجاح', 'success');
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.openSupervisorModal = function (id) {
    const s = id ? appData.supervisors.find((x) => x.id === id) : null;
    document.getElementById('modal-supervisor-title').innerHTML = s ? '<i class="fas fa-edit"></i> تعديل بيانات المشرف' : '<i class="fas fa-user-shield"></i> إضافة مشرف على الحلقات';
    document.getElementById('sup-id').value = s ? s.id : '';
    document.getElementById('sup-name').value = s ? s.name : '';
    document.getElementById('sup-phone').value = s ? (s.phone || '') : '';
    document.getElementById('sup-pin').value = s ? s.pin : generateUniquePin();

    const selected = new Set((s && Array.isArray(s.circleIds)) ? s.circleIds : []);
    const box = document.getElementById('sup-circles-checkboxes');
    if (appData.circles.length === 0) {
      box.innerHTML = '<div style="color:var(--text-muted);font-size:0.84rem;">لا توجد حلقات مضافة بعد — سيشرف على جميع الحلقات عند إضافتها.</div>';
    } else {
      box.innerHTML = appData.circles.map((c) => `
        <label style="display:flex;align-items:center;gap:6px;font-size:0.86rem;font-weight:700;cursor:pointer;">
          <input type="checkbox" class="sup-cir-cb" value="${escapeHtml(c.id)}" ${(!s || selected.size === 0 || selected.has(c.id)) ? 'checked' : ''}>
          <span>${escapeHtml(c.name)}</span>
        </label>
      `).join('');
    }
    openModal('modal-supervisor');
  };

  window.saveSupervisor = function () {
    const id = document.getElementById('sup-id').value;
    const name = (document.getElementById('sup-name').value || '').trim();
    const phone = (document.getElementById('sup-phone').value || '').trim();
    const pin = (document.getElementById('sup-pin').value || '').trim();
    if (!name || !pin) return showToast('أدخل اسم المشرف والرقم السري', 'warning');

    const dup = pin === String(appData.center.pin) ||
      appData.teachers.some((t) => String(t.pin) === pin) ||
      appData.supervisors.some((s) => s.id !== id && String(s.pin) === pin);
    if (dup) return showToast('هذا الرقم السري مستخدم مسبقاً، اختر رقماً آخر', 'error');

    const checked = Array.from(document.querySelectorAll('.sup-cir-cb:checked')).map((cb) => cb.value);
    const circleIds = (checked.length === appData.circles.length) ? [] : checked;

    const obj = {
      id: id || generateId('sup'),
      name,
      phone,
      pin,
      circleIds,
      active: true,
      updatedAt: new Date().toISOString()
    };

    if (id) {
      const idx = appData.supervisors.findIndex((s) => s.id === id);
      if (idx >= 0) appData.supervisors[idx] = Object.assign({}, appData.supervisors[idx], obj);
    } else {
      appData.supervisors.push(obj);
    }

    saveData();
    closeModal('modal-supervisor');
    renderSettingsTab();
    showToast('تم حفظ المشرف وصلاحيات حلقاته بنجاح', 'success');
  };

  window.deleteSupervisor = function (id) {
    if (!confirm('حذف هذا المشرف؟')) return;
    appData.supervisors = appData.supervisors.filter((s) => s.id !== id);
    saveData();
    renderSettingsTab();
    showToast('تم حذف المشرف', 'info');
  };

  window.changeAdminPin = function () {
    const cur = (document.getElementById('change-current-pin').value || '').trim();
    const nxt = (document.getElementById('change-new-pin').value || '').trim();
    if (cur !== String(appData.center.pin || '2129')) {
      return showToast('الرقم السري الحالي غير صحيح', 'error');
    }
    if (nxt.length < 4) {
      return showToast('يجب أن يكون الرقم السري الجديد 4 أرقام على الأقل', 'warning');
    }
    appData.center.pin = nxt;
    saveData();
    document.getElementById('change-current-pin').value = '';
    document.getElementById('change-new-pin').value = '';
    showToast('تم تحديث الرقم السري للمشرف العام بنجاح', 'success');
  };

  window.exportFullBackup = function () {
    const blob = new Blob([JSON.stringify(appData, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `نسخة_احتياطية_كتاتيب_${todayStr()}.json`;
    a.click();
    showToast('تم تصدير النسخة الاحتياطية بنجاح', 'success');
  };

  window.importFullBackup = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || !parsed.center) throw new Error('ملف غير صالح لبرنامج كتاتيب');
        if (!confirm('سيتم استبدال البيانات الحالية ببيانات النسخة الاحتياطية. هل أنت متأكد؟')) return;
        appData = mergeDefaults(parsed);
        saveData(true);
        refreshAllUI();
        showToast('تم استعادة النسخة الاحتياطية بنجاح', 'success');
      } catch (err) {
        showToast('فشل استعادة النسخة الاحتياطية: ' + err.message, 'error');
      }
      ev.target.value = '';
    };
    reader.readAsText(file, 'utf8');
  };

  // =========================================================================
  // 12. المزامنة السحابية (Supabase Multi-Tenant)
  // =========================================================================
  window.saveCloudSettings = function () {
    appData.center.mobileUrl = (document.getElementById('set-mobile-url').value || '').trim() || 'https://abusarahth-cmd.github.io/halaqat/';
    appData.center.cloudUrl = (document.getElementById('set-cloud-url').value || '').trim();
    appData.center.cloudAnonKey = (document.getElementById('set-cloud-key').value || '').trim();
    saveData(true);
    renderSettingsTab();
    updateCloudStatusIndicators();
    showToast('تم حفظ إعدادات السحابة وتحديث باركود الجوال', 'success');
    if (appData.center.cloudUrl && appData.center.cloudAnonKey) {
      triggerCloudSync(true);
    }
  };

  window.copyMobilePortalLink = function () {
    copyTextQuick(buildMobilePortalUrl(), 'تم نسخ رابط الجوال المربوط برمز المجمع');
  };

  function updateCloudStatusIndicators(customText, badgeClass) {
    const cfg = window.KatateebCloud ? window.KatateebCloud.getConfig(appData.center) : { configured: false };
    const topBtn = document.getElementById('btn-top-cloud-sync');
    const topTxt = document.getElementById('top-cloud-status-text');
    const setBadge = document.getElementById('settings-cloud-badge');

    if (customText) {
      if (topTxt) topTxt.textContent = customText;
      if (topBtn && badgeClass) topBtn.className = `badge ${badgeClass}`;
      return;
    }

    if (!cfg.configured) {
      if (topTxt) topTxt.textContent = 'محلي (أدخل السحابة)';
      if (topBtn) topBtn.className = 'badge badge-warning';
      if (setBadge) { setBadge.textContent = 'بانتظار ربط Supabase'; setBadge.className = 'badge badge-warning'; }
    } else if (!navigator.onLine) {
      if (topTxt) topTxt.textContent = 'أوفلاين (حفظ محلي)';
      if (topBtn) topBtn.className = 'badge badge-danger';
      if (setBadge) { setBadge.textContent = 'أوفلاين — سيرفع عند الاتصال'; setBadge.className = 'badge badge-danger'; }
    } else {
      if (topTxt) topTxt.textContent = appData.center.lastSyncAt ? 'متزامن سحابياً ✓' : 'جاهز للمزامنة';
      if (topBtn) topBtn.className = 'badge badge-success';
      if (setBadge) { setBadge.textContent = 'مربوط سحابياً ✓'; setBadge.className = 'badge badge-success'; }
    }
  }

  window.triggerCloudSync = async function (showUserToast) {
    if (syncInProgress) return;
    if (!window.KatateebCloud) return;
    const cfg = window.KatateebCloud.getConfig(appData.center);
    if (!cfg.configured) {
      if (showUserToast) {
        showToast('لربط السحابة، أدخل رابط ومفتاح Supabase في تبويب الإعدادات.', 'info');
      }
      updateCloudStatusIndicators();
      return;
    }

    syncInProgress = true;
    updateCloudStatusIndicators('جاري المزامنة...', 'badge-info');
    try {
      const res = await window.KatateebCloud.syncSupervisor(appData);
      if (res.success) {
        saveData(true);
        refreshAllUI();
        if (showUserToast) {
          showToast(`تمت المزامنة السحابية بنجاح! (سجلات واردة: ${res.pulledDaily} حضور، ${res.pulledPoints} نقاط)`, 'success');
        }
      } else {
        if (showUserToast) showToast(res.message, 'warning');
      }
    } catch (err) {
      if (showUserToast) showToast('خطأ في المزامنة السحابية: ' + err.message, 'error');
    } finally {
      syncInProgress = false;
      updateCloudStatusIndicators();
    }
  };

  // مزامنة تلقائية عند عودة الإنترنت وكل 60 ثانية
  window.addEventListener('online', () => {
    updateCloudStatusIndicators();
    triggerCloudSync(false);
  });
  window.addEventListener('offline', () => updateCloudStatusIndicators());

  // =========================================================================
  // 13. ربط وإرسال رسائل الواتساب الحقيقية (عبر Electron IPC)
  // =========================================================================
  function initWhatsAppListeners() {
    if (!window.whatsappAPI) return;
    window.whatsappAPI.onQR((data) => {
      const qrImg = document.getElementById('wa-qr-img');
      const spin = document.getElementById('wa-qr-spinner');
      const txt = document.getElementById('wa-qr-text');
      if (data && data.qrImage && qrImg) {
        qrImg.src = data.qrImage;
        qrImg.style.display = 'block';
        if (spin) spin.style.display = 'none';
        if (txt) txt.textContent = 'امسح الباركود الآن من تطبيق واتساب في جوال المشرف';
      }
    });
    window.whatsappAPI.onStatus((data) => updateWhatsAppBadgeUI(Boolean(data && data.connected)));
    window.whatsappAPI.getStatus().then((st) => {
      if (!st) return;
      updateWhatsAppBadgeUI(Boolean(st.connected));
      if (!st.connected && st.qrImage) {
        const qrImg = document.getElementById('wa-qr-img');
        const spin = document.getElementById('wa-qr-spinner');
        if (qrImg) { qrImg.src = st.qrImage; qrImg.style.display = 'block'; }
        if (spin) spin.style.display = 'none';
      }
    }).catch(() => {});
  }

  function updateWhatsAppBadgeUI(connected) {
    const badge = document.getElementById('whatsapp-status-badge');
    const ind = document.getElementById('wa-connection-indicator');
    const qrBox = document.getElementById('wa-qr-container');
    const connBox = document.getElementById('wa-connected-container');

    if (badge) {
      badge.className = `badge ${connected ? 'badge-success' : 'badge-danger'}`;
      badge.innerHTML = connected
        ? '<i class="fab fa-whatsapp"></i> واتساب متصل'
        : '<i class="fab fa-whatsapp"></i> واتساب غير متصل';
    }
    if (ind) {
      ind.className = `badge ${connected ? 'badge-success' : 'badge-danger'}`;
      ind.textContent = connected ? 'متصل' : 'غير متصل';
    }
    if (qrBox) qrBox.style.display = connected ? 'none' : 'flex';
    if (connBox) connBox.style.display = connected ? 'flex' : 'none';
  }

  window.triggerRefreshWhatsAppQR = () => window.whatsappAPI && window.whatsappAPI.refreshQR();
  window.triggerShowWhatsAppWindow = () => window.whatsappAPI && window.whatsappAPI.showWindow();
  window.triggerLogoutWhatsApp = () => {
    if (confirm('إلغاء ربط جلسة واتساب المشرف الحالية؟')) {
      window.whatsappAPI && window.whatsappAPI.logout();
    }
  };

  async function sendWhatsAppSafe(phone, message) {
    if (!phone) {
      showToast('لا يوجد رقم جوال مسجل!', 'warning');
      return { success: false };
    }
    if (window.electronAPI && window.electronAPI.sendWhatsAppMessage) {
      const res = await window.electronAPI.sendWhatsAppMessage({ phone, message });
      if (res && res.success) {
        showToast('تم إرسال رسالة الواتساب بنجاح ✓', 'success');
        return res;
      }
      if (res && res.error === 'NOT_CONNECTED') {
        showToast('واتساب غير مربوط! اربطه عبر الباركود من تبويب الإعدادات أولاً.', 'warning');
        return res;
      }
      showToast('تعذر الإرسال عبر واتساب: ' + (res && res.error ? res.error : ''), 'error');
      return res;
    }
    // احتياطي عبر رابط wa.me في المتصفح
    let p = String(phone).replace(/[^\d]/g, '');
    if (p.startsWith('05')) p = '966' + p.slice(1);
    const url = `https://wa.me/${p}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
    return { success: true };
  }

  window.sendTeacherLoginWhatsApp = async function (teacherId) {
    const t = appData.teachers.find((x) => x.id === teacherId);
    if (!t) return;
    const cIds = Array.isArray(t.circleIds) ? t.circleIds : [];
    const cName = (cIds[0] && getCircleById(cIds[0])) ? getCircleById(cIds[0]).name : 'حلقتك';
    const url = buildMobilePortalUrl();
    const msg = `السلام عليكم ورحمة الله وبركاته
الأستاذ الكريم: ${t.name}
تم تجهيز حسابك في نظام *كتاتيب* لمتابعة *${cName}* في *${appData.center.name}*.

📱 *رابط الدخول من الجوال:*
${url}

🔑 *رمز المجمع:* ${appData.center.centerCode}
🔐 *رقمك السري:* ${t.pin}

يمكنك حفظ الرابط على الشاشة الرئيسية لجوالك لمتابعة الحضور والحفظ والنقاط لطلاب حلقتك يومياً. جزاكم الله خيراً.`;
    await sendWhatsAppSafe(t.phone, msg);
  };

  window.sendAllTeachersLoginWhatsApp = async function () {
    const list = appData.teachers.filter((t) => t.phone);
    if (list.length === 0) return showToast('لا يوجد معلمون بأرقام جوالات مسجلة', 'warning');
    if (!confirm(`سيتم إرسال روابط وأرقام الدخول عبر واتساب إلى ${list.length} معلماً بالتتابع. هل تود المتابعة؟`)) return;
    for (let i = 0; i < list.length; i++) {
      await sendTeacherLoginWhatsApp(list[i].id);
      await new Promise((r) => setTimeout(r, 2200));
    }
    showToast('اكتمل إرسال روابط الدخول للمعلمين', 'success');
  };

  window.sendPraiseWhatsApp = async function (studentId) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    const cir = getCircleById(st.circleId);
    const pts = getStudentPoints(st.id);
    const att = getStudentAttendanceStats(st.id);
    const msg = `السلام عليكم ورحمة الله وبركاته
ولي أمر الطالب المتميز: *${st.name}*
الحلقة: *${cir ? cir.name : '---'}*

نشكر لكم متابعتكم وحرصكم، ونبشركم بأن ابنكم بلغ رصيده في النقاط التحفيزية *${pts} نقطة*، وحضوره *${att.present + att.late} يوماً* (الغياب: ${att.absent}).
بارك الله فيه ونفع به القرآن الكريم.
إدارة *${appData.center.name}*`;
    await sendWhatsAppSafe(st.guardianPhone, msg);
  };

  window.sendAbsenceAlertWhatsApp = async function (studentId, absentCount) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    const cir = getCircleById(st.circleId);
    const msg = `السلام عليكم ورحمة الله وبركاته
ولي أمر الطالب: *${st.name}* (حلقة: ${cir ? cir.name : '---'})

نود إشعاركم بأن عدد أيام غياب ابنكم عن حلقة تحفيظ القرآن بلغ *${absentCount} أيام*.
نأمل منكم متابعته وحثه على الانتظام والحضور لما فيه خيره ونفعه.
إدارة *${appData.center.name}*`;
    await sendWhatsAppSafe(st.guardianPhone, msg);
  };

  window.sendDailyReportWhatsApp = async function (studentId, date) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    const log = appData.dailyLogs.find((l) => l.id === `${studentId}_${date}`) || {};
    const statusAr = log.status === 'present' ? 'حاضر' : log.status === 'absent' ? 'غائب' : log.status === 'late' ? 'متأخر' : log.status === 'excused' ? 'مستأذن' : 'غير مسجل';
    const msg = `تقرير متابعة يوم (${date}) — *${appData.center.name}*
الطالب: *${st.name}*
الحالة الحضورية: *${statusAr}*
الحفظ الجديد: ${log.hifzSurah || '---'} (${log.hifzGrade || '---'})
المراجعة: ${log.reviewText || '---'}
إجمالي النقاط التحفيزية: *${getStudentPoints(st.id)} نقطة*
${log.notes ? 'ملاحظة المعلم: ' + log.notes : ''}`;
    await sendWhatsAppSafe(st.guardianPhone, msg);
  };

  window.openBulkWhatsAppModal = function () {
    populateCircleDropdowns();
    document.getElementById('bulk-wa-progress').style.display = 'none';
    openModal('modal-bulk-wa');
  };

  window.startBulkWhatsAppSend = async function () {
    const circleId = document.getElementById('bulk-wa-circle').value;
    const template = document.getElementById('bulk-wa-text').value || '';
    const students = getAccessibleStudents(circleId).filter((s) => s.guardianPhone);
    if (students.length === 0) return showToast('لا يوجد طلاب بأرقام جوالات أولياء أمور في الفئة المختارة', 'warning');

    const prog = document.getElementById('bulk-wa-progress');
    prog.style.display = 'block';
    let sent = 0, failed = 0;

    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      const cir = getCircleById(s.circleId);
      const pts = getStudentPoints(s.id);
      const att = getStudentAttendanceStats(s.id);
      const text = template
        .replace(/\{الطالب\}/g, s.name)
        .replace(/\{الحلقة\}/g, cir ? cir.name : '---')
        .replace(/\{النقاط\}/g, String(pts))
        .replace(/\{الغياب\}/g, String(att.absent))
        .replace(/\{المجمع\}/g, appData.center.name || 'كتاتيب');

      prog.textContent = `جاري الإرسال (${i + 1} / ${students.length}) — ${s.name}...`;
      const res = await sendWhatsAppSafe(s.guardianPhone, text);
      if (res && res.success) sent++;
      else {
        failed++;
        if (res && res.error === 'NOT_CONNECTED') break;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    prog.textContent = `انتهى الإرسال! تم الإرسال بنجاح: ${sent} | تعذر: ${failed}`;
  };

  window.openDeveloperWhatsApp = function (customMsg) {
    const url = `https://wa.me/966538783381?text=${encodeURIComponent(customMsg || 'السلام عليكم، أستفسر عن برنامج كتاتيب.')}`;
    if (window.electronAPI && window.electronAPI.openExternal) {
      window.electronAPI.openExternal(url);
    } else {
      window.open(url, '_blank');
    }
  };

  // =========================================================================
  // 14. التقارير والطباعة وتصدير PDF / Word / Excel وشهادات التفوق
  // =========================================================================
  window.renderReportsTab = function () {
    populateCircleDropdowns();
    const fromEl = document.getElementById('rep-from-date');
    const toEl = document.getElementById('rep-to-date');
    if (toEl && !toEl.value) toEl.value = todayStr();
    if (fromEl && !fromEl.value) {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      fromEl.value = d.toISOString().slice(0, 10);
    }
  };

  function buildPrintableHtml(title, bodyHtml) {
    const logo = appData.center.logo || '';
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>
      body{font-family:'Tajawal',Tahoma,Arial,sans-serif;direction:rtl;color:#1f2937;padding:24px;}
      .hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #047857;padding-bottom:12px;margin-bottom:18px;}
      .hdr h2{margin:0;color:#064e3b;font-size:20px;}
      .hdr p{margin:4px 0 0;color:#64748b;font-size:13px;}
      table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px;}
      th{background:#064e3b;color:#fff;padding:8px;border:1px solid #064e3b;text-align:right;}
      td{padding:7px 8px;border:1px solid #cbd5e1;}
      tr:nth-child(even){background:#f8fafc;}
      .cert{border:8px double #b45309;border-radius:16px;padding:34px;text-align:center;margin-bottom:28px;page-break-after:always;background:#fffdf7;}
      .cert h1{color:#064e3b;font-size:30px;margin:10px 0;}
      .cert h2{color:#b45309;font-size:24px;margin:14px 0;}
      .cert p{font-size:17px;line-height:1.9;color:#1f2937;}
    </style></head><body>
      <div class="hdr">
        <div>
          <h2>${escapeHtml(appData.center.name)}</h2>
          <p>${escapeHtml(appData.center.organization || '')} — ${escapeHtml(title)}</p>
        </div>
        ${logo ? `<img src="${logo}" style="width:64px;height:64px;object-fit:contain;border-radius:10px;">` : ''}
      </div>
      ${bodyHtml}
    </body></html>`;
  }

  window.exportReport = async function (type, format) {
    const circleId = document.getElementById('rep-circle-select').value || 'all';
    const fromDate = document.getElementById('rep-from-date').value || '';
    const toDate = document.getElementById('rep-to-date').value || '';
    const students = getAccessibleStudents(circleId);
    if (students.length === 0) return showToast('لا يوجد طلاب في النطاق المحدد', 'warning');

    const circleLabel = circleId === 'all' ? 'جميع الحلقات' : ((getCircleById(circleId) || {}).name || '');

    if (type === 'attendance') {
      const rowsData = students.map((s, i) => {
        const att = getStudentAttendanceStats(s.id, fromDate, toDate);
        const latest = getLatestHifzLog(s.id);
        const cir = getCircleById(s.circleId);
        return {
          idx: i + 1,
          name: s.name,
          circle: cir ? cir.name : '---',
          present: att.present + att.late,
          absent: att.absent,
          hifz: latest ? `${latest.hifzSurah || ''} (${latest.hifzGrade || ''})` : '---',
          points: getStudentPoints(s.id)
        };
      });

      if (format === 'excel') {
        const aoa = [['#', 'اسم الطالب', 'الحلقة', 'أيام الحضور', 'أيام الغياب', 'آخر حفظ مسجل', 'النقاط'],
          ...rowsData.map((r) => [r.idx, r.name, r.circle, r.present, r.absent, r.hifz, r.points])];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'الحضور والحفظ');
        XLSX.writeFile(wb, `كشف_الحضور_والحفظ_${todayStr()}.xlsx`);
        return showToast('تم تصدير ملف إكسل بنجاح', 'success');
      }

      const tableHtml = `<table><thead><tr><th>#</th><th>اسم الطالب</th><th>الحلقة</th><th>الحضور</th><th>الغياب</th><th>آخر حفظ</th><th>النقاط</th></tr></thead><tbody>` +
        rowsData.map((r) => `<tr><td>${r.idx}</td><td><strong>${escapeHtml(r.name)}</strong></td><td>${escapeHtml(r.circle)}</td><td>${r.present}</td><td>${r.absent}</td><td>${escapeHtml(r.hifz)}</td><td>${r.points}</td></tr>`).join('') +
        `</tbody></table>`;
      const html = buildPrintableHtml(`كشف الحضور والحفظ (${circleLabel}) — من ${fromDate} إلى ${toDate}`, tableHtml);
      await saveHtmlAsDoc(html, format, `كشف_الحضور_والحفظ_${todayStr()}`);
    } else if (type === 'points') {
      const ranked = students.map((s) => ({
        student: s,
        circle: (getCircleById(s.circleId) || {}).name || '---',
        points: getStudentPoints(s.id),
        att: getStudentAttendanceStats(s.id, fromDate, toDate)
      })).sort((a, b) => b.points - a.points);

      if (format === 'excel') {
        const aoa = [['المركز', 'اسم الطالب', 'الحلقة', 'مجموع النقاط', 'أيام الحضور', 'أيام الغياب'],
          ...ranked.map((r, i) => [i + 1, r.student.name, r.circle, r.points, r.att.present + r.att.late, r.att.absent])];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'ترتيب النقاط');
        XLSX.writeFile(wb, `ترتيب_النقاط_كتاتيب_${todayStr()}.xlsx`);
        return showToast('تم تصدير كشف النقاط إلى إكسل', 'success');
      }

      const tableHtml = `<table><thead><tr><th>المركز</th><th>اسم الطالب</th><th>الحلقة</th><th>مجموع النقاط</th><th>الحضور</th><th>الغياب</th></tr></thead><tbody>` +
        ranked.map((r, i) => `<tr><td><strong>${i + 1}</strong></td><td><strong>${escapeHtml(r.student.name)}</strong></td><td>${escapeHtml(r.circle)}</td><td><strong>${r.points}</strong></td><td>${r.att.present + r.att.late}</td><td>${r.att.absent}</td></tr>`).join('') +
        `</tbody></table>`;
      const html = buildPrintableHtml(`كشف ترتيب النقاط التحفيزية (${circleLabel})`, tableHtml);
      await saveHtmlAsDoc(html, format, `ترتيب_النقاط_${todayStr()}`);
    } else if (type === 'certificates') {
      const top3 = students.map((s) => ({
        student: s,
        circle: (getCircleById(s.circleId) || {}).name || '---',
        points: getStudentPoints(s.id)
      })).sort((a, b) => b.points - a.points).slice(0, 3);

      const certsHtml = top3.map((r, i) => `
        <div class="cert">
          <div style="color:#047857;font-weight:800;font-size:15px;">بسم الله الرحمن الرحيم</div>
          <h1>شهادة شكر وتفوق قرآني</h1>
          <p>تتقدم إدارة <strong>${escapeHtml(appData.center.name)}</strong> بخالص الشكر والتقدير للطالب المتميز:</p>
          <h2>${escapeHtml(r.student.name)}</h2>
          <p>من <strong>${escapeHtml(r.circle)}</strong>، وذلك لحصوله على <strong>المركز (${i + 1})</strong> في النقاط التحفيزية بمجموع <strong>${r.points} نقطة</strong> نظير انضباطه وحسن خلقه وجودة حفظه لكتاب الله.</p>
          <p style="margin-top:30px;display:flex;justify-content:space-around;">
            <span>التاريخ: ${todayStr()}</span>
            <span>المشرف العام: ${escapeHtml(appData.center.generalSupervisor || '---')}</span>
          </p>
        </div>
      `).join('');
      const html = buildPrintableHtml('شهادات التفوق', certsHtml);
      await saveHtmlAsDoc(html, 'pdf', `شهادات_التفوق_${todayStr()}`, true);
    }
  };

  async function saveHtmlAsDoc(htmlContent, format, baseName, landscape) {
    if (format === 'pdf' && window.electronAPI && window.electronAPI.savePDF) {
      const res = await window.electronAPI.savePDF({ defaultName: `${baseName}.pdf`, htmlContent, landscape: Boolean(landscape) });
      if (res && res.success) showToast('تم حفظ ملف PDF بنجاح ✓', 'success');
      return;
    }
    if (format === 'word' && window.electronAPI && window.electronAPI.saveWord) {
      const res = await window.electronAPI.saveWord({ defaultName: `${baseName}.doc`, htmlContent });
      if (res && res.success) showToast('تم حفظ ملف Word بنجاح ✓', 'success');
      return;
    }
    const w = window.open('', '_blank');
    if (w) { w.document.write(htmlContent); w.document.close(); w.print(); }
  }

  window.exportTopStudentsExcel = () => exportReport('points', 'excel');
  window.printLeaderboardReport = () => exportReport('points', 'pdf');

  // =========================================================================
  // 15. التحديث التلقائي أونلاين + الاشتراك والتفعيل
  // =========================================================================
  function initUpdaterListeners() {
    if (!window.updaterAPI) return;
    window.updaterAPI.onStatus((st) => renderUpdaterState(st));
    window.updaterAPI.getState().then((st) => renderUpdaterState(st)).catch(() => {});
  }

  function renderUpdaterState(st) {
    if (!st) return;
    const verText = st.currentVersion ? `${st.currentVersion.arabic} (${st.currentVersion.short})` : 'الإصدار 1 (v1)';
    const sideVer = document.getElementById('sidebar-app-version');
    const setVer = document.getElementById('settings-app-version-badge');
    const statusBox = document.getElementById('updater-settings-status');
    const progWrap = document.getElementById('updater-settings-progress-wrap');
    const progBar = document.getElementById('updater-settings-progress-bar');
    const progPct = document.getElementById('updater-settings-progress-percent');
    const progLbl = document.getElementById('updater-settings-progress-label');
    const btnDl = document.getElementById('btn-download-update');
    const btnInst = document.getElementById('btn-install-update');

    if (sideVer) sideVer.textContent = verText;
    if (setVer) setVer.textContent = verText;
    if (statusBox && st.message) statusBox.textContent = st.message;
    if (btnDl) btnDl.style.display = st.status === 'available' ? 'inline-flex' : 'none';
    if (btnInst) btnInst.style.display = st.status === 'downloaded' ? 'inline-flex' : 'none';
    if (progWrap) progWrap.style.display = st.status === 'downloading' ? 'block' : 'none';
    if (st.status === 'downloading') {
      if (progBar) progBar.style.width = `${st.percent || 0}%`;
      if (progPct) progPct.textContent = `${st.percent || 0}%`;
      if (progLbl) progLbl.textContent = st.message || 'جاري التحميل...';
    }
    if (st.status === 'available' && !st.silent) {
      showToast(st.message, 'info');
    } else if (st.status === 'downloaded') {
      showToast(st.message, 'success');
    }
  }

  window.checkForAppUpdates = async function (manual) {
    if (!window.updaterAPI) return showToast('التحديث التلقائي متاح في النسخة المثبّتة', 'info');
    const res = await window.updaterAPI.checkForUpdates({ silent: !manual });
    if (manual && res && res.state && res.state.message) {
      showToast(res.state.message, res.success ? 'info' : 'warning');
    }
  };
  window.downloadAppUpdate = () => window.updaterAPI && window.updaterAPI.downloadUpdate();
  window.installAppUpdate = () => window.updaterAPI && window.updaterAPI.installUpdate();

  window.updateSubscriptionUI = function () {
    if (!window.LicenseGuard) return;
    const st = window.LicenseGuard.evaluate();
    const devEl = document.getElementById('sub-device-id');
    const badge = document.getElementById('sub-status-badge');
    if (devEl) devEl.textContent = window.LicenseGuard.getDeviceId();
    if (badge) {
      if (st.isActivated) {
        badge.className = 'badge badge-success';
        badge.textContent = 'نسخة مفعلة مدى الحياة ✓';
      } else if (st.isLocked) {
        badge.className = 'badge badge-danger';
        badge.textContent = 'انتهت الفترة التجريبية';
      } else {
        badge.className = 'badge badge-warning';
        badge.textContent = `فترة تجريبية — متبقي ${st.daysRemaining} أيام`;
      }
    }
  };

  window.submitSubscriptionFromTab = function () {
    const code = (document.getElementById('sub-activation-input').value || '').trim();
    const fb = document.getElementById('sub-feedback');
    const res = window.LicenseGuard.activate(code);
    if (fb) {
      fb.style.display = 'block';
      fb.style.color = res.success ? '#047857' : '#dc2626';
      fb.textContent = res.message;
    }
    if (res.success) {
      document.getElementById('sub-activation-input').value = '';
      window.updateSubscriptionUI();
    }
  };

  // =========================================================================
  // 16. التشغيل التلقائي عند تحميل الصفحة
  // =========================================================================
  document.addEventListener('DOMContentLoaded', () => {
    loadData();
    initTermsAndLock();
    applyThemeAndHeader();
    populateCircleDropdowns();
    initWhatsAppListeners();
    initUpdaterListeners();
    window.updateSubscriptionUI();

    // مزامنة تلقائية دورية كل 60 ثانية عند توفر الإنترنت وإعداد السحابة
    if (syncAutoTimer) clearInterval(syncAutoTimer);
    syncAutoTimer = setInterval(() => {
      if (navigator.onLine && appData.center.autoSync) {
        triggerCloudSync(false);
      }
    }, 60000);
  });
})();
