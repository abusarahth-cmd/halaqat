const { app, BrowserWindow, ipcMain, dialog, shell, session, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const qrcode = require('qrcode');
const { autoUpdater } = require('electron-updater');

// منع تعطيل مؤقتات الخلفية في Chromium حتى لا يفصل اتصال WebSocket الخاص بواتساب ويب أبداً عند إخفاء النافذة
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

// توحيد User-Agent النظيف على مستوى التطبيق كله (بما في ذلك Service Workers و Web Workers لواتساب ويب حتى لا يُكشف Electron فيسجل خروج!)
const REAL_CHROME_VER = process.versions.chrome || '126.0.6478.234';
const CHROME_MAJOR = String(REAL_CHROME_VER).split('.')[0] || '126';
const CLEAN_CHROME_UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${REAL_CHROME_VER} Safari/537.36`;
app.userAgentFallback = CLEAN_CHROME_UA;

// منع تشغيل أكثر من نسخة من البرنامج في نفس الوقت لحماية قاعدة البيانات وجلسة الواتساب والتحديثات
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

// 1. ضبط مسار البيانات الآمن والدائم (يبقى محفوظاً بعد كل تحديث أونلاين دون فقدان البيانات أو الترخيص أو جلسة الواتساب)
const exeDir = app.isPackaged ? path.dirname(process.execPath) : __dirname;
const appDataRoot = app.getPath('appData');
const dataDir = app.isPackaged
  ? path.join(appDataRoot, 'Katateeb_Data')
  : path.join(__dirname, 'Katateeb_Data');

// ترحيل تلقائي لمرة واحدة إذا كان هناك مجلد بيانات قديم بجانب الملف التنفيذي
if (app.isPackaged && !fs.existsSync(dataDir)) {
  const legacyPortableDir = path.join(exeDir, 'Katateeb_Data');
  if (fs.existsSync(legacyPortableDir)) {
    try {
      fs.cpSync(legacyPortableDir, dataDir, { recursive: true });
    } catch (migrateErr) {
      console.error('Legacy Katateeb_Data migration warning:', migrateErr);
    }
  }
}

if (!fs.existsSync(dataDir)) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
  } catch (err) {
    console.error('Failed to create Katateeb_Data directory:', err);
  }
}
try {
  app.setPath('userData', dataDir);
} catch (err) {
  console.error('Failed to set userData to dataDir:', err);
}

const backupFilePath = path.join(dataDir, 'backup_data.json');
const archivesVaultFilePath = path.join(dataDir, 'archives_vault.json');
const updateNotesFilePath = path.join(dataDir, 'last_update_notes.json');

let mainWindow;
let isQuittingApp = false;
let isInstallingUpdate = false;

// ==========================================
// محرك التحديث التلقائي أونلاين (GitHub Releases - electron-updater)
// ==========================================
function formatDisplayVersion(ver) {
  const clean = String(ver || app.getVersion() || '1.0.0').replace(/^v/i, '').trim();
  const parts = clean.split('.');
  const major = parseInt(parts[0], 10);
  const minor = parseInt(parts[1] || '0', 10);
  const patch = parseInt(parts[2] || '0', 10);
  if (!isNaN(major) && minor === 0 && patch === 0) {
    return {
      raw: clean,
      major,
      short: `v${major}`,
      arabic: `الإصدار ${major}`
    };
  }
  return {
    raw: clean,
    major: isNaN(major) ? 1 : major,
    short: `v${clean}`,
    arabic: `الإصدار ${clean}`
  };
}

let isManualUpdateCheck = false;
let isCheckingForUpdate = false;
let isDownloadingUpdate = false;
let updateCheckInterval = null;
let lastUpdateCheckAt = 0;
let updateState = {
  status: 'idle',
  currentVersion: formatDisplayVersion(app.getVersion()),
  availableVersion: null,
  releaseNotes: '',
  percent: 0,
  transferred: 0,
  total: 0,
  bytesPerSecond: 0,
  message: '',
  silent: true,
  isPackaged: app.isPackaged
};

function emitUpdateState(partial) {
  updateState = Object.assign({}, updateState, partial, {
    currentVersion: formatDisplayVersion(app.getVersion()),
    isPackaged: app.isPackaged
  });
  notifyMainWindow('updater-status', updateState);
}

function translateUpdaterError(err) {
  const raw = String((err && (err.message || err)) || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('err_internet_disconnected') ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('eai_again') ||
    lower.includes('network')
  ) {
    return 'تعذر الاتصال بخادم التحديثات، يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.';
  }
  if (lower.includes('404') || lower.includes('no published versions') || lower.includes('cannot find latest.yml')) {
    return 'أنت على أحدث إصدار متوفر حالياً (لا توجد تحديثات جديدة منشورة بعد).';
  }
  if (lower.includes('sha512') || lower.includes('checksum')) {
    return 'تعذر التحقق من سلامة ملف التحديث، يرجى المحاولة مرة أخرى.';
  }
  return 'تعذر التحقق من التحديثات في الوقت الحالي، يرجى المحاولة لاحقاً.';
}

const updaterLogPath = path.join(dataDir, 'updater.log');
function logUpdater(line) {
  try {
    fs.appendFileSync(updaterLogPath, `[${new Date().toISOString()}] ${line}\n`, 'utf8');
  } catch (e) {}
}

let downloadWatchdogTimer = null;
let hasReceivedDownloadProgress = false;

function setupAutoUpdater() {
  // تحميل وتثبيت تلقائي مباشر فور توفر أي تحديث جديد بدون انتظار نقر المستخدم
  autoUpdater.autoDownload = true;
  autoUpdater.disableDifferentialDownload = true; // تحميل مباشر للمثبّت الكامل لضمان عدم فشل التحديث التفاضلي عند القفز بين الإصدارات
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.autoRunAppAfterInstall = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.logger = {
    info: (m) => logUpdater('INFO: ' + m),
    warn: (m) => logUpdater('WARN: ' + m),
    error: (m) => logUpdater('ERROR: ' + m),
    debug: (m) => logUpdater('DEBUG: ' + m)
  };
  try {
    autoUpdater.requestHeaders = { 'Cache-Control': 'no-cache, no-store, must-revalidate' };
  } catch (e) {}

  autoUpdater.on('checking-for-update', () => {
    isCheckingForUpdate = true;
    logUpdater('Checking for update...');
    emitUpdateState({
      status: 'checking',
      message: 'جاري التحقق من وجود تحديثات جديدة...',
      silent: !isManualUpdateCheck
    });
  });

  autoUpdater.on('update-available', (info) => {
    isCheckingForUpdate = false;
    isDownloadingUpdate = true;
    hasReceivedDownloadProgress = false;
    const verInfo = formatDisplayVersion(info && info.version);
    logUpdater(`Update available: ${verInfo.raw}`);
    let notes = '';
    if (info && info.releaseNotes) {
      if (typeof info.releaseNotes === 'string') {
        notes = info.releaseNotes.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      } else if (Array.isArray(info.releaseNotes)) {
        notes = info.releaseNotes.map((n) => (n && n.note ? String(n.note).replace(/<[^>]+>/g, ' ') : '')).filter(Boolean).join('\n');
      }
    }
    try {
      fs.writeFileSync(updateNotesFilePath, JSON.stringify({ version: verInfo.raw, notes }, null, 2), 'utf8');
    } catch (e) {}
    emitUpdateState({
      status: 'downloading',
      availableVersion: verInfo,
      releaseNotes: notes,
      percent: 1,
      message: `تم العثور على ${verInfo.arabic} (${verInfo.short}) — جاري التحميل والتحديث تلقائياً...`,
      silent: false
    });
    isManualUpdateCheck = false;

    // مراقب احتياطي: إذا لم يبدأ التقدم خلال 6 ثوانٍ يتم استدعاء downloadUpdate صراحةً
    if (downloadWatchdogTimer) clearTimeout(downloadWatchdogTimer);
    downloadWatchdogTimer = setTimeout(() => {
      if (isDownloadingUpdate && !hasReceivedDownloadProgress && updateState.status !== 'downloaded') {
        logUpdater('Watchdog triggering explicit downloadUpdate()');
        try { autoUpdater.downloadUpdate().catch((e) => logUpdater('Watchdog download error: ' + e.message)); } catch (e) {}
      }
    }, 6000);
  });

  autoUpdater.on('update-not-available', () => {
    isCheckingForUpdate = false;
    const cur = formatDisplayVersion(app.getVersion());
    logUpdater(`No update available. Current: ${cur.raw}`);
    emitUpdateState({
      status: 'not-available',
      availableVersion: null,
      percent: 0,
      message: `البرنامج محدث على أحدث إصدار (${cur.arabic} - ${cur.short}).`,
      silent: !isManualUpdateCheck
    });
    isManualUpdateCheck = false;
  });

  autoUpdater.on('download-progress', (progressObj) => {
    isDownloadingUpdate = true;
    hasReceivedDownloadProgress = true;
    if (downloadWatchdogTimer) { clearTimeout(downloadWatchdogTimer); downloadWatchdogTimer = null; }
    const pct = Math.min(100, Math.max(0, Math.round((progressObj && progressObj.percent) || 0)));
    emitUpdateState({
      status: 'downloading',
      percent: pct,
      transferred: (progressObj && progressObj.transferred) || 0,
      total: (progressObj && progressObj.total) || 0,
      bytesPerSecond: (progressObj && progressObj.bytesPerSecond) || 0,
      message: `جاري تحميل التحديث تلقائياً... ${pct}%`,
      silent: false
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    isDownloadingUpdate = false;
    isCheckingForUpdate = false;
    hasReceivedDownloadProgress = true;
    if (downloadWatchdogTimer) { clearTimeout(downloadWatchdogTimer); downloadWatchdogTimer = null; }
    const verInfo = formatDisplayVersion(info && info.version);
    logUpdater(`Update downloaded: ${verInfo.raw}. Waiting for user click to restart & install.`);
    // لا يعيد التشغيل تلقائياً — ينتظر ضغط المستخدم على زر «تحديث وإعادة التشغيل»
    emitUpdateState({
      status: 'downloaded',
      availableVersion: verInfo,
      percent: 100,
      message: `تم تحميل ${verInfo.arabic} (${verInfo.short}) بنجاح وهو جاهز — اضغط «تحديث وإعادة التشغيل» لتثبيته الآن.`,
      silent: false
    });
  });

  autoUpdater.on('error', (err) => {
    if (downloadWatchdogTimer) { clearTimeout(downloadWatchdogTimer); downloadWatchdogTimer = null; }
    logUpdater('Updater error: ' + String((err && (err.stack || err.message)) || err));
    const wasManual = isManualUpdateCheck;
    const wasDownloading = isDownloadingUpdate;
    isCheckingForUpdate = false;
    isDownloadingUpdate = false;
    isManualUpdateCheck = false;
    emitUpdateState({
      status: 'error',
      message: translateUpdaterError(err),
      silent: !wasManual && !wasDownloading
    });
  });
}

function performSilentAutoInstall() {
  if (!app.isPackaged || isInstallingUpdate) return;
  isInstallingUpdate = true;
  isQuittingApp = true;
  if (updateCheckInterval) { clearInterval(updateCheckInterval); updateCheckInterval = null; }
  if (waCheckInterval) { clearInterval(waCheckInterval); waCheckInterval = null; }
  (async () => {
    try {
      const waSession = session.fromPartition(WA_PARTITION);
      if (waWindow && !waWindow.isDestroyed()) {
        waWindow.removeAllListeners('close');
        waWindow.close();
      }
      await waSession.cookies.flushStore().catch(() => {});
      try { waSession.flushStorageData(); } catch (e) {}
      await new Promise((r) => setTimeout(r, 450));
    } catch (e) {}
    try { app.releaseSingleInstanceLock(); } catch (e) {}
    try {
      BrowserWindow.getAllWindows().forEach((w) => {
        try {
          if (!w.isDestroyed()) {
            w.removeAllListeners('close');
            w.removeAllListeners('closed');
            w.close();
          }
        } catch (e) {}
      });
    } catch (e) {}
    waWindow = null;
    mainWindow = null;
    try { autoUpdater.quitAndInstall(true, true); } catch (e) {}
    setTimeout(() => {
      try { app.exit(0); } catch (e) {}
    }, 1500);
  })();
}

async function triggerUpdateCheck(manual) {
  if (!app.isPackaged) {
    const cur = formatDisplayVersion(app.getVersion());
    const payload = {
      status: 'not-available',
      availableVersion: null,
      message: `وضع التطوير (${cur.arabic} - ${cur.short}) - التحديث التلقائي يعمل في النسخة المثبّتة.`,
      silent: !manual
    };
    emitUpdateState(payload);
    return { success: true, devMode: true, state: updateState };
  }

  if (isDownloadingUpdate) {
    return { success: true, downloading: true, state: updateState };
  }
  if (updateState.status === 'downloaded') {
    emitUpdateState({ silent: false });
    return { success: true, downloaded: true, state: updateState };
  }
  if (isCheckingForUpdate) {
    return { success: true, checking: true, state: updateState };
  }

  isManualUpdateCheck = Boolean(manual);
  lastUpdateCheckAt = Date.now();
  try {
    await autoUpdater.checkForUpdates();
    return { success: true, state: updateState };
  } catch (err) {
    const wasManual = isManualUpdateCheck;
    isCheckingForUpdate = false;
    isManualUpdateCheck = false;
    emitUpdateState({
      status: 'error',
      message: translateUpdaterError(err),
      silent: !wasManual
    });
    return { success: false, error: updateState.message, state: updateState };
  }
}

// ==========================================
// محرك ربط الواتساب الحقيقي (WhatsApp Web Session)
// ==========================================
const WA_PARTITION = 'persist:whatsapp_katateeb_session';
const waLogPath = path.join(dataDir, 'whatsapp.log');
function logWA(line) {
  try {
    fs.appendFileSync(waLogPath, `[${new Date().toISOString()}] ${line}\n`, 'utf8');
  } catch (e) {}
}

let waWindow = null;
let waStatus = {
  connected: false,
  qr: null,
  qrImage: null,
  clientName: 'كتاتيب - حلقات التحفيظ'
};
let lastRawQR = null;
let waCheckInterval = null;
let isSendingWhatsAppMessage = false;
let waDisconnectStrikes = 0;

function notifyMainWindow(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    try {
      mainWindow.webContents.send(channel, payload);
    } catch (e) {}
  }
}

function getSavedProgramName() {
  try {
    if (fs.existsSync(backupFilePath)) {
      const parsed = JSON.parse(fs.readFileSync(backupFilePath, 'utf8'));
      const nm = parsed && parsed.center && String(parsed.center.name || '').trim();
      if (nm) return nm.replace(/[\r\n"'\\]/g, '').slice(0, 60);
    }
  } catch (e) {}
  return 'كتاتيب';
}

function initWhatsAppManager() {
  if (waWindow && !waWindow.isDestroyed()) return;

  const programName = getSavedProgramName();
  // استخدام جلسة نظيفة تماماً ومستقلة بدون أي اعتراض على الترويسات أو الصلاحيات (مطابقة لآلية لجان المستقرة + UA نظيف للنسخة الحقيقية من Chromium)
  const waSession = session.fromPartition(WA_PARTITION);
  waSession.setUserAgent(CLEAN_CHROME_UA);

  logWA(`initWhatsAppManager partition=${WA_PARTITION} program=${programName} ua=${CLEAN_CHROME_UA}`);

  waWindow = new BrowserWindow({
    width: 960,
    height: 720,
    show: false,
    title: `واتساب - ${programName}`,
    autoHideMenuBar: true,
    webPreferences: {
      partition: WA_PARTITION,
      backgroundThrottling: false,
      contextIsolation: false,
      nodeIntegration: false
    }
  });

  if (waWindow.webContents) {
    if (typeof waWindow.webContents.setBackgroundThrottling === 'function') {
      waWindow.webContents.setBackgroundThrottling(false);
    }
    try { waWindow.webContents.setAudioMuted(true); } catch (e) {}
    // تسجيل اسم البرنامج في navigator.userAgent داخل الصفحة ليظهر اسم البرنامج في قائمة «الأجهزة المرتبطة» بواتساب الجوال (بنفس آلية لجان المستقرة)
    waWindow.webContents.on('dom-ready', () => {
      const liveProgName = getSavedProgramName();
      try { waWindow.setTitle(`واتساب - ${liveProgName}`); } catch (e) {}
      waWindow.webContents.executeJavaScript(`
        try {
          const prog = ${JSON.stringify(liveProgName)};
          const orig = navigator.userAgent;
          if (prog && !orig.includes(prog)) {
            Object.defineProperty(navigator, 'userAgent', {
              get: () => orig + ' ' + prog,
              configurable: true
            });
          }
        } catch(e) {}
      `).catch(() => {});
    });
    waWindow.webContents.on('render-process-gone', (ev, details) => {
      logWA(`render-process-gone reason=${details && details.reason}`);
    });
    waWindow.webContents.on('did-fail-load', (ev, code, desc, url) => {
      logWA(`did-fail-load code=${code} desc=${desc} url=${url}`);
    });
  }

  waWindow.on('close', (e) => {
    if (!isQuittingApp && mainWindow && !mainWindow.isDestroyed()) {
      e.preventDefault();
      waWindow.hide();
    }
  });

  waWindow.loadURL('https://web.whatsapp.com');

  if (waCheckInterval) clearInterval(waCheckInterval);
  waCheckInterval = setInterval(checkWhatsAppState, 3000);
}

async function checkWhatsAppState() {
  if (!waWindow || waWindow.isDestroyed()) return;
  if (isSendingWhatsAppMessage && waStatus.connected) return;

  try {
    const data = await waWindow.webContents.executeJavaScript(`(() => {
      const chatList = document.querySelector('#pane-side') ||
                       document.querySelector('[data-testid="chat-list"]') ||
                       document.querySelector('#side') ||
                       document.querySelector('[data-testid="conversation-panel-wrapper"]') ||
                       document.querySelector('[aria-label="Chat list"]') ||
                       document.querySelector('[aria-label="قائمة الدردشات"]');
      const qrDiv = document.querySelector('div[data-ref]');
      const canvas = document.querySelector('canvas[aria-label*="Scan"], canvas[aria-label*="امسح"], div[data-ref] canvas');

      if (chatList && !qrDiv) {
        return { connected: true };
      }

      // فقط إذا كان مربع QR ظاهراً فعلياً وظهرت أيقونة إعادة تحميل الرمز المنتهي
      if (!chatList && qrDiv) {
        const reloadBtn = qrDiv.querySelector('span[data-icon="refresh-large"]')?.closest('button, [role="button"]') ||
                          document.querySelector('button[aria-label="Click to reload QR code"]');
        if (reloadBtn) {
          try { reloadBtn.click(); } catch(e) {}
        }
      }

      const ref = qrDiv ? qrDiv.getAttribute('data-ref') : null;
      let canvasData = null;
      if (canvas) {
        try { canvasData = canvas.toDataURL(); } catch(e) {}
      }

      return {
        connected: false,
        qr: ref,
        canvasData: canvasData
      };
    })()`);

    if (!data) return;

    if (data.connected) {
      waDisconnectStrikes = 0;
      if (!waStatus.connected) {
        waStatus.connected = true;
        waStatus.qr = null;
        waStatus.qrImage = null;
        lastRawQR = null;
        logWA('WhatsApp CONNECTED (ready)');
        // حفظ ملفات تعريف الارتباط على القرص بأمان فور الاتصال وبعد 8 ثوانٍ لضمان بقاء الجلسة بعد إغلاق البرنامج وإعادة فتحه
        try {
          const waSes = session.fromPartition(WA_PARTITION);
          waSes.cookies.flushStore().catch(() => {});
          setTimeout(() => {
            try { waSes.cookies.flushStore().catch(() => {}); } catch (e) {}
          }, 8000);
        } catch (e) {}
        notifyMainWindow('wa-status', {
          connected: true,
          status: 'ready',
          clientName: 'كتاتيب - حلقات التحفيظ'
        });
      }
    } else {
      if (isSendingWhatsAppMessage) return;

      const hasActualQR = Boolean(data.qr || data.canvasData);
      if (!hasActualQR && waStatus.connected) {
        // الصفحة في مرحلة تحديث أو مزامنة مؤقتة — لا نفك شارة الاتصال
        return;
      }

      // ننتظر 6 فحوصات متتالية (18 ثانية) بوجود QR فعلي قبل إعلان انفصال الجلسة
      if (waStatus.connected) {
        waDisconnectStrikes++;
        if (waDisconnectStrikes < 6) return;
        waStatus.connected = false;
        logWA(`WhatsApp DISCONNECTED (QR reappeared after ${waDisconnectStrikes} checks)`);
        notifyMainWindow('wa-status', {
          connected: false,
          status: 'disconnected',
          clientName: 'كتاتيب - حلقات التحفيظ'
        });
      }

      const rawQr = data.qr;
      if (rawQr && rawQr !== lastRawQR) {
        lastRawQR = rawQr;
        waStatus.qr = rawQr;
        try {
          const qrDataUrl = await qrcode.toDataURL(rawQr, {
            margin: 2,
            width: 200,
            color: { dark: '#111827', light: '#ffffff' }
          });
          waStatus.qrImage = qrDataUrl;
          notifyMainWindow('wa-qr', {
            qr: rawQr,
            qrImage: qrDataUrl,
            clientName: 'كتاتيب - حلقات التحفيظ'
          });
        } catch (err) {
          if (data.canvasData) {
            waStatus.qrImage = data.canvasData;
            notifyMainWindow('wa-qr', {
              qr: rawQr,
              qrImage: data.canvasData,
              clientName: 'كتاتيب - حلقات التحفيظ'
            });
          }
        }
      } else if (!rawQr && data.canvasData && !waStatus.qrImage) {
        waStatus.qrImage = data.canvasData;
        notifyMainWindow('wa-qr', {
          qr: 'canvas',
          qrImage: data.canvasData,
          clientName: 'كتاتيب - حلقات التحفيظ'
        });
      }
    }
  } catch (e) {}
}

function createWindow() {
  const iconPng = path.join(__dirname, 'icon.png');
  const iconIco = path.join(__dirname, 'icon.ico');
  const appIcon = fs.existsSync(iconPng) ? iconPng : (fs.existsSync(iconIco) ? iconIco : undefined);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    icon: appIcon,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWindow.maximize();
  mainWindow.loadFile('index.html');

  mainWindow.on('close', (e) => {
    if (!isShutdownComplete && !isInstallingUpdate) {
      e.preventDefault();
      try { mainWindow.hide(); } catch (err) {}
      gracefulShutdownAndQuit();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('focus', () => {
    if (app.isPackaged && !isCheckingForUpdate && !isDownloadingUpdate && updateState.status !== 'downloaded' && updateState.status !== 'available') {
      if (Date.now() - lastUpdateCheckAt > 3 * 60 * 1000) {
        triggerUpdateCheck(false);
      }
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    initWhatsAppManager();
    notifyMainWindow('updater-status', updateState);
    if (app.isPackaged) {
      // فحص تلقائي فوري بعد التشغيل بـ 2.5 ثانية لتظهر رسالة وجود تحديث تلقائياً دون الحاجة للضغط على زر تحديث
      setTimeout(() => {
        if (!isCheckingForUpdate && !isDownloadingUpdate && updateState.status !== 'downloaded') {
          triggerUpdateCheck(false);
        }
      }, 2500);

      // محاولة احتياطية بعد 20 ثانية في حال لم يكن الاتصال بالإنترنت جاهزاً لحظة تشغيل الجهاز
      setTimeout(() => {
        if (!isCheckingForUpdate && !isDownloadingUpdate && (updateState.status === 'idle' || updateState.status === 'error')) {
          triggerUpdateCheck(false);
        }
      }, 20000);

      // فحص دوري تلقائي في الخلفية كل 10 دقائق لاكتشاف أي تحديث جديد فور رفعه وإظهار رسالة التحديث تلقائياً
      if (updateCheckInterval) clearInterval(updateCheckInterval);
      updateCheckInterval = setInterval(() => {
        if (!isCheckingForUpdate && !isDownloadingUpdate && updateState.status !== 'downloaded') {
          triggerUpdateCheck(false);
        }
      }, 10 * 60 * 1000);
    }
  });
}

let isShuttingDown = false;
let isShutdownComplete = false;

async function gracefulShutdownAndQuit() {
  if (isInstallingUpdate || isShuttingDown) return;
  isShuttingDown = true;
  isQuittingApp = true;
  logWA('gracefulShutdownAndQuit started (flushing WhatsApp cookies & IndexedDB safely)');

  if (updateCheckInterval) {
    clearInterval(updateCheckInterval);
    updateCheckInterval = null;
  }
  if (waCheckInterval) {
    clearInterval(waCheckInterval);
    waCheckInterval = null;
  }

  // 1. إغلاق نافذة الواتساب بلطف (close وليس destroy) وانتظار تفريغ IndexedDB ومفاتيح التشفير على القرص
  try {
    if (waWindow && !waWindow.isDestroyed()) {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        const t = setTimeout(finish, 1200);
        try {
          waWindow.removeAllListeners('close');
          waWindow.once('closed', () => { clearTimeout(t); finish(); });
          waWindow.close();
        } catch (e) {
          clearTimeout(t);
          finish();
        }
      });
    }
  } catch (e) {}
  waWindow = null;

  // 2. حفظ ملفات cookies وبيانات التخزين الدائم (LocalStorage/IndexedDB) على القرص قبل إغلاق التطبيق
  try {
    const waSession = session.fromPartition(WA_PARTITION);
    await waSession.cookies.flushStore().catch(() => {});
    try { waSession.flushStorageData(); } catch (e) {}
  } catch (e) {}
  try {
    await session.defaultSession.cookies.flushStore().catch(() => {});
    try { session.defaultSession.flushStorageData(); } catch (e) {}
  } catch (e) {}

  // مهلة قصيرة (450ms) لاكتمال كتابة ملفات WAL في Chromium SQLite / LevelDB على القرص
  await new Promise((r) => setTimeout(r, 450));

  logWA('gracefulShutdownAndQuit completed cleanly');
  isShutdownComplete = true;

  try { app.releaseSingleInstanceLock(); } catch (e) {}

  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.removeAllListeners('close');
      mainWindow.close();
    }
  } catch (e) {}
  mainWindow = null;

  try {
    app.quit();
  } catch (e) {}

  // شبكة أمان أخيرة بعد 4.5 ثوانٍ فقط إذا علقت العملية في ويندوز (بدون process.exit الفوري!)
  setTimeout(() => {
    if (isInstallingUpdate) return;
    try { app.exit(0); } catch (e) {}
  }, 4500);
}

if (ipcMain) {
  ipcMain.on('app-quit', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      try { mainWindow.hide(); } catch (e) {}
    }
    gracefulShutdownAndQuit();
  });

  // معالجات ربط ومراسلة الواتساب
  ipcMain.handle('wa-get-status', async () => {
    if (!waWindow || waWindow.isDestroyed()) {
      initWhatsAppManager();
    }
    return {
      connected: waStatus.connected,
      qr: waStatus.qr,
      qrImage: waStatus.qrImage,
      clientName: waStatus.clientName
    };
  });

  ipcMain.handle('wa-refresh-qr', async () => {
    // حماية: لا تقم بإعادة تحميل الواتساب أبداً إذا كانت الجلسة متصلة بالفعل
    if (waStatus.connected) {
      return { success: true, alreadyConnected: true };
    }
    if (waWindow && !waWindow.isDestroyed()) {
      lastRawQR = null;
      waStatus.qrImage = null;
      logWA('User requested QR refresh');
      waWindow.loadURL('https://web.whatsapp.com');
      return { success: true };
    }
    initWhatsAppManager();
    return { success: true };
  });

  ipcMain.handle('wa-logout', async () => {
    try {
      logWA('User explicitly clicked logout');
      const waSession = session.fromPartition(WA_PARTITION);
      await waSession.clearStorageData();
      waStatus.connected = false;
      waStatus.qr = null;
      waStatus.qrImage = null;
      lastRawQR = null;
      waDisconnectStrikes = 0;
      if (waWindow && !waWindow.isDestroyed()) {
        waWindow.loadURL('https://web.whatsapp.com');
      }
      notifyMainWindow('wa-status', {
        connected: false,
        status: 'disconnected',
        clientName: 'كتاتيب - حلقات التحفيظ'
      });
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('wa-show-window', async () => {
    if (waWindow && !waWindow.isDestroyed()) {
      waWindow.show();
      waWindow.focus();
      return { success: true };
    }
    initWhatsAppManager();
    if (waWindow) {
      waWindow.show();
      waWindow.focus();
    }
    return { success: true };
  });

  const handleSendWhatsAppMessage = async (event, payload) => {
    payload = payload || {};
    const rawMsg = (payload.message || payload.text || '').trim();
    const rawPhone = payload.phone || '';
    const attachment = payload.attachment && (payload.attachment.base64 || payload.attachment.filePath)
      ? payload.attachment
      : null;

    if ((!rawMsg && !attachment) || !rawPhone) {
      return { success: false, error: 'رقم الجوال أو محتوى الرسالة مفقود' };
    }

    // 1. تصحيح وتحويل صيغة الرقم تلقائياً قبل فتح المحادثة:
    // حذف أي رموز غير رقمية، وإذا بدأ بـ 05 تحويله إلى 9665XXXXXXXX (وإذا بدأ بـ 5 إضافة 966)
    let p = String(rawPhone).replace(/[^\d]/g, '');
    if (p.startsWith('00966')) {
      p = '966' + p.substring(5);
    } else if (p.startsWith('966')) {
      // الرقم يبدأ بالفعل بـ 966
    } else if (p.startsWith('05')) {
      p = '9665' + p.substring(2);
    } else if (p.startsWith('5')) {
      p = '966' + p;
    } else if (p.startsWith('0')) {
      p = '966' + p.substring(1);
    }

    // التحقق من أن جلسة الواتساب مربوطة ومتصلة
    if (!waStatus.connected) {
      if (!waWindow || waWindow.isDestroyed()) {
        initWhatsAppManager();
      }
      return { success: false, error: 'NOT_CONNECTED' };
    }

    if (!waWindow || waWindow.isDestroyed()) {
      initWhatsAppManager();
      return { success: false, error: 'NOT_CONNECTED' };
    }

    // تثبيت شارة الاتصال أثناء الإرسال لمنع إظهار "غير متصل" مؤقتاً في الواجهة
    isSendingWhatsAppMessage = true;
    let tempPdfDir = null;

    const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

    // دالة فتح محادثة فوري داخل واتساب ويب بدون إعادة تحميل الصفحة (أسرع 10 مرات ويحافظ على ثبات الجلسة)
    async function openChatFast(phoneDigits, textForUrl) {
      const apiUrl = textForUrl
        ? `https://api.whatsapp.com/send?phone=${phoneDigits}&text=${encodeURIComponent(textForUrl)}`
        : `https://api.whatsapp.com/send?phone=${phoneDigits}`;

      // 1) محاولة التوجيه السريع داخل SPA عبر رابط api.whatsapp.com مخفي
      let spaClicked = false;
      try {
        spaClicked = await waWindow.webContents.executeJavaScript(`(() => {
          const hasApp = Boolean(document.querySelector('#pane-side') || document.querySelector('#side') || document.querySelector('#app'));
          if (!hasApp) return false;
          let a = document.getElementById('ktb-wa-fast-link');
          if (!a) {
            a = document.createElement('a');
            a.id = 'ktb-wa-fast-link';
            a.style.display = 'none';
            document.body.appendChild(a);
          }
          a.href = ${JSON.stringify(apiUrl)};
          a.click();
          return true;
        })()`);
      } catch (e) {}

      // انتظار فتح المحادثة أو ظهور خطأ رقم غير صالح (حتى 4.5 ثوانٍ في المسار السريع)
      const waitForChat = async (maxChecks) => {
        for (let i = 0; i < maxChecks; i++) {
          await sleepMs(300);
          if (!waWindow || waWindow.isDestroyed()) return { error: 'أغلقت نافذة الواتساب' };
          try {
            const st = await waWindow.webContents.executeJavaScript(`(() => {
              function isVisible(el) {
                if (!el) return false;
                const s = window.getComputedStyle(el);
                if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              }
              const modals = document.querySelectorAll('div[data-animate-modal-popup="true"], [role="dialog"], [data-testid="popup-contents"]');
              for (const modal of modals) {
                if (isVisible(modal)) {
                  const txt = (modal.innerText || modal.textContent || '');
                  if (txt.includes('Phone number shared via url is invalid') ||
                      txt.includes('Phone number shared via URL is invalid') ||
                      txt.includes('رقم الهاتف الذي تمت مشاركته عبر الرابط غير صالح') ||
                      txt.includes('رقم الهاتف المشار إليه عبر الرابط غير صحيح') ||
                      txt.includes('رقم الهاتف غير صالح')) {
                    const okBtn = modal.querySelector('button, [role="button"]');
                    if (okBtn) { try { okBtn.click(); } catch(e) {} }
                    return { error: 'INVALID_PHONE' };
                  }
                }
              }
              const compose = document.querySelector('footer div[contenteditable="true"][data-tab="10"]') ||
                              document.querySelector('footer div[contenteditable="true"]') ||
                              document.querySelector('div[data-testid="conversation-compose-box-input"]');
              if (compose && isVisible(compose)) {
                return { ready: true, textLen: (compose.textContent || '').trim().length };
              }
              return { waiting: true };
            })()`);
            if (st && st.error) return st;
            if (st && st.ready) return st;
          } catch (e) {}
        }
        return { timeout: true };
      };

      if (spaClicked) {
        // ننتظر 550ms ليتغير محتوى المحادثة فعلياً في SPA
        await sleepMs(550);
        const fastRes = await waitForChat(14);
        if (fastRes.ready || fastRes.error) return fastRes;
      }

      // 2) مسار بديل مضمون إذا لم يكن SPA مفتوحاً: loadURL المباشر
      const webUrl = textForUrl
        ? `https://web.whatsapp.com/send?phone=${phoneDigits}&text=${encodeURIComponent(textForUrl)}`
        : `https://web.whatsapp.com/send?phone=${phoneDigits}`;
      try { await waWindow.loadURL(webUrl); } catch (e) {}
      return await waitForChat(55);
    }

    // لصق نص عربي موثوق 100% في محرر واتساب Lexical باستخدام حافظة Electron مع حفظ واسترجاع حافظة المستخدم
    async function pasteTextIntoWaBox(textToPaste) {
      if (!textToPaste) return;
      let prevClip = '';
      try { prevClip = clipboard.readText() || ''; } catch (e) {}
      try {
        clipboard.writeText(textToPaste);
        await sleepMs(80);
        waWindow.webContents.paste();
        await sleepMs(220);
      } finally {
        setTimeout(() => {
          try { if (prevClip) clipboard.writeText(prevClip); } catch (e) {}
        }, 400);
      }
    }

    // الضغط الفعلي على زر الإرسال في واتساب ويب 2025/2026 (يدعم wds-ic-send-filled + send + Enter الحقيقي)
    async function clickFooterSendAndVerify() {
      const clicked = await waWindow.webContents.executeJavaScript(`(() => {
        function isVisible(el) {
          if (!el) return false;
          const s = window.getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }
        const footer = document.querySelector('footer') || document;
        const selectors = [
          'button[aria-label="Send"]',
          'button[aria-label="إرسال"]',
          'div[role="button"][aria-label="Send"]',
          'div[role="button"][aria-label="إرسال"]',
          'span[data-icon="wds-ic-send-filled"]',
          'span[data-icon="send"]',
          '[data-testid="send"]',
          'button[data-tab="11"]'
        ];
        for (const sel of selectors) {
          const el = footer.querySelector(sel);
          if (el) {
            const btn = el.closest('button, [role="button"]') || el;
            if (isVisible(btn)) {
              btn.click();
              return 'button';
            }
          }
        }
        return null;
      })()`);

      if (!clicked) {
        // إرسال ضغطة Enter حقيقية على مستوى Chromium (تعمل مع محرر Lexical دائماً)
        try {
          waWindow.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
          waWindow.webContents.sendInputEvent({ type: 'char', keyCode: '\r' });
          waWindow.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
        } catch (e) {}
      }

      // التحقق خلال ثانيتين من إفراغ مربع الكتابة كدليل فعلي على إرسال الرسالة
      for (let v = 0; v < 8; v++) {
        await sleepMs(250);
        try {
          const emptyNow = await waWindow.webContents.executeJavaScript(`(() => {
            const box = document.querySelector('footer div[contenteditable="true"][data-tab="10"]') ||
                        document.querySelector('footer div[contenteditable="true"]');
            return !box || (box.textContent || '').trim().length === 0;
          })()`);
          if (emptyNow) return true;
        } catch (e) {}
      }
      return Boolean(clicked);
    }

    try {
      // =====================================================================
      // مسار الإرسال مع مرفق PDF (شهادات التميز والشكر) + النص التربوي
      // =====================================================================
      if (attachment) {
        let pdfFilePath = '';
        const safeName = String(attachment.fileName || 'شهادة_كتاتيب.pdf')
          .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
          .trim() || 'شهادة_كتاتيب.pdf';
        const finalPdfName = safeName.toLowerCase().endsWith('.pdf') ? safeName : (safeName + '.pdf');

        if (attachment.base64) {
          tempPdfDir = path.join(app.getPath('temp'), 'katateeb_wa_pdf_' + Date.now() + '_' + Math.floor(Math.random() * 10000));
          fs.mkdirSync(tempPdfDir, { recursive: true });
          pdfFilePath = path.join(tempPdfDir, finalPdfName);
          const cleanB64 = String(attachment.base64).replace(/^data:[^;]+;base64,/, '');
          fs.writeFileSync(pdfFilePath, Buffer.from(cleanB64, 'base64'));
        } else if (attachment.filePath && fs.existsSync(attachment.filePath)) {
          pdfFilePath = attachment.filePath;
        }

        if (!pdfFilePath || !fs.existsSync(pdfFilePath)) {
          return { success: false, error: 'تعذر تجهيز ملف PDF المرفق للإرسال' };
        }

        const chatRes = await openChatFast(p, '');
        if (chatRes.error) return { success: false, error: chatRes.error };
        if (!chatRes.ready) return { success: false, error: 'تعذر فتح محادثة الرقم في واتساب ويب' };

        // فتح قائمة الإرفاق
        await waWindow.webContents.executeJavaScript(`(() => {
          function isVisible(el) { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
          const footer = document.querySelector('footer') || document;
          const candidates = [
            footer.querySelector('button[aria-label="Attach"]'),
            footer.querySelector('button[aria-label="إرفاق"]'),
            footer.querySelector('button[title="Attach"]'),
            footer.querySelector('button[title="إرفاق"]'),
            footer.querySelector('[data-testid="conversation-clip"]'),
            footer.querySelector('span[data-icon="plus-rounded"]')?.closest('button, [role="button"]'),
            footer.querySelector('span[data-icon="plus"]')?.closest('button, [role="button"]'),
            footer.querySelector('span[data-icon="attach-menu-plus"]')?.closest('button, [role="button"]'),
            footer.querySelector('span[data-icon="clip"]')?.closest('button, [role="button"]')
          ];
          for (const btn of candidates) {
            if (btn && isVisible(btn)) { btn.click(); return true; }
          }
          return false;
        })()`);

        await sleepMs(500);

        // حقن ملف PDF عبر CDP DOM.setFileInputFiles
        let fileAttached = false;
        const dbg = waWindow.webContents.debugger;
        try {
          if (!dbg.isAttached()) dbg.attach('1.3');
          const docRes = await dbg.sendCommand('DOM.getDocument', { depth: -1 });
          const qRes = await dbg.sendCommand('DOM.querySelectorAll', { nodeId: docRes.root.nodeId, selector: 'input[type="file"]' });
          const nodeIds = (qRes && Array.isArray(qRes.nodeIds)) ? qRes.nodeIds : [];
          let targetNodeId = null;
          for (const nid of nodeIds) {
            try {
              const attrRes = await dbg.sendCommand('DOM.getAttributes', { nodeId: nid });
              const attrs = (attrRes && Array.isArray(attrRes.attributes)) ? attrRes.attributes : [];
              let acceptVal = '';
              for (let k = 0; k < attrs.length; k += 2) { if (attrs[k] === 'accept') acceptVal = String(attrs[k + 1] || ''); }
              if (acceptVal === '*' || acceptVal === '*/*' || acceptVal.includes('pdf') || (!acceptVal.includes('image/') && !acceptVal.includes('video/'))) {
                targetNodeId = nid; break;
              }
            } catch (e) {}
          }
          if (!targetNodeId && nodeIds.length > 0) targetNodeId = nodeIds[0];
          if (targetNodeId) {
            await dbg.sendCommand('DOM.setFileInputFiles', { nodeId: targetNodeId, files: [pdfFilePath] });
            fileAttached = true;
          }
        } catch (cdpErr) {
          console.log('WhatsApp CDP attach fallback:', cdpErr.message);
        } finally {
          try { if (dbg.isAttached()) dbg.detach(); } catch (e) {}
        }

        if (!fileAttached) {
          return { success: false, error: 'تعذر إرفاق ملف PDF في واجهة واتساب ويب' };
        }

        // انتظار شاشة معاينة المستند ثم لصق النص وإرسال الملف
        let pdfSent = false;
        let captionSent = false;
        for (let pTry = 0; pTry < 24; pTry++) {
          await sleepMs(350);
          const readyPreview = await waWindow.webContents.executeJavaScript(`(() => {
            function isVisible(el) {
              if (!el) return false;
              const s = window.getComputedStyle(el);
              if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            }
            const footer = document.querySelector('footer');
            const sels = [
              'div[role="button"][aria-label="Send"]',
              'div[role="button"][aria-label="إرسال"]',
              'button[aria-label="Send"]',
              'button[aria-label="إرسال"]',
              'span[data-icon="wds-ic-send-filled"]',
              'span[data-icon="send"]'
            ];
            let sendBtn = null;
            for (const sel of sels) {
              for (const el of document.querySelectorAll(sel)) {
                const btn = el.closest('button, [role="button"]') || el;
                if (isVisible(btn) && (!footer || !footer.contains(btn))) { sendBtn = btn; break; }
              }
              if (sendBtn) break;
            }
            if (!sendBtn) return { waiting: true };

            // تركيز مربع الشرح (Caption) لإلصاق الرسالة
            const editables = Array.from(document.querySelectorAll('div[contenteditable="true"]')).filter(el => {
              if (!isVisible(el)) return false;
              if (footer && footer.contains(el)) return false;
              if ((el.getAttribute('data-tab') || '') === '3') return false;
              const lbl = (el.getAttribute('aria-label') || el.getAttribute('aria-placeholder') || '').toLowerCase();
              if (lbl.includes('search') || lbl.includes('بحث')) return false;
              return true;
            });
            const capBox = editables[editables.length - 1] || null;
            if (capBox) { capBox.focus(); capBox.click(); return { ready: true, hasCaptionBox: true }; }
            return { ready: true, hasCaptionBox: false };
          })()`);

          if (readyPreview && readyPreview.ready) {
            if (rawMsg && readyPreview.hasCaptionBox) {
              await pasteTextIntoWaBox(rawMsg);
              captionSent = true;
            }
            await sleepMs(250);
            const clicked = await waWindow.webContents.executeJavaScript(`(() => {
              function isVisible(el) { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
              const footer = document.querySelector('footer');
              const sels = [
                'div[role="button"][aria-label="Send"]',
                'div[role="button"][aria-label="إرسال"]',
                'button[aria-label="Send"]',
                'button[aria-label="إرسال"]',
                'span[data-icon="wds-ic-send-filled"]',
                'span[data-icon="send"]'
              ];
              for (const sel of sels) {
                for (const el of document.querySelectorAll(sel)) {
                  const btn = el.closest('button, [role="button"]') || el;
                  if (isVisible(btn) && (!footer || !footer.contains(btn))) { btn.click(); return true; }
                }
              }
              return false;
            })()`);
            if (clicked) { pdfSent = true; break; }
          }
        }

        if (!pdfSent) return { success: false, error: 'لم يظهر زر إرسال ملف PDF في واتساب ويب' };
        await sleepMs(1200);

        // إرسال النص كرسالة تكميلية إذا لم يُدرج كـ Caption
        if (rawMsg && !captionSent) {
          await waWindow.webContents.executeJavaScript(`(() => {
            const box = document.querySelector('footer div[contenteditable="true"][data-tab="10"]') || document.querySelector('footer div[contenteditable="true"]');
            if (box) { box.focus(); box.click(); }
          })()`);
          await pasteTextIntoWaBox(rawMsg);
          await sleepMs(200);
          await clickFooterSendAndVerify();
        }
        return { success: true, pdfSent: true, captionSent };
      }

      // =====================================================================
      // مسار الإرسال النصي السريع جداً (In-SPA + Lexical Paste + Verify)
      // =====================================================================
      const chatRes = await openChatFast(p, rawMsg);
      if (chatRes.error) return { success: false, error: chatRes.error };
      if (!chatRes.ready) return { success: false, error: 'تعذر فتح محادثة هذا الرقم في واتساب (تأكد من الاتصال)' };

      // إذا كان مربع الكتابة فارغاً نلصق النص مباشرة عبر الحافظة الأصلية
      if (!chatRes.textLen) {
        await waWindow.webContents.executeJavaScript(`(() => {
          const box = document.querySelector('footer div[contenteditable="true"][data-tab="10"]') ||
                      document.querySelector('footer div[contenteditable="true"]') ||
                      document.querySelector('div[data-testid="conversation-compose-box-input"]');
          if (box) { box.focus(); box.click(); }
        })()`);
        await sleepMs(120);
        await pasteTextIntoWaBox(rawMsg);
        await sleepMs(200);
      }

      const verifiedSent = await clickFooterSendAndVerify();
      if (!verifiedSent) {
        return { success: false, error: 'تعذر النقر على زر الإرسال في واتساب — افتح نافذة الواتساب من الإعدادات وتأكد من الجلسة' };
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    } finally {
      isSendingWhatsAppMessage = false;
      if (tempPdfDir) {
        try { fs.rmSync(tempPdfDir, { recursive: true, force: true }); } catch (e) {}
      }
    }
  };

  ipcMain.handle('send-whatsapp-message', handleSendWhatsAppMessage);
  ipcMain.handle('wa-send-message', handleSendWhatsAppMessage);

  // معالجات IPC لنظام الترخيص ومسار بيانات المستخدم
  ipcMain.handle('license-get-user-data', () => {
    try { return app.getPath('userData'); } catch(e) { return dataDir; }
  });
  ipcMain.on('license-get-user-data-sync', (event) => {
    try { event.returnValue = app.getPath('userData'); } catch(e) { event.returnValue = dataDir; }
  });

  // معالجات حفظ واسترجاع النسخة الاحتياطية المحلية backup_data.json
  ipcMain.handle('save-backup-json', async (event, backupData) => {
    try {
      const content = typeof backupData === 'string' ? backupData : JSON.stringify(backupData, null, 2);
      fs.writeFileSync(backupFilePath, content, 'utf8');
      return { success: true, path: backupFilePath };
    } catch (err) {
      console.error('Error saving backup_data.json:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('get-backup-json', async () => {
    try {
      if (fs.existsSync(backupFilePath)) {
        const raw = fs.readFileSync(backupFilePath, 'utf8');
        return { success: true, data: JSON.parse(raw) };
      }
      return { success: false, notFound: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.on('save-backup-json-sync', (event, backupData) => {
    try {
      const content = typeof backupData === 'string' ? backupData : JSON.stringify(backupData, null, 2);
      fs.writeFileSync(backupFilePath, content, 'utf8');
      event.returnValue = { success: true, path: backupFilePath };
    } catch (err) {
      event.returnValue = { success: false, error: err.message };
    }
  });

  ipcMain.on('get-backup-json-sync', (event) => {
    try {
      if (fs.existsSync(backupFilePath)) {
        const raw = fs.readFileSync(backupFilePath, 'utf8');
        event.returnValue = { success: true, data: JSON.parse(raw) };
      } else {
        event.returnValue = { success: false, notFound: true };
      }
    } catch (err) {
      event.returnValue = { success: false, error: err.message };
    }
  });

  // معالجات حفظ واسترجاع مستودع الأرشيف السنوي غير المحدود على القرص (archives_vault.json)
  ipcMain.handle('save-archives-vault', async (event, archivesList) => {
    try {
      const content = typeof archivesList === 'string' ? archivesList : JSON.stringify(archivesList || [], null, 2);
      const tmpPath = `${archivesVaultFilePath}.tmp`;
      fs.writeFileSync(tmpPath, content, 'utf8');
      fs.renameSync(tmpPath, archivesVaultFilePath);
      return { success: true, path: archivesVaultFilePath };
    } catch (err) {
      console.error('Error saving archives_vault.json:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('get-archives-vault', async () => {
    try {
      if (fs.existsSync(archivesVaultFilePath)) {
        const raw = fs.readFileSync(archivesVaultFilePath, 'utf8');
        return { success: true, data: JSON.parse(raw), path: archivesVaultFilePath };
      }
      return { success: false, notFound: true, path: archivesVaultFilePath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.on('get-archives-vault-sync', (event) => {
    try {
      if (fs.existsSync(archivesVaultFilePath)) {
        const raw = fs.readFileSync(archivesVaultFilePath, 'utf8');
        event.returnValue = { success: true, data: JSON.parse(raw), path: archivesVaultFilePath };
      } else {
        event.returnValue = { success: false, notFound: true, path: archivesVaultFilePath };
      }
    } catch (err) {
      event.returnValue = { success: false, error: err.message };
    }
  });

  // توليد باركود QR لرابط دخول المعلمين على الجوال
  ipcMain.handle('generate-qr', async (event, text) => {
    try {
      const dataUrl = await qrcode.toDataURL(String(text || ''), {
        margin: 2,
        width: 240,
        color: { dark: '#064e3b', light: '#ffffff' }
      });
      return { success: true, dataUrl };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // توليد ملف PDF في الذاكرة بصيغة Base64 لإرفاقه مباشرة في رسائل الواتساب (الشهادات)
  ipcMain.handle('render-html-to-pdf-base64', async (event, { htmlContent, landscape }) => {
    let printWin = null;
    let tempPath = null;
    try {
      tempPath = path.join(app.getPath('temp'), `katateeb_cert_${Date.now()}_${Math.floor(Math.random() * 10000)}.html`);
      fs.writeFileSync(tempPath, String(htmlContent || ''), 'utf8');

      printWin = new BrowserWindow({
        show: false,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true
        }
      });

      await printWin.loadFile(tempPath);

      const pdfBuffer = await printWin.webContents.printToPDF({
        landscape: landscape !== undefined ? Boolean(landscape) : true,
        pageSize: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 }
      });

      return { success: true, base64: pdfBuffer.toString('base64') };
    } catch (err) {
      return { success: false, error: err.message };
    } finally {
      if (printWin) {
        try { printWin.destroy(); } catch (e) {}
      }
      if (tempPath) {
        try { fs.unlinkSync(tempPath); } catch (e) {}
      }
    }
  });

  // حفظ التقرير كملف PDF مباشرة باسم مقترح ذكي
  ipcMain.handle('save-pdf', async (event, { defaultName, htmlContent, landscape }) => {
    let printWin = null;
    let tempPath = null;
    try {
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'حفظ التقرير كملف PDF',
        defaultPath: defaultName || 'تقرير_كتاتيب.pdf',
        filters: [{ name: 'ملفات PDF (*.pdf)', extensions: ['pdf'] }]
      });

      if (canceled || !filePath) return { success: false, canceled: true };

      tempPath = path.join(app.getPath('temp'), `katateeb_print_${Date.now()}.html`);
      fs.writeFileSync(tempPath, htmlContent, 'utf8');

      printWin = new BrowserWindow({
        show: false,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true
        }
      });

      await printWin.loadFile(tempPath);

      const pdfBuffer = await printWin.webContents.printToPDF({
        landscape: landscape !== undefined ? Boolean(landscape) : false,
        pageSize: 'A4',
        printBackground: true,
        preferCSSPageSize: true
      });

      fs.writeFileSync(filePath, pdfBuffer);
      return { success: true, filePath };
    } catch (err) {
      return { success: false, error: err.message };
    } finally {
      if (printWin) {
        try { printWin.destroy(); } catch (e) {}
      }
      if (tempPath) {
        try { fs.unlinkSync(tempPath); } catch (e) {}
      }
    }
  });

  // حفظ التقرير كملف Word مباشرة باسم مقترح ذكي
  ipcMain.handle('save-word', async (event, { defaultName, htmlContent }) => {
    try {
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'تصدير التقرير كملف Word',
        defaultPath: defaultName || 'تقرير_كتاتيب.doc',
        filters: [{ name: 'مستند وورد (*.doc)', extensions: ['doc'] }]
      });

      if (canceled || !filePath) return { success: false, canceled: true };

      fs.writeFileSync(filePath, '\ufeff' + htmlContent, 'utf8');
      return { success: true, filePath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // فتح الروابط الخارجية (مثل روابط محادثات واتساب wa.me) في المتصفح الافتراضي للنظام
  ipcMain.handle('open-external', async (event, url) => {
    try {
      if (url && (url.startsWith('https://') || url.startsWith('http://'))) {
        await shell.openExternal(url);
        return { success: true };
      }
      return { success: false, error: 'Invalid URL scheme' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // معالجات نظام التحديث التلقائي أونلاين
  ipcMain.handle('updater-get-state', async () => {
    let savedNotes = null;
    try {
      if (fs.existsSync(updateNotesFilePath)) {
        savedNotes = JSON.parse(fs.readFileSync(updateNotesFilePath, 'utf8'));
      }
    } catch (e) {}
    return Object.assign({}, updateState, { savedReleaseNotes: savedNotes });
  });

  ipcMain.handle('updater-check', async (event, opts) => {
    const isSilent = !!(opts && opts.silent === true);
    return await triggerUpdateCheck(!isSilent);
  });

  ipcMain.handle('updater-download', async () => {
    if (!app.isPackaged) {
      return { success: false, error: 'التحديث التلقائي يعمل في النسخة المثبّتة فقط' };
    }
    if (isDownloadingUpdate) {
      return { success: true, downloading: true };
    }
    if (updateState.status === 'downloaded') {
      emitUpdateState({ silent: false });
      return { success: true, downloaded: true };
    }
    try {
      isDownloadingUpdate = true;
      emitUpdateState({
        status: 'downloading',
        percent: 0,
        message: 'جاري بدء تحميل التحديث...',
        silent: false
      });
      await autoUpdater.downloadUpdate();
      return { success: true };
    } catch (err) {
      isDownloadingUpdate = false;
      emitUpdateState({
        status: 'error',
        message: translateUpdaterError(err),
        silent: false
      });
      return { success: false, error: updateState.message };
    }
  });

  ipcMain.handle('updater-install', async () => {
    if (!app.isPackaged) {
      return { success: false, error: 'التحديث التلقائي يعمل في النسخة المثبّتة فقط' };
    }
    performSilentAutoInstall();
    return { success: true };
  });
}

if (gotTheLock) {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    setupAutoUpdater();
    createWindow();
  });

  app.on('before-quit', (e) => {
    if (!isShutdownComplete && !isInstallingUpdate) {
      e.preventDefault();
      gracefulShutdownAndQuit();
    }
  });

  app.on('window-all-closed', () => {
    if (isShutdownComplete && !isInstallingUpdate) {
      app.quit();
    }
  });
}
