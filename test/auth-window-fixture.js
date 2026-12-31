'use strict';

const { EventEmitter } = require('node:events');

function authOptions(t, overrides = {}) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const windows = [];
  const events = [];
  let cookies = 3;
  let observation = async () => 'unknown';
  const loadCalls = [];
  class FakeWindow extends EventEmitter {
    constructor() {
      super();
      this.destroyed = false;
      this.closeCalls = 0;
      this.webContents = Object.assign(new EventEmitter(), {
        mainFrame: {
          executeJavaScript: async () => {
            const res = await observation();
            return typeof res === 'string' ? { state: res, menuRevealed: false } : res;
          },
          executeJavaScriptInIsolatedWorld: async () => null,
        },
        getURL: () => this.url, setWindowOpenHandler(handler) { this.openHandler = handler; },
        navigationHistory: {}, reload() {},
      });
      windows.push(this);
    }
    isDestroyed() { return this.destroyed; }
    isMinimized() { return false; }
    show() {}
    focus() {}
    setMenu() {}
    setTitle(title) { this.title = title; }
    setAutoHideMenuBar() {}
    setMenuBarVisibility() {}
    async loadURL(url, options) { this.url = url; loadCalls.push({ url, options }); }
    close() {
      this.closeCalls++;
      let prevented = false;
      this.emit('close', { preventDefault: () => { prevented = true; } });
      if (!prevented) { this.destroyed = true; this.emit('closed'); }
    }
  }
  const options = {
    BrowserWindow: FakeWindow, Menu: { buildFromTemplate: () => ({ getMenuItemById: () => ({}) }) },
    dialog: { showMessageBox: async () => ({ response: 0 }), showErrorBox() {} },
    setWindowAppDetails() {}, isQuitting: () => false, isDownloadActive: () => false,
    credentialStore: { status: async () => ({}), revision: () => 0, get: async () => null },
    siteCookies: async () => Array(cookies).fill({}),
    authSession: () => ({ clearStorageData: async () => { cookies = 0; },
      clearCache: async () => {}, clearAuthCache: async () => {}, closeAllConnections: async () => {} }),
    getMainWindow: () => ({ isDestroyed: () => false,
      webContents: { send: (type, result) => events.push({ type, result }) } }),
    ...overrides,
  };
  return { options, windows, events, loadCalls, observe: (fn) => { observation = fn; } };
}

module.exports = { authOptions };
