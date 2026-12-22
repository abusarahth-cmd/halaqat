const { app, BrowserWindow, ipcMain, dialog, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');
const qrcode = require('qrcode');
const { autoUpdater } = require('electron-updater');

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
    logUpdater(`Update downloaded: ${verInfo.raw}. Auto-installing silently...`);
    emitUpdateState({
      status: 'downloaded',
      availableVersion: verInfo,
      percent: 100,
      message: `اكتمل تحميل ${verInfo.arabic} (${verInfo.short}) — جاري التثبيت وإعادة التشغيل تلقائياً الآن...`,
      silent: false
    });
    setTimeout(() => {
      if (!isInstallingUpdate) {
        performSilentAutoInstall();
      }
    }, 2000);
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
  setImmediate(() => {
    try { app.releaseSingleInstanceLock(); } catch (e) {}
    try {
      BrowserWindow.getAllWindows().forEach((w) => {
        try {
          if (!w.isDestroyed()) {
            w.removeAllListeners('close');
            w.removeAllListeners('closed');
            w.destroy();
          }
        } catch (e) {}
      });
    } catch (e) {}
    waWindow = null;
    mainWindow = null;
    try { autoUpdater.quitAndInstall(true, true); } catch (e) {}
    setTimeout(() => {
      try { app.exit(0); } catch (e) {}
      try { process.exit(0); } catch (e) {}
    }, 350);
  });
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

function notifyMainWindow(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    try {
      mainWindow.webContents.send(channel, payload);
    } catch (e) {}
  }
}

function initWhatsAppManager() {
  if (waWindow && !waWindow.isDestroyed()) return;

  const waSession = session.fromPartition('persist:whatsapp_katateeb');
  const chromeUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
  waSession.setUserAgent(chromeUA);

  waWindow = new BrowserWindow({
    width: 960,
    height: 720,
    show: false,
    title: 'واتساب - كتاتيب لحلقات التحفيظ',
    autoHideMenuBar: true,
    webPreferences: {
      partition: 'persist:whatsapp_katateeb',
      backgroundThrottling: false,
      contextIsolation: false,
      nodeIntegration: false
    }
  });

  if (waWindow.webContents && typeof waWindow.webContents.setBackgroundThrottling === 'function') {
    waWindow.webContents.setBackgroundThrottling(false);
  }

  waWindow.on('close', (e) => {
    if (!isQuittingApp && mainWindow && !mainWindow.isDestroyed()) {
      e.preventDefault();
      waWindow.hide();
    }
  });

  // حقن تعريف الجلسة في navigator.userAgent ليظهر اسم الجهاز كـ "كتاتيب - حلقات التحفيظ"
  waWindow.webContents.on('dom-ready', () => {
    waWindow.webContents.executeJavaScript(`
      try {
        const orig = navigator.userAgent;
        if (!orig.includes('كتاتيب')) {
          Object.defineProperty(navigator, 'userAgent', {
            get: () => orig + ' كتاتيب - حلقات التحفيظ',
            configurable: true
          });
        }
      } catch(e) {}
    `);
  });

  waWindow.loadURL('https://web.whatsapp.com');

  if (waCheckInterval) clearInterval(waCheckInterval);
  waCheckInterval = setInterval(checkWhatsAppState, 2000);
}

