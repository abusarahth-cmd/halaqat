const { ipcRenderer } = require('electron');

// جسر الاتصال الخاص بنظام ربط ومراسلة الواتساب (كتاتيب)
window.electronAPI = window.electronAPI || {};
window.electronAPI.sendWhatsAppMessage = (payload) => ipcRenderer.invoke('send-whatsapp-message', payload);
window.electronAPI.getWhatsAppStatus = () => ipcRenderer.invoke('wa-get-status');
window.electronAPI.refreshWhatsAppQR = () => ipcRenderer.invoke('wa-refresh-qr');
window.electronAPI.logoutWhatsApp = () => ipcRenderer.invoke('wa-logout');
window.electronAPI.showWhatsAppWindow = () => ipcRenderer.invoke('wa-show-window');
window.electronAPI.generateQR = (text) => ipcRenderer.invoke('generate-qr', text);
window.electronAPI.openExternal = (url) => ipcRenderer.invoke('open-external', url);
window.electronAPI.savePDF = (payload) => ipcRenderer.invoke('save-pdf', payload);
window.electronAPI.renderHtmlToPdfBase64 = (payload) => ipcRenderer.invoke('render-html-to-pdf-base64', payload);
window.electronAPI.saveWord = (payload) => ipcRenderer.invoke('save-word', payload);
window.electronAPI.saveBackupJson = (data) => ipcRenderer.invoke('save-backup-json', data);
window.electronAPI.getBackupJson = () => ipcRenderer.invoke('get-backup-json');
window.electronAPI.saveArchivesVault = (archives) => ipcRenderer.invoke('save-archives-vault', archives);
window.electronAPI.getArchivesVault = () => ipcRenderer.invoke('get-archives-vault');
window.electronAPI.quitApp = () => ipcRenderer.send('app-quit');

window.whatsappAPI = {
  getStatus: () => ipcRenderer.invoke('wa-get-status'),
  refreshQR: () => ipcRenderer.invoke('wa-refresh-qr'),
  logout: () => ipcRenderer.invoke('wa-logout'),
  showWindow: () => ipcRenderer.invoke('wa-show-window'),
  sendMessage: (payload) => ipcRenderer.invoke('send-whatsapp-message', payload),
  onQR: (callback) => {
    ipcRenderer.on('wa-qr', (event, data) => callback(data));
  },
  onStatus: (callback) => {
    ipcRenderer.on('wa-status', (event, data) => callback(data));
  }
};

// جسر الاتصال الخاص بنظام التحديث التلقائي أونلاين
window.updaterAPI = {
  getState: () => ipcRenderer.invoke('updater-get-state'),
  checkForUpdates: (opts) => ipcRenderer.invoke('updater-check', opts),
  downloadUpdate: () => ipcRenderer.invoke('updater-download'),
  installUpdate: () => ipcRenderer.invoke('updater-install'),
  onStatus: (callback) => {
    ipcRenderer.on('updater-status', (event, data) => callback(data));
  }
};
window.electronAPI.getUpdaterState = window.updaterAPI.getState;
window.electronAPI.checkForUpdates = window.updaterAPI.checkForUpdates;
window.electronAPI.downloadUpdate = window.updaterAPI.downloadUpdate;
window.electronAPI.installUpdate = window.updaterAPI.installUpdate;
window.electronAPI.onUpdaterStatus = window.updaterAPI.onStatus;
