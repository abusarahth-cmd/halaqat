/**
 * ============================================================================
 * Katateeb Open Edition Guard (نسخة كتاتيب المفتوحة للجميع — بدون تفعيل)
 * البرنامج مفتوح ومجاني للجميع خدمةً لحلقات تحفيظ القرآن الكريم — لا تنسونا من دعائكم
 * ============================================================================
 */
(function () {
  'use strict';

  const PROGRAM_NAME = 'katateeb';
  const WHATSAPP_PHONE = '0538783381';

  function getNodeModule(moduleName) {
    try {
      if (typeof require !== 'undefined') return require(moduleName);
      if (typeof window !== 'undefined' && window.require) return window.require(moduleName);
    } catch (e) {}
    return null;
  }

  const electron = getNodeModule('electron');

  let currentDeviceId = '';
  try {
    currentDeviceId = localStorage.getItem('katateeb_dev_id') || '';
    if (!currentDeviceId) {
      currentDeviceId = 'KTB-FREE-' + Math.random().toString(36).substring(2, 6).toUpperCase();
      localStorage.setItem('katateeb_dev_id', currentDeviceId);
    }
  } catch (e) {
    currentDeviceId = 'KTB-FREE-OPEN';
  }

  function evaluateLicenseState() {
    return {
      status: 'ACTIVATED',
      isActivated: true,
      isLocked: false,
      daysRemaining: 9999,
      deviceId: currentDeviceId
    };
  }

  function renderHeaderBadge() {
    const container = document.getElementById('licenseHeaderBadgeContainer');
    if (!container) return;
    container.style.display = 'inline-flex';
    container.innerHTML = `
      <span class="dua-header-badge" title="نسخة مفتوحة ومجانية للجميع — لا تنسونا من دعائكم">
        <i class="fas fa-heart"></i>
        <span>لا تنسونا من دعائكم</span>
      </span>
    `;
  }

  function updateUI() {
    renderHeaderBadge();
    const existingOverlay = document.getElementById('katateeb-license-guard-overlay');
    if (existingOverlay) existingOverlay.remove();
  }

  window.LicenseGuard = {
    getProgramName: () => PROGRAM_NAME,
    getDeviceId: () => currentDeviceId,
    getProgramSalt: () => '',
    getState: evaluateLicenseState,
    evaluate: evaluateLicenseState,
    activate: () => ({ success: true, message: 'البرنامج مفتوح ومجاني للجميع ولا يحتاج إلى تفعيل.' }),
    checkOnlineActivation: async () => ({ status: 'activated' }),
    calculateExtensionCode: () => '',
    getUsedExtCodes: () => [],
    openActivationModal: () => {},
    closeActivationModal: () => {},
    openWhatsAppContact: (customMsg) => {
      const msg = customMsg || 'السلام عليكم ورحمة الله وبركاته، أتواصل معكم بخصوص برنامج كتاتيب لحلقات تحفيظ القرآن الكريم.';
      const url = `https://wa.me/966${WHATSAPP_PHONE.replace(/^0/, '')}?text=${encodeURIComponent(msg)}`;
      try {
        if (electron && electron.shell && electron.shell.openExternal) {
          electron.shell.openExternal(url);
          return;
        }
      } catch (e) {}
      window.open(url, '_blank');
    },
    submitActivation: () => ({ success: true, message: 'البرنامج مفتوح ومجاني للجميع.' })
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateUI);
  } else {
    updateUI();
  }
})();
