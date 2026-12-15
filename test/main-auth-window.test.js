'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAuthController } = require('../src/auth-window');
const { authOptions } = require('./auth-window-fixture');

const flush = () => new Promise(setImmediate);
function authHarness(t) {
  const fixture = authOptions(t);
  const auth = createAuthController(fixture.options);
  t.after(auth.stopLoginObservation);
  return { ...fixture, ...auth,
    runStatusTimer: async () => { t.mock.timers.tick(500); await flush(); },
  };
}

test('browser leaves popups, redirects, frames, page titles and window closure to Chromium', async (t) => {
  const auth = authHarness(t);
  const template = t.mock.method(auth.options.Menu, 'buildFromTemplate');
  auth.openLogin();
  const win = auth.windows[0];
  const wc = win.webContents;
  for (const event of ['will-navigate', 'will-redirect', 'will-frame-navigate']) {
    assert.equal(wc.listenerCount(event), 0);
  }
  assert.equal(wc.openHandler, undefined);
  assert.equal(win.listenerCount('page-title-updated'), 0);
  assert.equal(win.listenerCount('close'), 0);
  const calls = [];
  wc.navigationHistory.canGoForward = () => false;
  wc.navigationHistory.canGoBack = () => true;
  wc.navigationHistory.goBack = () => calls.push('back');
  wc.navigationHistory.goForward = () => calls.push('forward');
  wc.reload = () => calls.push('reload');
  const items = template.mock.calls[0].arguments[0][0].submenu;
  for (const key of ['Alt+Left', 'Alt+Right', 'F5', 'Alt+Home']) {
    items.find(item => item.accelerator === key).click();
  }
  assert.deepEqual(calls, ['back', 'reload']);
  assert.equal(auth.loadCalls.length, 2);
  assert.equal(auth.loadCalls[1].url, auth.loadCalls[0].url);
});

test('browser never retries, shows a modal, or closes on navigation errors', async (t) => {
  const auth = authHarness(t);
  const errors = t.mock.method(auth.options.dialog, 'showErrorBox');
  const load = t.mock.method(auth.options.BrowserWindow.prototype, 'loadURL', async () => {
    throw new Error('ERR_NAME_NOT_RESOLVED');
  });
  auth.openLogin();
  await flush();
  assert.equal(load.mock.callCount(), 1);
  assert.equal(errors.mock.callCount(), 0);
  assert.equal(auth.windows[0].closeCalls, 0);
});

test('status is passive, never autofills or closes, and preserves a confirmed session', async (t) => {
  const auth = authHarness(t);
  const read = t.mock.method(auth.options.credentialStore, 'get');
  auth.openLogin();
  const win = auth.windows[0];
  const probe = t.mock.fn(async () => 'verified');
  auth.observe(probe);
  win.webContents.emit('dom-ready');
  win.webContents.emit('did-stop-loading');
  await auth.runStatusTimer();
  assert.equal(auth.events.at(-1).result.loginState, 'verified');
  t.mock.timers.tick(30000);
  await flush();
  assert.equal(probe.mock.callCount(), 1);
  assert.equal(read.mock.callCount(), 0);
  assert.equal(win.closeCalls, 0);
  win.close();
  assert.equal(win.destroyed, true);
  await flush();
  assert.equal(auth.events.at(-1).result.loginState, 'recently_verified');
});

test('external pages can navigate without receiving site-specific scripts', async (t) => {
  const auth = authHarness(t);
  auth.openLogin();
  const win = auth.windows[0];
  const probe = t.mock.fn(async () => 'signed_out');
  auth.observe(probe);
  win.webContents.emit('dom-ready');
  win.webContents.emit('did-start-navigation', { isMainFrame: true });
  await auth.runStatusTimer();
  win.url = 'https://example.org/';
  win.webContents.emit('did-navigate');
  await auth.runStatusTimer();
  assert.equal(probe.mock.callCount(), 0);
  assert.equal(win.closeCalls, 0);
});

test('an old verification result cannot close a replacement login window', async (t) => {
  const auth = authHarness(t);
  auth.openLogin();
  const oldWindow = auth.windows[0];
  let finishObservation;
  auth.observe(() => new Promise((resolve) => { finishObservation = resolve; }));
  auth.windows.at(-1).webContents.emit('did-navigate');
  const pending = auth.runStatusTimer();
  await flush();
  oldWindow.destroyed = true;
  oldWindow.emit('closed');
  await flush();
  auth.openLogin();
  finishObservation('verified');
  await pending;
  assert.equal(auth.windows[1].closeCalls, 0);
  assert.equal(auth.events.some(({ result }) => result.loginState === 'recently_verified'), false);
});

