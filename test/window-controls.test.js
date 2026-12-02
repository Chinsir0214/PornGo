'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRendererHarness } = require('./helpers/renderer-harness');
const { createPreloadHarness } = require('./helpers/preload-harness');

test('titlebar controls invoke window channels and reflect native maximize changes', async () => {
  let maximized = false;
  const { api, calls, emit } = createPreloadHarness((channel) => {
    switch (channel) {
      case 'window:state': return { maximized };
      case 'window:minimize': return undefined;
      case 'window:toggle-maximize':
        maximized = !maximized;
        return { maximized };
      case 'window:close': return undefined;
      case 'directory:get': return path.join(__dirname, '..', 'downtest');
      case 'auth:status': return { cookieCount: 0 };
      default: throw new Error(`Unexpected IPC channel: ${channel}`);
    }
  });
  const { element } = createRendererHarness(api);
  await new Promise(setImmediate);

  const minimize = element('window-minimize');
  const maximize = element('window-maximize');
  const close = element('window-close');
  assert.equal(maximize.getAttribute('aria-label'), '最大化窗口');

  await minimize.dispatch('click');
  assert.equal(calls.at(-1)[0], 'window:minimize');

  await maximize.dispatch('click');
  assert.equal(calls.at(-1)[0], 'window:toggle-maximize');
  assert.equal(maximize.getAttribute('aria-label'), '还原窗口');
  assert.equal(maximize.classList.contains('is-maximized'), true);

  await maximize.dispatch('click');
  assert.equal(maximize.getAttribute('aria-label'), '最大化窗口');
  assert.equal(maximize.classList.contains('is-maximized'), false);

  maximized = false;
  emit('window:state', { maximized: false });
  assert.equal(maximize.getAttribute('aria-label'), '最大化窗口');
  assert.equal(maximize.classList.contains('is-maximized'), false);

  await close.dispatch('click');
  assert.equal(calls.at(-1)[0], 'window:close');
});

test('double-clicks toggle the draggable titlebar and skip action groups, buttons and nested icons', async () => {
  let toggles = 0;
  const { document, element } = createRendererHarness({
    windowState: async () => ({ maximized: false }),
    onWindowState() {},
    toggleMaximizeWindow: async () => ({ maximized: ++toggles % 2 === 1 }),
  });
  const header = document.querySelector('.app-header');
  const brand = header.querySelector('.brand');
  await header.dispatch('dblclick');
  assert.equal(toggles, 1);
  await brand.querySelector('span').dispatch('dblclick', { bubbles: true });
  assert.equal(toggles, 2);

  const extraButton = document.createElement('button');
  const extraIcon = document.createElement('span');
  extraButton.append(extraIcon);
  header.append(extraButton);
  for (const target of [header.querySelector('.header-actions'), element('session-label'),
    element('theme-toggle'), element('theme-toggle').querySelector('path'),
    header.querySelector('.window-controls'), element('window-maximize'),
    element('window-close').querySelector('use'), extraButton, extraIcon]) {
    await target.dispatch('dblclick', { bubbles: true });
    assert.equal(toggles, 2);
  }
});

test('theme toggle keeps its name and focus and restores the selected theme on the next launch', async () => {
  const saved = new Map();
  const localStorage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  const launch = () => createRendererHarness({}, { localStorage });
  const { document, element } = launch();
  const root = document.querySelector('html');
  const button = element('theme-toggle');
  assert.equal(button.tagName, 'button');
  assert.equal(button.getAttribute('type'), 'button');
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  assert.equal(button.getAttribute('title'), '切换为奶白主题');
  assert.equal(root.dataset.theme, undefined);
  button.focus();
  await button.dispatch('click');
  assert.equal(document.activeElement, button);
  assert.equal(root.dataset.theme, 'cream');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.equal(button.getAttribute('title'), '切换为经典深紫主题');
  assert.equal(button.getAttribute('aria-label'), '奶白主题');
  assert.equal(button.querySelector('span').textContent, '奶白主题');
  assert.equal(saved.get('porngo.theme'), 'cream');

  const next = launch();
  assert.equal(next.document.querySelector('html').dataset.theme, 'cream');
  assert.equal(next.element('theme-toggle').getAttribute('aria-pressed'), 'true');
  await next.element('theme-toggle').dispatch('click');
  assert.equal(next.element('theme-toggle').getAttribute('aria-pressed'), 'false');
  assert.equal(next.element('theme-toggle').getAttribute('aria-label'), '奶白主题');
  assert.equal(next.element('theme-toggle').getAttribute('title'), '切换为奶白主题');
  assert.equal(saved.get('porngo.theme'), 'classic');
  assert.equal(launch().document.querySelector('html').dataset.theme, undefined);
});

test('theme toggle stays usable with invalid preferences, blocked storage or unavailable desktop services', async () => {
  const blocked = () => { throw new Error('storage unavailable'); };
  for (const localStorage of [
    undefined,
    { getItem: blocked, setItem: blocked },
    { getItem: () => 'unknown', setItem: blocked },
  ]) {
    const { document, element } = createRendererHarness({ sessionStatus: undefined }, { localStorage });
    assert.equal(element('login-button').disabled, true);
    const button = element('theme-toggle');
    assert.equal(button.disabled, false);
    assert.equal(document.querySelector('html').dataset.theme, undefined);
    await button.dispatch('click');
    assert.equal(document.querySelector('html').dataset.theme, 'cream');
    await button.dispatch('click');
    assert.equal(document.querySelector('html').dataset.theme, undefined);
  }
});

test('preload subscriptions forward payloads and remove their own handlers', () => {
  const { api, listeners, emit } = createPreloadHarness();
  for (const [method, channel] of [
    ['onWindowState', 'window:state'],
    ['onLoginClosed', 'auth:closed'],
    ['onSessionStatusChanged', 'auth:status-changed'],
    ['onDownloadEvent', 'download:event'],
  ]) {
    assert.throws(() => api[method](null), /需要事件回调函数/);
    const received = [];
    const unsubscribe = api[method]((payload) => received.push(payload));
    const payload = { channel };
    assert.equal(listeners.get(channel).size, 1);
    emit(channel, payload);
    assert.deepEqual(received, [payload]);
    unsubscribe();
    assert.equal(listeners.get(channel).size, 0);
  }
});

test('pagehide unsubscribes all six renderer IPC listeners', async () => {
  const { api, listeners } = createPreloadHarness();
  const { dispatchPagehide } = createRendererHarness(api);
  await new Promise(setImmediate);
  const channels = ['auth:closed', 'auth:credentials-changed', 'auth:status-changed',
    'auth:window-changed', 'download:event', 'window:state'];
  assert.deepEqual([...listeners.keys()].sort(), channels);
  for (const channel of channels) assert.equal(listeners.get(channel).size, 1, channel);
  await dispatchPagehide();
  for (const channel of channels) assert.equal(listeners.get(channel).size, 0, channel);
});