async function checkWhatsAppState() {
  if (!waWindow || waWindow.isDestroyed()) return;
  // تثبيت شارة الاتصال أثناء الإرسال: منع تغيير الحالة طالما الإرسال جارٍ
  if (isSendingWhatsAppMessage && waStatus.connected) return;

  try {
    const data = await waWindow.webContents.executeJavaScript(`(() => {
      const chatList = document.querySelector('#pane-side') || 
                       document.querySelector('[data-testid="chat-list"]') || 
                       document.querySelector('header');
      const qrDiv = document.querySelector('div[data-ref]');
      const canvas = document.querySelector('canvas');
      
      const reloadBtn = document.querySelector('span[data-icon="refresh"]') || 
                        document.querySelector('button[aria-label="reload"]') || 
                        document.querySelector('div[role="button"][data-ref]');
      if (reloadBtn && !chatList) {
        try { reloadBtn.click(); } catch(e) {}
      }

      if (chatList && !qrDiv) {
        return { connected: true };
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
      if (!waStatus.connected) {
        waStatus.connected = true;
        waStatus.qr = null;
        waStatus.qrImage = null;
        lastRawQR = null;
        notifyMainWindow('wa-status', {
          connected: true,
          status: 'ready',
          clientName: 'كتاتيب - حلقات التحفيظ'
        });
      }
    } else {
      // تثبيت شارة الاتصال أثناء التنقل الداخلي أو الإرسال:
      // لا ترسل حالة disconnected طالما الجلسة مسجلة الدخول
      if (isSendingWhatsAppMessage) return;

      // لا ترسل disconnected إلا إذا كان هناك كود QR فعلي يدل على انتهاء الجلسة أو تسجيل الخروج
      const hasActualQR = Boolean(data.qr || data.canvasData);
      if (!hasActualQR && waStatus.connected) {
        // الصفحة في مرحلة انتقال أو تحميل مؤقتة وليست مسجلة خروج
        return;
      }

      if (waStatus.connected) {
        waStatus.connected = false;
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

  mainWindow.on('close', () => {
    isQuittingApp = true;
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (!isInstallingUpdate) {
      cleanupAndForceQuit();
    }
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

function cleanupAndForceQuit() {
  if (isInstallingUpdate) return;
  isQuittingApp = true;
  if (updateCheckInterval) {
    clearInterval(updateCheckInterval);
    updateCheckInterval = null;
  }
  if (waCheckInterval) {
    clearInterval(waCheckInterval);
    waCheckInterval = null;
  }
  try {
    app.releaseSingleInstanceLock();
  } catch (e) {}
  try {
    BrowserWindow.getAllWindows().forEach((w) => {
      try {
        if (!w.isDestroyed()) {
          w.removeAllListeners('close');
          w.removeAllListeners('closed');
          w.destroy();
        }
      } catch (e) {}
    });
  } catch (e) {}

  try {
    app.quit();
  } catch (e) {}

  setTimeout(() => {
    if (isInstallingUpdate) return;
    try {
      app.exit(0);
    } catch (e) {}
    try {
      process.exit(0);
    } catch (e) {}
  }, 400);
}

if (ipcMain) {
  ipcMain.on('app-quit', () => {
    cleanupAndForceQuit();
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
    if (waWindow && !waWindow.isDestroyed()) {
      lastRawQR = null;
      waStatus.qrImage = null;
      waWindow.loadURL('https://web.whatsapp.com');
      return { success: true };
    }
    initWhatsAppManager();
    return { success: true };
  });

  ipcMain.handle('wa-logout', async () => {
    try {
      const waSession = session.fromPartition('persist:whatsapp_katateeb');
      await waSession.clearStorageData();
      waStatus.connected = false;
      waStatus.qr = null;
      waStatus.qrImage = null;
      lastRawQR = null;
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

    try {
      // =====================================================================
      // مسار الإرسال مع مرفق PDF (جدول الاختبارات) + النص التربوي والتعليمات
      // =====================================================================
      if (attachment) {
        let pdfFilePath = '';
        const safeName = String(attachment.fileName || 'جدول_الاختبارات.pdf')
          .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
          .trim() || 'جدول_الاختبارات.pdf';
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

        const chatUrl = `https://web.whatsapp.com/send?phone=${p}`;
        try {
          await waWindow.loadURL(chatUrl);
        } catch (loadErr) {
          console.log('WhatsApp PDF loadURL warning:', loadErr.message);
        }

        // 1. انتظار فتح المحادثة والتحقق من صلاحية الرقم (حتى 20 ثانية)
        let chatReady = false;
        for (let attempt = 0; attempt < 40; attempt++) {
          if (!waWindow || waWindow.isDestroyed()) {
            return { success: false, error: 'أغلقت نافذة الواتساب' };
          }
          try {
            const state = await waWindow.webContents.executeJavaScript(`(() => {
              function isVisible(el) {
                if (!el) return false;
                const st = window.getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              }
              const modals = document.querySelectorAll('div[data-animate-modal-popup="true"], [role="dialog"], [data-testid="popup-contents"]');
              for (const modal of modals) {
                if (isVisible(modal)) {
                  const modalText = (modal.innerText || modal.textContent || '');
                  const isInvalid = modalText.includes('Phone number shared via url is invalid') ||
                                    modalText.includes('Phone number shared via URL is invalid') ||
                                    modalText.includes('رقم الهاتف الذي تمت مشاركته عبر الرابط غير صالح') ||
                                    modalText.includes('رقم الهاتف المشار إليه عبر الرابط غير صحيح') ||
                                    modalText.includes('رقم الهاتف غير صالح');
                  if (isInvalid) {
                    const okBtn = modal.querySelector('button, [role="button"]');
                    if (okBtn) { try { okBtn.click(); } catch(e) {} }
                    return { error: 'INVALID_PHONE' };
                  }
                }
              }
              const composeBox = document.querySelector('div[contenteditable="true"][data-tab="10"]') ||
                                 document.querySelector('footer div[contenteditable="true"]') ||
                                 document.querySelector('div[data-testid="conversation-compose-box-input"]');
              if (composeBox && isVisible(composeBox)) return { ready: true };
              return { waiting: true };
            })()`);

            if (state && state.error === 'INVALID_PHONE') {
              return { success: false, error: 'INVALID_PHONE' };
            }
            if (state && state.ready) {
              chatReady = true;
              break;
            }
          } catch (e) {}
          await sleepMs(500);
        }

        if (!chatReady) {
          return { success: false, error: 'انتهت مهلة فتح محادثة الواتساب' };
        }

        // 2. فتح قائمة الإرفاق (Attach) لتظهر عناصر input[type="file"]
        await waWindow.webContents.executeJavaScript(`(() => {
          function isVisible(el) {
            if (!el) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          }
          const footer = document.querySelector('footer') || document;
          const candidates = [
            footer.querySelector('button[aria-label="Attach"]'),
            footer.querySelector('button[aria-label="إرفاق"]'),
            footer.querySelector('button[title="Attach"]'),
            footer.querySelector('button[title="إرفاق"]'),
            footer.querySelector('[data-testid="conversation-clip"]'),
            footer.querySelector('span[data-icon="plus"]')?.closest('button, [role="button"]'),
            footer.querySelector('span[data-icon="plus-rounded"]')?.closest('button, [role="button"]'),
            footer.querySelector('span[data-icon="attach-menu-plus"]')?.closest('button, [role="button"]'),
            footer.querySelector('span[data-icon="clip"]')?.closest('button, [role="button"]')
          ];
          for (const btn of candidates) {
            if (btn && isVisible(btn)) {
              btn.click();
              return true;
            }
          }
          return false;
        })()`);

        await sleepMs(600);

        // 3. حقن ملف PDF عبر بروتوكول CDP DOM.setFileInputFiles (المعتمد والأكثر موثوقية في واتساب ويب)
        let fileAttached = false;
        const dbg = waWindow.webContents.debugger;
        try {
          if (!dbg.isAttached()) dbg.attach('1.3');
          const docRes = await dbg.sendCommand('DOM.getDocument', { depth: -1 });
          const qRes = await dbg.sendCommand('DOM.querySelectorAll', {
            nodeId: docRes.root.nodeId,
            selector: 'input[type="file"]'
          });
          const nodeIds = (qRes && Array.isArray(qRes.nodeIds)) ? qRes.nodeIds : [];
          let targetNodeId = null;

          for (const nid of nodeIds) {
            try {
              const attrRes = await dbg.sendCommand('DOM.getAttributes', { nodeId: nid });
              const attrs = (attrRes && Array.isArray(attrRes.attributes)) ? attrRes.attributes : [];
              let acceptVal = '';
              for (let k = 0; k < attrs.length; k += 2) {
                if (attrs[k] === 'accept') acceptVal = String(attrs[k + 1] || '');
              }
              if (acceptVal === '*' || acceptVal === '*/*' || acceptVal.includes('pdf') || (!acceptVal.includes('image/') && !acceptVal.includes('video/'))) {
                targetNodeId = nid;
                break;
              }
            } catch (e) {}
          }
          if (!targetNodeId && nodeIds.length > 0) {
            targetNodeId = nodeIds[0];
          }
          if (targetNodeId) {
            await dbg.sendCommand('DOM.setFileInputFiles', {
              nodeId: targetNodeId,
              files: [pdfFilePath]
            });
            fileAttached = true;
          }
        } catch (cdpErr) {
          console.log('WhatsApp CDP file attach fallback:', cdpErr.message);
        } finally {
          try { if (dbg.isAttached()) dbg.detach(); } catch (e) {}
        }

        // مسار بديل عبر DataTransfer إذا لم ينجح CDP
        if (!fileAttached) {
          const pdfB64ForInject = fs.readFileSync(pdfFilePath).toString('base64');
          fileAttached = await waWindow.webContents.executeJavaScript(`(() => {
            try {
              const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
              let docInput = inputs.find(inp => {
                const acc = (inp.getAttribute('accept') || '').trim();
                return acc === '*' || acc === '*/*' || acc.includes('pdf') || (!acc.includes('image/') && !acc.includes('video/'));
              }) || inputs[0];
              if (!docInput) return false;
              const binStr = atob(${JSON.stringify(pdfB64ForInject)});
              const bytes = new Uint8Array(binStr.length);
              for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
              const file = new File([bytes], ${JSON.stringify(finalPdfName)}, { type: 'application/pdf' });
              const dt = new DataTransfer();
              dt.items.add(file);
              docInput.files = dt.files;
              docInput.dispatchEvent(new Event('change', { bubbles: true }));
              docInput.dispatchEvent(new Event('input', { bubbles: true }));
              return true;
            } catch (e) { return false; }
          })()`);
        }

        if (!fileAttached) {
          return { success: false, error: 'تعذر إرفاق ملف PDF في واجهة واتساب ويب' };
        }

        // 4. انتظار شاشة معاينة المستند (PDF Preview)، إضافة النص كشرح (Caption)، ثم الضغط على زر الإرسال
        let pdfSent = false;
        let captionSent = false;
        for (let pTry = 0; pTry < 26; pTry++) {
          await sleepMs(450);
          if (!waWindow || waWindow.isDestroyed()) {
            return { success: false, error: 'أغلقت نافذة الواتساب' };
          }
          try {
            const previewState = await waWindow.webContents.executeJavaScript(`(() => {
              function isVisible(el) {
                if (!el) return false;
                const st = window.getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              }
              const footer = document.querySelector('footer');
              // البحث عن زر الإرسال الخاص بمعاينة المرفق (خارج footer)
              const sendSelectors = [
                'div[role="button"][aria-label="Send"]',
                'div[role="button"][aria-label="إرسال"]',
                'button[aria-label="Send"]',
                'button[aria-label="إرسال"]',
                'span[data-icon="send"]',
                'span[data-icon="wds-ic-send-filled"]'
              ];
              let previewSendBtn = null;
              for (const sel of sendSelectors) {
                const els = document.querySelectorAll(sel);
                for (const el of els) {
                  const btn = el.closest('button, [role="button"]') || el;
                  if (isVisible(btn) && (!footer || !footer.contains(btn))) {
                    previewSendBtn = btn;
                    break;
                  }
                }
                if (previewSendBtn) break;
              }
              if (!previewSendBtn) return { waiting: true };

              // البحث عن خانة الشرح (Caption) داخل معاينة الملف (خارج footer وخارج مربع البحث)
              let captionFilled = false;
              const msgText = ${JSON.stringify(rawMsg)};
              if (msgText) {
                const editables = Array.from(document.querySelectorAll('div[contenteditable="true"]')).filter(el => {
                  if (!isVisible(el)) return false;
                  if (footer && footer.contains(el)) return false;
                  const tab = el.getAttribute('data-tab') || '';
                  if (tab === '3') return false;
                  const label = (el.getAttribute('aria-label') || el.getAttribute('aria-placeholder') || '').toLowerCase();
                  if (label.includes('search') || label.includes('بحث')) return false;
                  return true;
                });
                const captionBox = editables[editables.length - 1] || null;
                if (captionBox) {
                  captionBox.focus();
                  captionBox.click();
                  try {
                    document.execCommand('insertText', false, msgText);
                    captionBox.dispatchEvent(new InputEvent('input', { bubbles: true }));
                  } catch (e) {}
                  const currentCaption = (captionBox.innerText || captionBox.textContent || '').trim();
                  if (currentCaption.length > 0) {
                    captionFilled = true;
                  }
                }
              }

              return { readyToSend: true, captionFilled: captionFilled };
            })()`);

            if (previewState && previewState.readyToSend) {
              captionSent = !!previewState.captionFilled;
              await sleepMs(350);
              const clicked = await waWindow.webContents.executeJavaScript(`(() => {
                function isVisible(el) {
                  if (!el) return false;
                  const r = el.getBoundingClientRect();
                  return r.width > 0 && r.height > 0;
                }
                const footer = document.querySelector('footer');
                const sendSelectors = [
                  'div[role="button"][aria-label="Send"]',
                  'div[role="button"][aria-label="إرسال"]',
                  'button[aria-label="Send"]',
                  'button[aria-label="إرسال"]',
                  'span[data-icon="send"]',
                  'span[data-icon="wds-ic-send-filled"]'
                ];
                for (const sel of sendSelectors) {
                  const els = document.querySelectorAll(sel);
                  for (const el of els) {
                    const btn = el.closest('button, [role="button"]') || el;
                    if (isVisible(btn) && (!footer || !footer.contains(btn))) {
                      btn.click();
                      return true;
                    }
                  }
                }
                return false;
              })()`);
              if (clicked) {
                pdfSent = true;
                break;
              }
            }
          } catch (e) {}
        }

        if (!pdfSent) {
          return { success: false, error: 'لم تظهر نافذة إرسال ملف PDF في واتساب ويب' };
        }

        // انتظار بدء رفع الملف في واتساب ويب
        await sleepMs(1600);

        // 5. إذا كان هناك نص ولم يُرسل كـ Caption مع الملف، نرسله فوراً في نفس المحادثة كرسالة تكميلية
        if (rawMsg && !captionSent) {
          try {
            await waWindow.webContents.executeJavaScript(`(() => {
              const box = document.querySelector('div[contenteditable="true"][data-tab="10"]') ||
                          document.querySelector('footer div[contenteditable="true"]') ||
                          document.querySelector('div[data-testid="conversation-compose-box-input"]');
              if (box) {
                box.focus();
                document.execCommand('insertText', false, ${JSON.stringify(rawMsg)});
                box.dispatchEvent(new InputEvent('input', { bubbles: true }));
              }
            })()`);
            await sleepMs(450);
            await waWindow.webContents.executeJavaScript(`(() => {
              const sendBtn = document.querySelector('footer button[aria-label="Send"]') ||
                              document.querySelector('footer button[aria-label="إرسال"]') ||
                              document.querySelector('footer span[data-icon="send"]')?.closest('button') ||
                              document.querySelector('footer [data-testid="send"]');
              if (sendBtn) {
                sendBtn.click();
              } else {
                const box = document.querySelector('footer div[contenteditable="true"]');
                if (box) {
                  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
                }
              }
            })()`);
            await sleepMs(700);
          } catch (textFallbackErr) {
            console.log('WhatsApp text follow-up warning:', textFallbackErr.message);
          }
        }

        return { success: true, pdfSent: true, captionSent: captionSent };
      }

      // =====================================================================
      // مسار الإرسال النصي المعتاد (بدون مرفق PDF)
      // =====================================================================
      const targetUrl = `https://web.whatsapp.com/send?phone=${p}&text=${encodeURIComponent(rawMsg)}`;
      try {
        await waWindow.loadURL(targetUrl);
      } catch (loadErr) {
        console.log('WhatsApp loadURL warning:', loadErr.message);
      }

      // آلية الانتظار الذكي والفحص كل 500 ملي ثانية لمدة تصل إلى 20 ثانية (40 محاولة)
      const sendResult = await new Promise((resolve) => {
        let attempts = 0;
        const maxAttempts = 40; // 40 * 500ms = 20 ثانية
        let textInjected = false;

        const timer = setInterval(async () => {
          attempts++;
          if (!waWindow || waWindow.isDestroyed()) {
            clearInterval(timer);
            return resolve({ success: false, error: 'أغلقت نافذة الواتساب' });
          }

          try {
            const res = await waWindow.webContents.executeJavaScript(`(() => {
              function isVisible(el) {
                if (!el) return false;
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0;
              }

              // 1. لا ترجع خطأ "الرقم غير مسجل في واتساب" إلا إذا ظهرت نافذة واتساب الرسمية المنبثقة
              // التي تحتوي فعلياً على نص "Phone number shared via url is invalid" أو "رقم الهاتف الذي تمت مشاركته عبر الرابط غير صالح"
              // وتأكد أنها مرئية فعلياً
              const modals = document.querySelectorAll('div[data-animate-modal-popup="true"], [role="dialog"], [data-testid="popup-contents"]');
              for (const modal of modals) {
                if (isVisible(modal)) {
                  const modalText = (modal.innerText || modal.textContent || '');
                  const isInvalid = modalText.includes('Phone number shared via url is invalid') ||
                                    modalText.includes('Phone number shared via URL is invalid') ||
                                    modalText.includes('رقم الهاتف الذي تمت مشاركته عبر الرابط غير صالح') ||
                                    modalText.includes('رقم الهاتف المشار إليه عبر الرابط غير صحيح') ||
                                    modalText.includes('رقم الهاتف غير صالح');
                  if (isInvalid) {
                    const okBtn = modal.querySelector('button, [role="button"]');
                    if (okBtn) {
                      try { okBtn.click(); } catch(e) {}
                    }
                    return { error: 'INVALID_PHONE' };
                  }
                }
              }

              // 2. البحث عن حقل كتابة الرسالة الفعلي
              const composeBox = document.querySelector('div[contenteditable="true"][data-tab="10"]') ||
                                 document.querySelector('footer div[contenteditable="true"]') ||
                                 document.querySelector('div[data-testid="conversation-compose-box-input"]') ||
                                 document.querySelector('[data-tab="10"][contenteditable="true"]');

              // 3. البحث عن زر الإرسال بمختلف المحددات
              const sendBtn = document.querySelector('button[aria-label="Send"]') ||
                              document.querySelector('button[aria-label="إرسال"]') ||
                              document.querySelector('span[data-icon="send"]')?.closest('button') ||
                              document.querySelector('button span[data-icon="send"]')?.closest('button') ||
                              document.querySelector('[data-testid="send"]') ||
                              document.querySelector('button[data-tab="11"]');

              if (sendBtn && isVisible(sendBtn)) {
                sendBtn.click();
                return { sent: true, method: 'button' };
              }

              if (composeBox) {
                const curText = (composeBox.textContent || '').trim();
                if (curText.length > 0) {
                  const enterEvent = new KeyboardEvent('keydown', {
                    key: 'Enter',
                    code: 'Enter',
                    keyCode: 13,
                    which: 13,
                    bubbles: true,
                    cancelable: true
                  });
                  composeBox.dispatchEvent(enterEvent);
                  return { sent: true, method: 'enter' };
                }
                return { composeReady: true, empty: true };
              }

              return { waiting: true };
            })()`);

            if (res) {
              if (res.error === 'INVALID_PHONE') {
                clearInterval(timer);
                return resolve({ success: false, error: 'INVALID_PHONE' });
              }

              if (res.sent) {
                clearInterval(timer);
                setTimeout(() => resolve({ success: true }), 500);
                return;
              }

              // إذا ظهر حقل الإدخال وكان فارغاً، نقوم بحقن النص
              if (res.composeReady && res.empty && !textInjected) {
                textInjected = true;
                await waWindow.webContents.executeJavaScript(`(() => {
                  try {
                    const box = document.querySelector('div[contenteditable="true"][data-tab="10"]') ||
                                document.querySelector('footer div[contenteditable="true"]') ||
                                document.querySelector('div[data-testid="conversation-compose-box-input"]');
                    if (box) {
                      box.focus();
                      document.execCommand('insertText', false, ${JSON.stringify(rawMsg)});
                      box.dispatchEvent(new InputEvent('input', { bubbles: true }));
                    }
                  } catch(e) {}
                })()`);
              }
            }

            if (attempts >= maxAttempts) {
              clearInterval(timer);
              // محاولة أخيرة قبل إنهاء المهلة
              try {
                await waWindow.webContents.executeJavaScript(`(() => {
                  const sendBtn = document.querySelector('button[aria-label="Send"], button[aria-label="إرسال"], span[data-icon="send"]');
                  if (sendBtn) {
                    const btn = sendBtn.closest('button') || sendBtn;
                    btn.click();
                  }
                })()`);
              } catch(e) {}
              return resolve({ success: true, opened: true });
            }
          } catch (e) {}
        }, 500);
      });

      return sendResult;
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

  app.on('before-quit', () => {
    if (!isInstallingUpdate) {
      cleanupAndForceQuit();
    }
  });

  app.on('window-all-closed', () => {
    if (!isInstallingUpdate) {
      cleanupAndForceQuit();
    }
  });
}