test('logout invalidates an in-flight verification and retains empty session state', async (t) => {
  const auth = authHarness(t);
  const opened = auth.openLogin();
  let finishObservation;
  auth.observe(() => new Promise((resolve) => { finishObservation = resolve; }));
  auth.windows.at(-1).webContents.emit('did-navigate');
  const pending = auth.runStatusTimer();
  await flush();
  const result = await auth.logout();
  finishObservation('verified');
  await pending;
  assert.equal(result.loginState, 'empty');
  assert.equal(auth.events.some(({ result }) => result.loginState === 'recently_verified'), false);
  assert.equal(auth.events.some(({ result: event }) => event.loginState === 'verified'), false);
  assert.deepEqual(auth.events.filter(({ type }) => type === 'auth:window-changed')
    .map(({ result }) => [result.windowOpen, result.revision]), [
    [true, opened.revision], [false, opened.revision + 1],
  ]);
});

test('closing a signed-out login window and reopening advances independent revisions', async (t) => {
  const auth = authHarness(t);
  const opened = auth.openLogin();
  auth.observe(async () => 'signed_out');
  auth.windows.at(-1).webContents.emit('did-navigate');
  await auth.runStatusTimer();
  const focused = auth.openLogin();
  assert.equal(focused.revision, opened.revision);
  auth.windows[0].close();
  await flush();
  assert.equal(auth.windows[0].destroyed, true);
  assert.equal(auth.events.at(-1).type, 'auth:closed');
  assert.notEqual(auth.events.at(-1).result.loginState, 'recently_verified');
  const reopened = auth.openLogin();
  assert.equal(reopened.windowOpen, true);
  assert.deepEqual(auth.events.filter(({ type }) => type === 'auth:window-changed')
    .map(({ result }) => [result.windowOpen, result.revision]), [
    [true, opened.revision], [false, opened.revision + 1], [true, reopened.revision],
  ]);
  assert.equal(reopened.revision, opened.revision + 2);
});

test('openLogin immediately reuses session connections and normal cache policy', async (t) => {
  const calls = [];
  const ses = {
    clearStorageData: async () => calls.push('clearStorageData'),
    forceReloadProxyConfig: async () => calls.push('forceReloadProxyConfig'),
    clearHostResolverCache: async () => calls.push('clearHostResolverCache'),
    closeAllConnections: async () => calls.push('closeAllConnections'),
  };
  const fixture = authOptions(t, { authSession: () => ses });
  const auth = createAuthController(fixture.options);
  t.after(auth.stopLoginObservation);

  auth.openLogin();
  assert.deepEqual(calls, []);
  assert.deepEqual(fixture.loadCalls, [{ url: 'https://www.pornhub.com/login', options: undefined }]);
  auth.closeLoginWindow();
  await flush();
  auth.openLogin();
  assert.equal(fixture.loadCalls.length, 2);
  assert.deepEqual(calls, []);
});

test('logout clears storage, clearData, cookies, HTTP cache, auth cache, DNS cache, proxy config, and connections', async (t) => {
  const calls = [];
  const removedCookies = [];
  const ses = {
    clearStorageData: async () => calls.push('clearStorageData'),
    clearData: async () => calls.push('clearData'),
    clearCache: async () => calls.push('clearCache'),
    clearAuthCache: async () => calls.push('clearAuthCache'),
    clearHostResolverCache: async () => calls.push('clearHostResolverCache'),
    forceReloadProxyConfig: async () => calls.push('forceReloadProxyConfig'),
    closeAllConnections: async () => calls.push('closeAllConnections'),
    cookies: {
      get: async () => [{ domain: '.pornhub.com', path: '/', name: 'region', secure: true }],
      remove: async (url, name) => { removedCookies.push({ url, name }); },
      flushStore: async () => calls.push('flushStore'),
    },
  };
  const fixture = authOptions(t, { authSession: () => ses });
  const auth = createAuthController(fixture.options);
  t.after(auth.stopLoginObservation);

  await auth.logout();
  for (const method of ['clearStorageData', 'clearData', 'clearCache', 'clearAuthCache',
    'clearHostResolverCache', 'forceReloadProxyConfig', 'closeAllConnections', 'flushStore']) {
    assert.equal(calls.filter((name) => name === method).length, 1, method);
  }
  assert.deepEqual(removedCookies, [{ url: 'https://pornhub.com/', name: 'region' }]);
});
