'use strict';

const { inspectSiteLoginState, createRevisionGate, resolveObservedLogin } = require('./auth-status');
const { readWindowCredentials, fillWindowCredentials } = require('./login-credentials');
const { isAllowedAuthUrl } = require('./site-client');

const LOGIN_TITLE = 'PornGo · 网页登录';
const LOGIN_URL = 'https://www.pornhub.com/login';

function createAuthController({ BrowserWindow, Menu, dialog, iconPath, setWindowAppDetails,
  authSession, siteCookies, credentialStore, getMainWindow, isQuitting, isDownloadActive }) {
  let loginWindow = null;
  let navigatingWindow = null;
  let loginWindowRevision = 0;
  let clearingSession = null;
  const authRevision = createRevisionGate();
  let recentlyVerifiedLogin = false;
  let credentialMenu = null;
  let credentialState = {};

  async function resetSessionData(ses) {
    if (!ses) return;
    await ses.clearStorageData();
    const tasks = [
      ses.clearData?.(),
      ses.clearCache?.(),
      ses.clearAuthCache?.(),
      ses.clearHostResolverCache?.(),
      ses.forceReloadProxyConfig?.(),
      ses.closeAllConnections?.(),
    ].filter(Boolean);
    if (tasks.length) await Promise.allSettled(tasks);
    if (typeof ses.cookies?.get === 'function' && typeof ses.cookies?.remove === 'function') {
      const leftover = await ses.cookies.get({}).catch(() => []);
      if (Array.isArray(leftover) && leftover.length) {
        await Promise.allSettled(leftover.map((cookie) => {
          const domain = String(cookie.domain || '').replace(/^\.+/, '');
          if (!domain || !cookie.name) return null;
          const cookiePath = cookie.path && String(cookie.path).startsWith('/') ? cookie.path : '/';
          const scheme = cookie.secure ? 'https' : 'http';
          return ses.cookies.remove(`${scheme}://${domain}${cookiePath}`, cookie.name);
        }).filter(Boolean));
        await ses.cookies.flushStore?.().catch(() => {});
      }
    }
  }

  function publish(channel, value) {
    const main = getMainWindow();
    if (main && !main.isDestroyed()) main.webContents.send(channel, value);
  }

  async function readSessionStatus(revision = authRevision.current()) {
    const cookieCount = (await siteCookies()).length;
    if (!authRevision.isCurrent(revision)) return { cookieCount, loginState: 'unknown' };
    if (!cookieCount) {
      recentlyVerifiedLogin = false;
      return { cookieCount, loginState: 'empty' };
    }
    let state = 'unknown';
    const observingWindow = loginWindow;
    if (observingWindow && observingWindow !== navigatingWindow && !observingWindow.isDestroyed()
        && isAllowedAuthUrl(observingWindow.webContents.getURL())) {
      try {
        // The WebContents shortcut waits for loading to stop, even after dom-ready.
        ({ state } = await observingWindow.webContents.mainFrame.executeJavaScript(
          `(${inspectSiteLoginState.toString()})()`));
      } catch {}
    }
    if (!authRevision.isCurrent(revision) || loginWindow !== observingWindow
        || observingWindow?.isDestroyed()) return { cookieCount, loginState: 'unknown' };
    const resolved = resolveObservedLogin(state, recentlyVerifiedLogin);
    recentlyVerifiedLogin = resolved.recentlyVerified;
    return { cookieCount, loginState: resolved.loginState };
  }

  async function sessionStatus() {
    const revision = authRevision.current();
    return { ...await readSessionStatus(revision), revision };
  }

  let authStatusTimer = null;

  function stopLoginObservation() {
    authRevision.begin();
    clearTimeout(authStatusTimer);
    authStatusTimer = null;
  }

  // Only read visible sign-in state after page events. Never click or alter the page.
  function scheduleSessionStatusUpdate() {
    if (!loginWindow || navigatingWindow || clearingSession || isQuitting()) return;
    stopLoginObservation();
    const revision = authRevision.current();
    authStatusTimer = setTimeout(async () => {
      authStatusTimer = null;
      const result = await readSessionStatus(revision)
        .catch(() => ({ cookieCount: null, loginState: 'error' }));
      if (authRevision.isCurrent(revision) && !isQuitting()) {
        publish('auth:status-changed', { ...result, revision });
      }
    }, 500);
  }

  function openHome(win) {
    // Chromium displays its own error page. A superseded navigation needs no retry.
    win.loadURL(LOGIN_URL).catch(() => {});
  }

  function loginWindowStatus() {
    return { windowOpen: Boolean(loginWindow && !loginWindow.isDestroyed()), revision: loginWindowRevision };
  }

  function publishLoginWindowStatus() {
    loginWindowRevision++;
    const status = loginWindowStatus();
    publish('auth:window-changed', status);
    return status;
  }

  function openLogin() {
    if (clearingSession || isQuitting()) throw new Error('登录会话正在关闭，请稍后重试。');
    if (loginWindow && !loginWindow.isDestroyed()) {
      if (loginWindow.isMinimized()) loginWindow.restore();
      loginWindow.show();
      loginWindow.focus();
      return loginWindowStatus();
    }
    authRevision.begin();
    loginWindow = new BrowserWindow({
      title: LOGIN_TITLE,
      icon: iconPath,
      show: false,
      width: 980,
      height: 760,
      minWidth: 700,
      minHeight: 520,
      skipTaskbar: false,
      autoHideMenuBar: false,
      backgroundColor: '#ffffff',
      webPreferences: {
        session: authSession(),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
      },
    });
    setWindowAppDetails(loginWindow);
    const win = loginWindow;
    setupBrowserMenu(win);
    const contents = win.webContents;
    contents.on('did-start-navigation', (event) => {
      if (loginWindow === win && event.isMainFrame && !event.isSameDocument) {
        navigatingWindow = win;
        stopLoginObservation();
      }
    });
    const resume = () => {
      if (loginWindow !== win) return;
      navigatingWindow = null;
      scheduleSessionStatusUpdate();
    };
    contents.on('did-navigate', resume);
    contents.on('did-stop-loading', resume);
    contents.on('dom-ready', scheduleSessionStatusUpdate);
    contents.on('did-navigate-in-page', scheduleSessionStatusUpdate);
    win.on('closed', async () => {
      if (loginWindow !== win) return;
      loginWindow = navigatingWindow = credentialMenu = null;
      stopLoginObservation();
      const revision = authRevision.current();
      publishLoginWindowStatus();
      if (clearingSession || isQuitting()) return;
      const result = await sessionStatus().catch(() => ({ cookieCount: null, loginState: 'error' }));
      if (authRevision.isCurrent(revision) && !isQuitting()) {
        publish('auth:closed', { ...result, revision });
      }
    });
    const status = publishLoginWindowStatus();
    win.show();
    win.focus();
    openHome(win);
    return status;
  }

  function closeLoginWindow() {
    if (loginWindow && !loginWindow.isDestroyed()) loginWindow.close();
  }

  function logout() {
    if (clearingSession) return clearingSession;
    authRevision.begin();
    clearingSession = Promise.resolve().then(async () => {
      closeLoginWindow();
      await resetSessionData(authSession());
      recentlyVerifiedLogin = false;
      return sessionStatus();
    }).finally(() => { clearingSession = null; syncCredentialMenu(); });
    syncCredentialMenu();
    return clearingSession;
  }

  function syncCredentialMenu() {
    if (!credentialMenu) return;
    const enabled = !clearingSession && !isQuitting() && !isDownloadActive();
    credentialMenu.getMenuItemById('save').enabled = Boolean(enabled && credentialState.available);
    credentialMenu.getMenuItemById('fill').enabled = Boolean(enabled && credentialState.available
      && credentialState.saved && !credentialState.error);
    credentialMenu.getMenuItemById('delete').enabled = Boolean(enabled && credentialState.saved);
  }

  async function credentialsStatus() {
    credentialState = await credentialStore.status();
    syncCredentialMenu();
    return credentialState;
  }

  async function publishCredentialsStatus() {
    const result = await credentialsStatus();
    publish('auth:credentials-changed', result);
    return result;
  }

  async function saveLoginCredentials() {
    const win = loginWindow;
    if (!win || win.isDestroyed()) throw new Error('请先打开网页登录窗口。');
    const baseRevision = credentialStore.revision();
    const record = await readWindowCredentials(win);
    if (loginWindow !== win) throw new Error('网页登录窗口已关闭，请重新保存。');
    await credentialStore.save(record, { expectedRevision: baseRevision });
    return publishCredentialsStatus();
  }

  async function fillLoginCredentials() {
    const win = loginWindow;
    if (!win || win.isDestroyed()) throw new Error('请先打开网页登录窗口。');
    const result = await fillWindowCredentials(win, credentialStore);
    if (!result.filled) {
      const messages = {
        wrong_origin: '请先打开可信的网页登录页面。',
        no_credentials: '当前网站还没有保存账号密码。',
        not_found: '未找到登录表单，请等待页面加载后重试。',
      };
      throw new Error(messages[result.status] || '网页或保存的账号密码已变化，请重新填入。');
    }
    return result;
  }

  async function deleteLoginCredentials() {
    await credentialStore.remove();
    return publishCredentialsStatus();
  }

  function setupBrowserMenu(win) {
    const history = win.webContents.navigationHistory;
    const menuAction = (action, message) => async () => {
      try {
        await action();
        if (!win.isDestroyed()) await dialog.showMessageBox(win, { type: 'info', message });
      } catch (error) {
        if (!win.isDestroyed()) await dialog.showMessageBox(win, { type: 'error', message: error.message });
      }
    };
    credentialMenu = Menu.buildFromTemplate([{
      label: '浏览', submenu: [
        { label: '后退', accelerator: 'Alt+Left', click: () => { if (history.canGoBack()) history.goBack(); } },
        { label: '前进', accelerator: 'Alt+Right', click: () => { if (history.canGoForward()) history.goForward(); } },
        { label: '刷新', accelerator: 'F5', click: () => win.webContents.reload() },
        { role: 'reload', visible: false, acceleratorWorksWhenHidden: true },
        { label: '登录首页', accelerator: 'Alt+Home', click: () => openHome(win) },
        { type: 'separator' },
        { role: 'close', label: '关闭窗口' },
      ],
    }, {
      label: '账号密码', submenu: [
        { id: 'save', enabled: false, label: '保存当前填写的账号密码', accelerator: 'CommandOrControl+Shift+S',
          click: menuAction(saveLoginCredentials, '账号密码已加密保存在本机。') },
        { id: 'fill', enabled: false, label: '填入已保存的账号密码', accelerator: 'CommandOrControl+Shift+F',
          click: menuAction(fillLoginCredentials, '已填入账号密码，请自行完成登录。') },
        { id: 'delete', enabled: false, label: '删除保存的账号密码', click: async () => {
          if (win.isDestroyed()) return;
          const result = await dialog.showMessageBox(win, { type: 'question',
            message: '删除保存的账号密码？', detail: '当前网站登录会话仍会保留。',
            buttons: ['取消', '删除'], defaultId: 0, cancelId: 0 });
          if (result.response === 1 && !win.isDestroyed() && !isDownloadActive()) await menuAction(deleteLoginCredentials, '保存的账号密码已删除。')();
        } },
      ],
    }]);
    win.setMenu(credentialMenu);
    credentialsStatus().catch(() => { credentialState = {}; syncCredentialMenu(); });
    win.setAutoHideMenuBar(false);
    win.setMenuBarVisibility(true);
  }

  return {
    openLogin, sessionStatus, logout, credentialsStatus, saveLoginCredentials, fillLoginCredentials,
    deleteLoginCredentials, closeLoginWindow, stopLoginObservation, syncCredentialMenu,
  };
}

module.exports = { createAuthController };
