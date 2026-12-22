/**
 * ============================================================================
 * License Guard System (Katateeb System - نظام الترخيص والتفعيل والتمديد لبرنامج كتاتيب)
 * اسم البرنامج المستقل: katateeb
 * المفتاح السري المستقل لبرنامج كتاتيب: ALTHAWWAB_KATATEEB_2026_PRO
 * منفصل تماماً عن برنامج لجان وبرنامج الدرجات وبنفس آلية التوليد والتمديد (EXT5)
 * ============================================================================
 */

(function () {
  'use strict';

  // 1. الثوابت وإعدادات التشفير المستقلة لبرنامج كتاتيب (katateeb)
  const PROGRAM_NAME = 'katateeb';
  const PROGRAM_SALT = 'ALTHAWWAB_KATATEEB_2026_PRO';
  const SECRET_SALT = PROGRAM_SALT;
  const TRIAL_DURATION_MS = 5 * 24 * 60 * 60 * 1000; // 5 أيام تجريبية
  const EXTENSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000; // 5 أيام للتمديد
  const LICENSE_FILE_NAME = '.katateeb_license.dat';
  const WHATSAPP_PHONE = '0538783381';

  function getNodeModule(moduleName) {
    try {
      if (typeof require !== 'undefined') {
        return require(moduleName);
      } else if (typeof window !== 'undefined' && window.require) {
        return window.require(moduleName);
      }
    } catch (e) {}
    return null;
  }

  const os = getNodeModule('os');
  const crypto = getNodeModule('crypto');
  const fs = getNodeModule('fs');
  const path = getNodeModule('path');
  const electron = getNodeModule('electron');

  function sha256Hex(str) {
    if (crypto && crypto.createHash) {
      return crypto.createHash('sha256').update(str, 'utf8').digest('hex').toUpperCase();
    }
    return fallbackSha256(str).toUpperCase();
  }

  function fallbackSha256(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let lengthProperty = 'length';
    let i, j;
    let result = '';
    const words = [];
    const asciiBitLength = ascii[lengthProperty] * 8;
    let hash = [];
    let k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 300; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while ((ascii[lengthProperty] % 64) - 56) ascii += '\x00';
    for (i = 0; i < ascii[lengthProperty]; i++) {
      j = ascii.charCodeAt(i);
      if (j >> 8) return;
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words[lengthProperty]] = (asciiBitLength / maxWord) | 0;
    words[words[lengthProperty]] = asciiBitLength;
    for (j = 0; j < words[lengthProperty];) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash;
      hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  // 2. استخراج بصمة الجهاز المستقلة لبرنامج كتاتيب (KTB-XXXX-XXXX)
  function extractRawHardwareFingerprint() {
    try {
      if (!os) {
        let fallbackId = localStorage.getItem('katateeb_dev_id');
        if (!fallbackId) {
          fallbackId = 'KTB-' + Math.random().toString(36).substring(2, 6).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();
          localStorage.setItem('katateeb_dev_id', fallbackId);
        }
        return fallbackId;
      }

      const hostname = (os.hostname() || 'HOSTNAME').trim();
      const cpus = os.cpus();
      const cpuModel = (cpus && cpus.length > 0 && cpus[0].model ? cpus[0].model : 'GENERIC_CPU').trim();

      let mac = '';
      const networkInterfaces = os.networkInterfaces() || {};
      for (const name of Object.keys(networkInterfaces)) {
        const ifaces = networkInterfaces[name];
        if (Array.isArray(ifaces)) {
          for (const iface of ifaces) {
            if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
              mac = iface.mac.toLowerCase();
              break;
            }
          }
        }
        if (mac) break;
      }
      if (!mac) mac = '00:11:22:33:44:55';

      const raw = `KATATEEB#${hostname}#${cpuModel}#${mac}`;
      const hash = sha256Hex(raw);
      const part1 = hash.substring(0, 4);
      const part2 = hash.substring(4, 8);
      return `KTB-${part1}-${part2}`;
    } catch (err) {
      console.error('[KatateebLicenseGuard] Error extracting hardware fingerprint:', err);
      return 'KTB-7419-33BC';
    }
  }

  let currentDeviceId = localStorage.getItem('katateeb_dev_id') || extractRawHardwareFingerprint();
  if (currentDeviceId) {
    localStorage.setItem('katateeb_dev_id', currentDeviceId);
  }

  // 3. معادلة التحقق من كود التفعيل الدائم (10 خانات)
  function calculateCorrectCode(deviceId) {
    try {
      return sha256Hex(deviceId + PROGRAM_SALT).substring(0, 10).toUpperCase();
    } catch (e) {
      return '';
    }
  }

  function isValidActivationCode(code) {
    if (!code || typeof code !== 'string') return false;
    const clean = code.trim().toUpperCase();
    return clean === calculateCorrectCode(currentDeviceId);
  }

  // 4. معادلة التحقق من كود التمديد (5 أيام إضافية - EXT5-XXXXXXXX)
  function calculateExtensionCode(deviceId) {
    try {
      const hash = sha256Hex(deviceId + PROGRAM_SALT + '_EXT5').toUpperCase();
      return 'EXT5-' + hash.substring(0, 8);
    } catch (e) {
      return '';
    }
  }

  function getUsedExtCodes() {
    try {
      const raw = localStorage.getItem('katateeb_used_ext_codes');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveUsedExtCode(code) {
    try {
      const list = getUsedExtCodes();
      if (!list.includes(code)) {
        list.push(code);
        localStorage.setItem('katateeb_used_ext_codes', JSON.stringify(list));
      }
      const disk = readDiskState() || {};
      disk.used_ext_codes = list;
      writeDiskState(disk);
      saveToIndexedDB({ used_ext_codes: list });
    } catch (e) {}
  }

  // 5. التخزين في ملف القرص المخفي ومجلد البيانات المستقل Katateeb_Data
  function getUserDataDirectory() {
    try {
      if (electron && electron.ipcRenderer) {
        const syncPath = electron.ipcRenderer.sendSync('license-get-user-data-sync');
        if (syncPath && typeof syncPath === 'string') return syncPath;
      }
    } catch (e) {}

    try {
      if (path && fs) {
        const appDir = path.join(process.cwd(), 'Katateeb_Data');
        if (fs.existsSync(appDir)) return appDir;
      }
    } catch (e) {}

    try {
      if (process.env.APPDATA) return path.join(process.env.APPDATA, 'Katateeb_Data');
      if (os && os.homedir) return path.join(os.homedir(), '.katateeb');
    } catch (e) {}

    return '';
  }

  function getLicenseFilePath() {
    const dir = getUserDataDirectory();
    if (dir && path) {
      return path.join(dir, LICENSE_FILE_NAME);
    }
    return '';
  }

  function readDiskState() {
    try {
      if (!fs) return null;
      const filePath = getLicenseFilePath();
      if (filePath && fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(content);
      }
    } catch (e) {}
    return null;
  }

  function writeDiskState(state) {
    try {
      if (!fs || !path) return;
      const filePath = getLicenseFilePath();
      if (!filePath) return;
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
      if (process.platform === 'win32') {
        try {
          const cp = getNodeModule('child_process');
          if (cp) cp.exec(`attrib +h "${filePath}"`, () => {});
        } catch (e) {}
      }
    } catch (e) {}
  }

  // 6. التخزين المحلي في localStorage (مفاتيح مستقلة لبرنامج كتاتيب)
  function readLocalStorageState() {
    try {
      const firstRun = localStorage.getItem('katateeb_first_run');
      const lastSeen = localStorage.getItem('katateeb_last_seen');
      const trialEnd = localStorage.getItem('katateeb_trial_end');
      const activated = localStorage.getItem('katateeb_activated') === 'true';
      const key = localStorage.getItem('katateeb_license_key') || '';
      return {
        katateeb_first_run: firstRun ? parseInt(firstRun, 10) : null,
        katateeb_last_seen: lastSeen ? parseInt(lastSeen, 10) : null,
        katateeb_trial_end: trialEnd ? parseInt(trialEnd, 10) : null,
        katateeb_activated: activated,
        katateeb_license_key: key
      };
    } catch (e) {
      return null;
    }
  }

  function writeLocalStorageState(state) {
    try {
      if (state.katateeb_first_run !== null && state.katateeb_first_run !== undefined) {
        localStorage.setItem('katateeb_first_run', String(state.katateeb_first_run));
      }
      if (state.katateeb_last_seen !== null && state.katateeb_last_seen !== undefined) {
        localStorage.setItem('katateeb_last_seen', String(state.katateeb_last_seen));
      }
      if (state.katateeb_trial_end !== null && state.katateeb_trial_end !== undefined) {
        localStorage.setItem('katateeb_trial_end', String(state.katateeb_trial_end));
      }
      localStorage.setItem('katateeb_activated', state.katateeb_activated ? 'true' : 'false');
      if (state.katateeb_license_key) {
        localStorage.setItem('katateeb_license_key', state.katateeb_license_key);
      }
    } catch (e) {}
  }

  // 7. التخزين الأساسي داخل IndexedDB (KatateebDB / systemStore)
  let cachedIdbState = null;

  function initIDB() {
    return new Promise(function (resolve) {
      if (typeof window === 'undefined' || !window.indexedDB) return resolve(null);
      var req = window.indexedDB.open('KatateebDB', 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('systemStore')) {
          db.createObjectStore('systemStore');
        }
      };
      req.onsuccess = function (e) { resolve(e.target.result); };
      req.onerror = function () { resolve(null); };
    });
  }

  async function getFromIndexedDB() {
    try {
      var db = await initIDB();
      if (!db) return null;
      return new Promise(function (resolve) {
        var tx = db.transaction('systemStore', 'readonly');
        var store = tx.objectStore('systemStore');
        var req = store.get('katateebLicenseState');
        req.onsuccess = function () {
          cachedIdbState = req.result || null;
          if (cachedIdbState && cachedIdbState.deviceId) {
            currentDeviceId = cachedIdbState.deviceId;
            localStorage.setItem('katateeb_dev_id', currentDeviceId);
          }
          resolve(cachedIdbState);
        };
        req.onerror = function () { resolve(null); };
      });
    } catch (e) {
      return null;
    }
  }

  async function saveToIndexedDB(data) {
    try {
      var db = await initIDB();
      if (!db) return;
      var existing = (await getFromIndexedDB()) || {};
      var merged = Object.assign({}, existing, data, { deviceId: currentDeviceId });
      cachedIdbState = merged;
      return new Promise(function (resolve) {
        var tx = db.transaction('systemStore', 'readwrite');
        var store = tx.objectStore('systemStore');
        var req = store.put(merged, 'katateebLicenseState');
        req.onsuccess = function () { resolve(); };
        req.onerror = function () { resolve(); };
      });
    } catch (e) {}
  }

  // 8. حساب تاريخ انتهاء التجربة
  function resolveCurrentExpiry(disk, local, idb, now) {
    disk = disk || {};
    local = local || {};
    idb = idb || {};
    const savedEnd = Math.max(
      disk.katateeb_trial_end || 0,
      local.katateeb_trial_end || 0,
      idb.katateeb_trial_end || 0
    );
    if (savedEnd && !isNaN(savedEnd) && savedEnd > 0) {
      return savedEnd;
    }
    const runs = [disk.katateeb_first_run, local.katateeb_first_run, idb.katateeb_first_run].filter(x => x && !isNaN(x) && x > 0);
    const firstRun = runs.length > 0 ? Math.min(...runs) : now;
    return firstRun + TRIAL_DURATION_MS;
  }

  // 9. محرك تقييم حالة الترخيص ومكافحة التلاعب بالوقت (مستقل لبرنامج كتاتيب)
  function evaluateLicenseState() {
    const disk = readDiskState() || {};
    const local = readLocalStorageState() || {};
    const idb = cachedIdbState || {};

    const isDiskActivated = disk.katateeb_activated === true && isValidActivationCode(disk.katateeb_license_key);
    const isLocalActivated = local.katateeb_activated === true && isValidActivationCode(local.katateeb_license_key);
    const isIdbActivated = idb.katateeb_activated === true && isValidActivationCode(idb.katateeb_license_key);

    if (isDiskActivated || isLocalActivated || isIdbActivated) {
      const validKey = (isDiskActivated ? disk.katateeb_license_key : '') || (isLocalActivated ? local.katateeb_license_key : '') || idb.katateeb_license_key;
      const syncedState = {
        program: PROGRAM_NAME,
        deviceId: currentDeviceId,
        katateeb_first_run: disk.katateeb_first_run || local.katateeb_first_run || idb.katateeb_first_run || Date.now(),
        katateeb_trial_end: disk.katateeb_trial_end || local.katateeb_trial_end || idb.katateeb_trial_end || (Date.now() + 3153600000000),
        katateeb_last_seen: Date.now(),
        katateeb_activated: true,
        katateeb_license_key: validKey
      };
      writeDiskState(syncedState);
      writeLocalStorageState(syncedState);
      saveToIndexedDB(syncedState);
      return {
        status: 'ACTIVATED',
        isActivated: true,
        isLocked: false,
        daysRemaining: 0,
        deviceId: currentDeviceId
      };
    }

    const now = Date.now();
    const runs = [disk.katateeb_first_run, local.katateeb_first_run, idb.katateeb_first_run].filter(x => x && !isNaN(x) && x > 0);
    const firstRun = runs.length > 0 ? Math.min(...runs) : now;

    const seens = [disk.katateeb_last_seen, local.katateeb_last_seen, idb.katateeb_last_seen].filter(x => x && !isNaN(x) && x > 0);
    const lastSeen = seens.length > 0 ? Math.max(...seens) : now;

    const trialEnd = resolveCurrentExpiry(disk, local, idb, now);

    if (now < lastSeen - 1000) {
      return {
        status: 'TAMPERED',
        isActivated: false,
        isLocked: true,
        reason: 'clock_tamper',
        daysRemaining: 0,
        deviceId: currentDeviceId
      };
    }

    if (now >= trialEnd) {
      return {
        status: 'EXPIRED',
        isActivated: false,
        isLocked: true,
        reason: 'trial_expired',
        daysRemaining: 0,
        deviceId: currentDeviceId
      };
    }

    const updatedState = {
      program: PROGRAM_NAME,
      deviceId: currentDeviceId,
      katateeb_first_run: firstRun,
      katateeb_trial_end: trialEnd,
      katateeb_last_seen: now,
      katateeb_activated: false,
      katateeb_license_key: ''
    };
    writeDiskState(updatedState);
    writeLocalStorageState(updatedState);
    saveToIndexedDB(updatedState);

    const remainingMs = trialEnd - now;
    const daysRemaining = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));

    return {
      status: 'TRIAL',
      isActivated: false,
      isLocked: false,
      daysRemaining: daysRemaining,
      deviceId: currentDeviceId
    };
  }

  // 10. دالة التفعيل والتمديد الموحدة لبرنامج كتاتيب
  function activateSoftware(enteredCode) {
    if (!enteredCode) {
      return { success: false, message: 'يرجى إدخال كود التفعيل أو كود التمديد.' };
    }
    const clean = enteredCode.trim().toUpperCase();

    if (clean.startsWith('EXT5-')) {
      const expectedExtCode = calculateExtensionCode(currentDeviceId);
      if (clean !== expectedExtCode) {
        return { success: false, message: 'كود التمديد غير صحيح! يرجى التحقق من أنه مخصص لبرنامج كتاتيب والتواصل مع المطور.' };
      }

      const usedCodes = getUsedExtCodes();
      if (usedCodes.includes(clean)) {
        return { success: false, message: 'تم استخدام كود التمديد هذا مسبقاً على هذا الجهاز!' };
      }

      saveUsedExtCode(clean);

      const now = Date.now();
      const disk = readDiskState() || {};
      const local = readLocalStorageState() || {};
      const idb = cachedIdbState || {};
      const currentExpiry = resolveCurrentExpiry(disk, local, idb, now);
      const baseTime = (now > currentExpiry) ? now : currentExpiry;
      const newExpiry = baseTime + EXTENSION_DURATION_MS;

      const state = {
        program: PROGRAM_NAME,
        deviceId: currentDeviceId,
        katateeb_first_run: newExpiry - TRIAL_DURATION_MS,
        katateeb_trial_end: newExpiry,
        katateeb_last_seen: now,
        katateeb_activated: false,
        katateeb_license_key: ''
      };
      writeDiskState(state);
      writeLocalStorageState(state);
      saveToIndexedDB(state);
      cachedIdbState = Object.assign({}, cachedIdbState, state);

      updateUI();
      closeOverlay();
      return { success: true, message: 'تم تمديد الفترة التجريبية لبرنامج كتاتيب بنجاح لمدة 5 أيام إضافية!' };
    }

    if (!isValidActivationCode(clean)) {
      return { success: false, message: 'كود التفعيل غير صحيح! يرجى التحقق من أنه مخصص لبرنامج كتاتيب والتواصل مع المطور عبر واتساب (0538783381).' };
    }

    const state = {
      program: PROGRAM_NAME,
      deviceId: currentDeviceId,
      katateeb_first_run: Date.now(),
      katateeb_trial_end: Date.now() + 3153600000000,
      katateeb_last_seen: Date.now(),
      katateeb_activated: true,
      katateeb_license_key: clean
    };
    writeDiskState(state);
    writeLocalStorageState(state);
    saveToIndexedDB(state);
    cachedIdbState = Object.assign({}, cachedIdbState, state);

    updateUI();
    closeOverlay();
    return { success: true, message: 'تم تفعيل النسخة الدائمة لبرنامج كتاتيب لحلقات التحفيظ بنجاح مدى الحياة!' };
  }

  // 11. شارة الشريط العلوي
  function renderHeaderBadge(licenseState) {
    const container = document.getElementById('licenseHeaderBadgeContainer');
    if (!container) return;

    if (licenseState.isActivated) {
      container.innerHTML = `
        <div id="licenseBadgeBtn"
             onclick="window.LicenseGuard.openActivationModal(true)"
             style="cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 9999px; font-size: 11px; font-weight: 800; background: linear-gradient(135deg, #ecfdf5, #d1fae5); color: #065f46; border: 1.5px solid #10b981; box-shadow: 0 2px 6px rgba(16, 185, 129, 0.2); user-select: none;"
             title="البرنامج مفعل مدى الحياة - انقر لعرض التفاصيل">
          <span>✅</span>
          <span>نسخة كتاتيب مفعلة</span>
        </div>
      `;
    } else if (licenseState.isLocked) {
      container.innerHTML = `
        <div id="licenseBadgeBtn"
             onclick="window.LicenseGuard.openActivationModal(false)"
             style="cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 9999px; font-size: 11px; font-weight: 800; background: linear-gradient(135deg, #fef2f2, #fee2e2); color: #b91c1c; border: 1.5px solid #ef4444; user-select: none;"
             title="انتهت الفترة التجريبية - انقر للتفعيل أو التمديد">
          <span>🔒</span>
          <span>انتهت الفترة التجريبية</span>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div id="licenseBadgeBtn"
             onclick="window.LicenseGuard.openActivationModal(true)"
             style="cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 9999px; font-size: 11px; font-weight: 800; background: linear-gradient(135deg, #fffbeb, #fef3c7); color: #92400e; border: 1.5px solid #f59e0b; user-select: none;"
             title="انقر لتفعيل النسخة الدائمة أو التمديد فوراً">
          <span>⏳</span>
          <span>فترة تجريبية: متبقي ${licenseState.daysRemaining} أيام</span>
        </div>
      `;
    }
  }

  // 12. نافذة التفعيل بهوية كتاتيب (زمردي وذهبي)
  const OVERLAY_ID = 'katateeb-license-guard-overlay';

  function buildOverlayHTML(isEarlyActivation, deviceId) {
    const isLockedMode = !isEarlyActivation;
    const closeHeaderBtnHTML = !isLockedMode ? `
      <button type="button"
              onclick="window.LicenseGuard.closeActivationModal()"
              style="flex-shrink: 0; height: 34px; padding: 0 12px; border-radius: 999px; border: 1.5px solid rgba(255,255,255,0.45); background: rgba(255,255,255,0.16); color: #ffffff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-size: 13px; font-weight: 800; cursor: pointer;"
              title="إغلاق نافذة التفعيل والعودة للبرنامج">
        <span>✕</span>
        <span>إغلاق</span>
      </button>
    ` : '';

    const defaultRequestMessage = `السلام عليكم، أرغب في تفعيل برنامج كتاتيب لحلقات التحفيظ (katateeb)، رمز جهازي هو: ${deviceId}`;
    const introPromptText = isLockedMode
      ? 'انتهت الفترة التجريبية المجانية (5 أيام). للاستمرار في استخدام برنامج كتاتيب لإدارة حلقات التحفيظ والمزامنة السحابية، يسعدنا تواصلكم مع مطور البرنامج عبر واتساب وتزويده برمز الجهاز الموضح أدناه:'
      : 'يمكنك تفعيل النسخة الدائمة لبرنامج كتاتيب أو إدخال كود التمديد (5 أيام إضافية) في أي وقت عبر رمز الجهاز الموضح أدناه، أو إغلاق هذه النافذة والعودة للعمل.';

    return `
      <div id="${OVERLAY_ID}"
           data-id="app-lock-screen"
           onclick="if(event.target === this) window.LicenseGuard.closeActivationModal()"
           style="position: fixed; inset: 0; z-index: 999999 !important; background: rgba(6, 40, 31, 0.85); backdrop-filter: blur(10px); display: flex; align-items: center; justify-content: center; padding: 14px; font-family: 'Tajawal', Tahoma, sans-serif; direction: rtl; box-sizing: border-box;">

        <div style="position: relative; background: #ffffff; width: 100%; max-width: 570px; max-height: 92vh; border-radius: 18px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.45); border: 1px solid #d1fae5; overflow: hidden; display: flex; flex-direction: column;">

          <div style="flex-shrink: 0; background: linear-gradient(135deg, #064e3b, #047857); padding: 14px 18px; color: #ffffff; display: flex; align-items: center; justify-content: space-between; gap: 12px;">
            <div style="display: flex; align-items: center; gap: 11px; text-align: right;">
              <div style="width: 44px; height: 44px; flex-shrink: 0; background: rgba(251, 191, 36, 0.2); border: 1px solid rgba(251, 191, 36, 0.5); border-radius: 13px; display: flex; align-items: center; justify-content: center; font-size: 21px;">
                ${isLockedMode ? '🔒' : '📖'}
              </div>
              <div>
                <h3 style="font-size: 17px; font-weight: 800; margin: 0 0 2px; color: #ffffff;">
                  ${isLockedMode ? 'انتهاء الفترة التجريبية للبرنامج' : 'تفعيل النسخة الدائمة — برنامج كتاتيب'}
                </h3>
                <span style="font-size: 11.5px; color: #fde68a; font-weight: 600;">
                  نظام كتاتيب لإدارة حلقات تحفيظ القرآن الكريم (katateeb)
                </span>
              </div>
            </div>
            ${closeHeaderBtnHTML}
          </div>

          <div style="flex-shrink: 0; background: linear-gradient(135deg, #92400e 0%, #b45309 50%, #d97706 100%); color: #ffffff; padding: 7px 14px; text-align: center; font-weight: 800; font-size: 12.5px; display: flex; align-items: center; justify-content: center; gap: 7px;">
            <i class="fas fa-crown" style="color: #fef08a; font-size: 14px;"></i>
            <span>تفعيل دائم مدى الحياة — تواصل مع المطور للحصول على كود التفعيل الخاص بجهازك</span>
          </div>

          <div style="flex: 1; min-height: 0; padding: 14px 18px; display: flex; flex-direction: column; gap: 11px; overflow-y: auto;">

            <div style="background: #f6faf7; border: 1px solid #d1fae5; border-right: 4px solid #047857; border-radius: 10px; padding: 10px 14px; font-size: 12.5px; line-height: 1.7; color: #1f2937; text-align: justify;">
              ${introPromptText}
            </div>

            <div style="background: rgba(16, 185, 129, 0.1); border: 1.5px solid #10b981; border-radius: 10px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; text-align: right;">
              <div style="display: flex; align-items: flex-start; gap: 8px; color: #065f46; font-size: 12px; line-height: 1.6; font-weight: 600; flex: 1; min-width: 220px;">
                <i class="fab fa-whatsapp" style="color: #10b981; font-size: 19px; flex-shrink: 0; margin-top: 2px;"></i>
                <div>
                  <strong style="color: #047857; font-size: 12.5px;">سداد الرسوم والتفعيل الفوري:</strong>
                  بعد التحويل أرسل رسالة واتساب على <strong>${WHATSAPP_PHONE}</strong> مع رمز الجهاز.
                </div>
              </div>
              <button type="button"
                      onclick="window.LicenseGuard.openWhatsAppContact()"
                      style="padding: 6px 12px; font-size: 11.5px; font-weight: 800; background: #25d366; color: #ffffff; border: none; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
                <i class="fab fa-whatsapp" style="font-size: 14px;"></i> واتساب المطور
              </button>
            </div>

            <div style="background: linear-gradient(135deg, #064e3b 0%, #022c22 100%); color: #ffffff; border-radius: 12px; padding: 12px 14px; border: 1px solid #065f46; text-align: right;">
              <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255, 255, 255, 0.15); padding-bottom: 6px; margin-bottom: 8px;">
                <div style="display: flex; align-items: center; gap: 6px; font-weight: 800; font-size: 12px; color: #fcd34d;">
                  <i class="fas fa-university" style="font-size: 13px;"></i>
                  <span>بيانات التحويل البنكي - مصرف الراجحي</span>
                </div>
                <span style="font-size: 10px; background: rgba(251, 191, 36, 0.2); color: #fde68a; padding: 2px 8px; border-radius: 6px; font-weight: 700;">حساب معتمد</span>
              </div>

              <div style="margin-bottom: 6px; background: rgba(255, 255, 255, 0.07); padding: 7px 10px; border-radius: 8px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                <div>
                  <div style="font-size: 10px; color: #a7f3d0; font-weight: 600;">رقم الحساب:</div>
                  <div style="font-family: monospace; font-size: 13.5px; font-weight: 800; letter-spacing: 1px; color: #ffffff;">372000010006080092153</div>
                </div>
                <button type="button"
                        onclick="window.LicenseGuard.copyBankValue('372000010006080092153', this, 'نسخ الحساب')"
                        style="background: rgba(255, 255, 255, 0.14); color: #ffffff; border: 1px solid rgba(255, 255, 255, 0.25); font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 6px; cursor: pointer;">
                  📋 نسخ الحساب
                </button>
              </div>

              <div style="background: rgba(255, 255, 255, 0.07); padding: 7px 10px; border-radius: 8px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                <div>
                  <div style="font-size: 10px; color: #a7f3d0; font-weight: 600;">رقم الآيبان الدولي (IBAN):</div>
                  <div style="font-family: monospace; font-size: 12.5px; font-weight: 800; letter-spacing: 1px; color: #fcd34d;">SA8580000372608010092153</div>
                </div>
                <button type="button"
                        onclick="window.LicenseGuard.copyBankValue('SA8580000372608010092153', this, 'نسخ الآيبان')"
                        style="background: rgba(255, 255, 255, 0.14); color: #ffffff; border: 1px solid rgba(255, 255, 255, 0.25); font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 6px; cursor: pointer;">
                  📋 نسخ الآيبان
                </button>
              </div>
            </div>

            <div style="background: #f0fdf4; border: 1.5px dashed #34d399; border-radius: 12px; padding: 11px 12px; text-align: center;">
              <div style="font-size: 11px; font-weight: 700; color: #065f46; margin-bottom: 4px;">
                رمز جهازك الفريد لبرنامج كتاتيب (Device ID):
              </div>
              <div id="licenseDeviceIdDisplay" style="font-family: monospace; font-size: 20px; font-weight: 900; letter-spacing: 2px; color: #022c22; margin-bottom: 9px;">
                ${deviceId}
              </div>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <button type="button"
                        id="btnCopyDeviceId"
                        onclick="window.LicenseGuard.copyDeviceId('${deviceId}', this)"
                        style="padding: 8px 10px; border-radius: 9px; background: #ffffff; border: 1.5px solid #a7f3d0; color: #065f46; font-size: 12px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;">
                  <span>📋</span>
                  <span id="txtCopyDev">نسخ رمز الجهاز</span>
                </button>

                <button type="button"
                        id="btnCopyMessage"
                        onclick="window.LicenseGuard.copyRequestMessage(\`${defaultRequestMessage}\`, this)"
                        style="padding: 8px 10px; border-radius: 9px; background: #ffffff; border: 1.5px solid #a7f3d0; color: #065f46; font-size: 12px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;">
                  <span>💬</span>
                  <span id="txtCopyMsg">نسخ رسالة طلب التفعيل</span>
                </button>
              </div>
            </div>

            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 11px 12px;">
              <label for="licenseKeyInput" style="display: block; font-size: 12px; font-weight: 700; color: #064e3b; margin-bottom: 6px;">
                <i class="fas fa-shield-alt" style="color: #047857;"></i> أدخل كود التفعيل الدائم أو كود التمديد (EXT5-...):
              </label>
              <div style="display: flex; gap: 8px;">
                <input type="text"
                       id="licenseKeyInput"
                       maxlength="25"
                       placeholder="مثال: XXXXXXXXXX أو EXT5-XXXXXXXX"
                       style="flex: 1; padding: 10px 12px; border-radius: 9px; border: 1.5px solid #cbd5e1; font-family: monospace; font-size: 13.5px; font-weight: 800; text-align: center; text-transform: uppercase; color: #0f172a; outline: none;"
                       onkeypress="if(event.key === 'Enter') window.LicenseGuard.submitActivation()" />
                <button type="button"
                        onclick="window.LicenseGuard.submitActivation()"
                        style="padding: 10px 16px; border-radius: 9px; background: linear-gradient(135deg, #065f46, #047857); color: #ffffff; border: none; font-size: 13px; font-weight: 800; cursor: pointer; white-space: nowrap;">
                  تأكيد وتفعيل
                </button>
              </div>
            </div>

            <div id="licenseFeedbackMsg" style="display: none; font-size: 12px; font-weight: 700; padding: 8px 12px; border-radius: 8px; text-align: center;"></div>

          </div>

          <div style="flex-shrink: 0; background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 10px 18px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
            <span style="font-size: 11px; color: #64748b; font-weight: 600;">
              برنامج كتاتيب (katateeb) — واتساب الدعم: ${WHATSAPP_PHONE}
            </span>
            ${!isLockedMode ? `
            <button type="button"
                    onclick="window.LicenseGuard.closeActivationModal()"
                    style="padding: 7px 16px; border-radius: 8px; background: #e2e8f0; border: 1px solid #cbd5e1; color: #0f172a; font-size: 12px; font-weight: 800; cursor: pointer;">
              إغلاق والعودة للبرنامج
            </button>
            ` : ''}
          </div>

        </div>
      </div>
    `;
  }

  function handleOverlayEscKey(ev) {
    if (ev.key === 'Escape') {
      if (window.LicenseGuard && typeof window.LicenseGuard.closeActivationModal === 'function') {
        window.LicenseGuard.closeActivationModal();
      }
    }
  }

  function showOverlay(isEarlyActivation) {
    let existing = document.getElementById(OVERLAY_ID);
    if (existing) existing.remove();
    const html = buildOverlayHTML(isEarlyActivation, currentDeviceId);
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html.trim();
    document.body.appendChild(wrapper.firstChild);
    document.addEventListener('keydown', handleOverlayEscKey);
    setTimeout(() => {
      const input = document.getElementById('licenseKeyInput');
      if (input) input.focus();
    }, 100);
  }

  function closeOverlay() {
    document.removeEventListener('keydown', handleOverlayEscKey);
    const existing = document.getElementById(OVERLAY_ID);
    if (existing) existing.remove();
  }

  function copyTextToClipboard(text, btnElement, feedbackSpanId) {
    function indicateSuccess() {
      const span = document.getElementById(feedbackSpanId);
      const originalText = span ? span.innerText : '';
      if (span) span.innerText = 'تم النسخ بنجاح! ✓';
      if (btnElement) {
        btnElement.style.background = '#ecfdf5';
        btnElement.style.borderColor = '#10b981';
      }
      setTimeout(() => {
        if (span) span.innerText = originalText;
        if (btnElement) {
          btnElement.style.background = '#ffffff';
          btnElement.style.borderColor = '#a7f3d0';
        }
      }, 2000);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(indicateSuccess).catch(() => fallbackCopy(text, indicateSuccess));
    } else {
      fallbackCopy(text, indicateSuccess);
    }
  }

  function fallbackCopy(text, onSuccess) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      if (typeof onSuccess === 'function') onSuccess();
    } catch (e) {}
  }

  let globalLicenseState = null;

  function updateUI() {
    globalLicenseState = evaluateLicenseState();
    renderHeaderBadge(globalLicenseState);

    if (typeof window.updateSubscriptionUI === 'function') {
      try { window.updateSubscriptionUI(); } catch (e) {}
    }

    const lockScreen = document.getElementById('lock-screen');
    const termsScreen = document.getElementById('terms-screen');
    const isTermsOpen = termsScreen && !termsScreen.classList.contains('hidden');
    const isLockOpen = lockScreen && !lockScreen.classList.contains('hidden');

    if (globalLicenseState.isLocked && !isTermsOpen && !isLockOpen) {
      showOverlay(false);
    }
  }

  window.LicenseGuard = {
    getProgramName: () => PROGRAM_NAME,
    getDeviceId: () => currentDeviceId,
    getProgramSalt: () => PROGRAM_SALT,
    getState: () => globalLicenseState,
    evaluate: evaluateLicenseState,
    activate: activateSoftware,
    calculateExtensionCode: () => calculateExtensionCode(currentDeviceId),
    getUsedExtCodes: getUsedExtCodes,
    openActivationModal: (isEarly) => { showOverlay(isEarly); },
    closeActivationModal: () => {
      if (globalLicenseState && globalLicenseState.isLocked) return;
      closeOverlay();
    },
    copyDeviceId: (deviceId, btn) => { copyTextToClipboard(deviceId, btn, 'txtCopyDev'); },
    copyRequestMessage: (msg, btn) => { copyTextToClipboard(msg, btn, 'txtCopyMsg'); },
    copyBankValue: (text, btnElement) => {
      function indicate() {
        if (!btnElement) return;
        const origHtml = btnElement.innerHTML;
        btnElement.innerHTML = '✓ تم النسخ!';
        btnElement.style.background = '#ecfdf5';
        btnElement.style.color = '#065f46';
        setTimeout(() => {
          btnElement.innerHTML = origHtml;
          btnElement.style.background = 'rgba(255, 255, 255, 0.14)';
          btnElement.style.color = '#ffffff';
        }, 2000);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(indicate).catch(() => fallbackCopy(text, indicate));
      } else {
        fallbackCopy(text, indicate);
      }
    },
    openWhatsAppContact: (customMsg) => {
      const msg = customMsg || `السلام عليكم، أرغب في تفعيل برنامج كتاتيب لحلقات التحفيظ (katateeb)، رمز جهازي هو: ${currentDeviceId}`;
      const url = `https://wa.me/966${WHATSAPP_PHONE.replace(/^0/, '')}?text=${encodeURIComponent(msg)}`;
      try {
        if (electron && electron.shell && electron.shell.openExternal) {
          electron.shell.openExternal(url);
          return;
        }
      } catch (e) {}
      window.open(url, '_blank');
    },
    submitActivation: (codeToSubmit) => {
      const permInput = document.getElementById('licenseKeyInput');
      const feedback = document.getElementById('licenseFeedbackMsg');
      const code = (codeToSubmit || (permInput ? permInput.value : '')).trim().toUpperCase();

      if (!code) {
        if (feedback) {
          feedback.style.display = 'block';
          feedback.style.background = '#fef2f2';
          feedback.style.color = '#991b1b';
          feedback.style.border = '1px solid #fecaca';
          feedback.innerText = 'يرجى إدخال الكود أولاً!';
        }
        return { success: false };
      }

      const res = activateSoftware(code);
      if (feedback) {
        feedback.style.display = 'block';
        if (res.success) {
          feedback.style.background = '#ecfdf5';
          feedback.style.color = '#065f46';
          feedback.style.border = '1px solid #a7f3d0';
          feedback.innerText = res.message;
        } else {
          feedback.style.background = '#fef2f2';
          feedback.style.color = '#991b1b';
          feedback.style.border = '1px solid #fecaca';
          feedback.innerText = res.message;
        }
      }
      if (res.success) {
        if (typeof window.saveKatateebData === 'function') {
          try { window.saveKatateebData(); } catch (e) {}
        }
        setTimeout(() => closeOverlay(), 1500);
      }
      return res;
    }
  };

  async function onReady() {
    await getFromIndexedDB();
    updateUI();
    setInterval(() => updateUI(), 60000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
})();
