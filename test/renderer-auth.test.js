'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRendererHarness } = require('./helpers/renderer-harness');

test('session status distinguishes verified login, saved data, and no session', async () => {
  let resolveInitial;
  let onStatus;
  let onClosed;
  const { element } = createRendererHarness({
    sessionStatus: () => new Promise((resolve) => { resolveInitial = resolve; }),
    onSessionStatusChanged: (callback) => { onStatus = callback; },
    onLoginClosed: (callback) => { onClosed = callback; },
  });
  onStatus({ cookieCount: 3, loginState: 'verified', revision: 3 });
  assert.equal(element('session-label').textContent, '网站已确认登录');
  assert.equal(element('session-summary').textContent, '已登录');
  assert.equal(element('session-pill').dataset.state, 'verified');

  resolveInitial({ cookieCount: 0, loginState: 'empty', revision: 0 });
  await new Promise(setImmediate);
  assert.equal(element('session-label').textContent, '网站已确认登录', 'stale initial status must not overwrite live status');

  onClosed({ cookieCount: 3, loginState: 'recently_verified', revision: 4 });
  assert.equal(element('session-label').textContent, '最近确认登录');
  assert.equal(element('session-summary').textContent, '最近确认登录');

  onStatus({ cookieCount: 3, loginState: 'unknown', revision: 2 });
  assert.equal(element('session-label').textContent, '最近确认登录', 'older event must not roll back recent confirmation');
  onStatus({ cookieCount: 3, loginState: 'unknown', revision: 5 });
  assert.equal(element('session-label').textContent, '内嵌会话已保存');
  assert.equal(element('session-summary').textContent, '会话已保存 · 登录状态待确认');
  assert.match(element('login-help').textContent, /登录完成后可自行关闭浏览器/);
  onStatus({ cookieCount: 0, loginState: 'empty', revision: 6 });
  assert.equal(element('session-label').textContent, '内嵌会话未保存');
  assert.equal(element('logout-button').hidden, true);
});

test('unversioned session updates do not reset the last accepted revision', async () => {
  let onStatus;
  const { element } = createRendererHarness({
    onSessionStatusChanged: (callback) => { onStatus = callback; },
  });
  await new Promise(setImmediate);
  onStatus({ cookieCount: 1, loginState: 'verified', revision: 5 });
  onStatus({ cookieCount: 1, loginState: 'recently_verified' });
  onStatus({ cookieCount: 0, loginState: 'empty', revision: 4 });
  assert.equal(element('session-summary').textContent, '最近确认登录');
});

test('automatic login closure before the open IPC reply keeps the confirmed status and closed-window button', async () => {
  let resolveOpen;
  let closed;
  let windowChanged;
  const { element } = createRendererHarness({
    sessionStatus: async () => ({ cookieCount: 0, loginState: 'empty', revision: 0 }),
    openLogin: () => new Promise((resolve) => { resolveOpen = resolve; }),
    onLoginClosed: (callback) => { closed = callback; },
    onLoginWindowChanged: (callback) => { windowChanged = callback; },
  });
  await new Promise(setImmediate);
  const opening = element('login-button').dispatch('click');
  windowChanged({ windowOpen: false, revision: 2 });
  closed({ cookieCount: 3, loginState: 'recently_verified', revision: 2 });
  resolveOpen({ windowOpen: true, revision: 1 });
  await opening;
  assert.equal(element('login-button').textContent, '内嵌网页登录');
  assert.equal(element('login-card-button').textContent, '内嵌网页登录');
  assert.equal(element('session-label').textContent, '最近确认登录');
  assert.equal(element('session-summary').textContent, '最近确认登录');
  assert.match(element('notice-message').textContent, /最近确认过登录/);
});

test('both login entry points share the busy and open states and announce the result', async () => {
  let resolveOpen;
  const { element } = createRendererHarness({
    openLogin: () => new Promise((resolve) => { resolveOpen = resolve; }),
  });
  await new Promise(setImmediate);
  const header = element('login-button');
  const card = element('login-card-button');
  const opening = card.dispatch('click');
  for (const button of [header, card]) {
    assert.equal(button.disabled, true);
    assert.equal(button.getAttribute('aria-busy'), 'true');
    assert.equal(button.textContent, '正在打开…');
  }
  resolveOpen({ windowOpen: true, revision: 1 });
  await opening;
  for (const button of [header, card]) {
    assert.equal(button.disabled, false);
    assert.equal(button.getAttribute('aria-busy'), 'false');
    assert.equal(button.textContent, '显示登录窗口');
  }
  const notice = element('notice');
  assert.equal(notice.parentElement.children[0], notice);
  assert.equal(notice.getAttribute('role'), 'status');
  assert.equal(element('notice-icon-use').getAttribute('href'), '#icon-notice-info');
  await element('notice-close').dispatch('click');
  assert.equal(notice.classList.contains('sr-only'), true);
  assert.equal(element('notice-close').hidden, true);
});

test('both login entry points are unavailable when the desktop service is missing', () => {
  const { element } = createRendererHarness({ sessionStatus: undefined });
  assert.equal(element('login-button').disabled, true);
  assert.equal(element('login-card-button').disabled, true);
  assert.equal(element('notice').getAttribute('role'), 'alert');
  assert.equal(element('notice-icon-use').getAttribute('href'), '#icon-notice-error');
});
