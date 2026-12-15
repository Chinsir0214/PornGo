'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { inspectSiteLoginState, createRevisionGate, resolveObservedLogin } = require('../src/auth-status');

function control({ href = '', text = '', label = '', visible = true, rect, style,
  parent = null, hiddenAncestor = false, occluded = false }) {
  return {
    href, textContent: text, innerText: text, isConnected: true, childElementCount: 0,
    rect, style, parentElement: parent, occluded,
    getAttribute: () => label,
    getClientRects() { return visible ? [this.rect] : []; },
    getBoundingClientRect() { return this.rect; },
    contains(hit) { return hit === this; },
    matches: () => true,
    closest: () => hiddenAncestor ? {} : null,
  };
}

function inspect(controls, headerControls = controls, context = {}) {
  controls.forEach((node, index) => {
    if (!node.rect) node.rect = {
      left: 10, top: 10 + index * 30, right: 110, bottom: 30 + index * 30,
      width: 100, height: 20,
    };
  });
  return vm.runInNewContext(`(${inspectSiteLoginState.toString()})()`, {
    window: { innerWidth: 400, innerHeight: 300 },
    document: {
      querySelector: () => null,
      querySelectorAll(query) {
        assert.equal(typeof query, 'string');
        return query.startsWith(':is(') ? headerControls : controls;
      },
      elementFromPoint(x, y) {
        const found = controls.find((node) => x >= node.rect.left && x < node.rect.right
          && y >= node.rect.top && y < node.rect.bottom);
        return found && !found.occluded ? found : {};
      },
    },
    getComputedStyle: (node) => ({
      display: 'block', visibility: 'visible', opacity: '1',
      contentVisibility: 'visible', overflowX: 'visible', overflowY: 'visible',
      ...node.style,
    }),
    ...context,
  }).state;
}

test('only a complete, visible account menu confirms login', () => {
  const profile = (options) => control({ text: '查看您的个人资料', ...options });
  const logout = (options) => control({ text: '注销', ...options });
  const templateParent = profile();
  templateParent.matches = () => false;
  templateParent.childElementCount = 1;
  const hiddenProfileChild = profile();
  hiddenProfileChild.innerText = '';
  hiddenProfileChild.childElementCount = 1;
  const clip = control({ rect: { left: 0, top: 0, right: 50, bottom: 300, width: 50, height: 300 },
    style: { overflowX: 'hidden', overflowY: 'hidden' } });
  const menuRect = (left) => ({ left, top: 20, right: left + 100, bottom: 40, width: 100, height: 20 });
  for (const [description, controls] of [
    ['hidden template', [profile({ visible: false }), logout({ visible: false })]],
    ['conflicting sign-in control', [profile(), logout(), control({ text: '登录' })]],
    ['missing profile action', [logout()]],
    ['template text', [templateParent, logout()]],
    ['hidden child text', [hiddenProfileChild, logout()]],
    ['clipped action', [profile({ parent: clip, rect: menuRect(100) }), logout()]],
    ['offscreen action', [profile({ rect: menuRect(450) }), logout()]],
    ['transparent action', [profile({ style: { opacity: '0' } }), logout()]],
    ['hidden ancestor', [profile({ hiddenAncestor: true }), logout()]],
    ['occluded logout', [profile(), logout({ occluded: true })]],
  ]) {
    assert.equal(inspect(controls), 'unknown', description);
  }
  for (const label of ['注销', 'Log out']) {
    assert.equal(inspect([profile(), logout({ label })]), 'verified', label);
  }
});

test('closing after a confirmed menu retains a recent confirmation until sign-out', () => {
  const live = resolveObservedLogin('verified', false);
  assert.deepEqual(live, { loginState: 'verified', recentlyVerified: true });
  const afterClose = resolveObservedLogin('unknown', live.recentlyVerified);
  assert.deepEqual(afterClose, { loginState: 'recently_verified', recentlyVerified: true });
  const signedOut = resolveObservedLogin('signed_out', afterClose.recentlyVerified);
  assert.deepEqual(signedOut, { loginState: 'signed_out', recentlyVerified: false });
});

test('revision gate rejects a completed older check after a newer check or logout', async () => {
  const gate = createRevisionGate();
  const oldCheck = gate.begin();
  const newCheck = gate.begin();
  await Promise.resolve();
  assert.equal(gate.isCurrent(oldCheck), false);
  assert.equal(gate.isCurrent(newCheck), true);
  gate.begin(); // logout or login-window closure
  assert.equal(gate.isCurrent(newCheck), false);
});

test('login controls outside the header are detected by the document scan', () => {
  assert.equal(inspect([control({ text: 'Sign in' })], []), 'signed_out');
  assert.equal(inspect([control({ label: 'Log\tin' })], []), 'signed_out');
  assert.equal(inspect([control({ text: 'Sign in', label: 'Account' })], []), 'signed_out');
  assert.equal(inspect([control({ text: 'View my profile' }), control({ text: 'Log out' })], []), 'verified');
});

test('visible sign-in text split by hidden child text prevents login confirmation', () => {
  for (const [raw, rendered] of [['Sign icon in', 'Sign in'], ['登图标录', '登录']]) {
    const signIn = { ...control({ text: raw }), innerText: rendered, childElementCount: 1 };
    assert.equal(inspect([control({ text: 'View my profile' }), control({ text: '注销' }), signIn]), 'unknown');
    assert.equal(inspect([signIn]), 'signed_out');
  }
});

test('the document scan skips layout queries for thousands of unrelated controls', () => {
  const unexpectedLayout = () => assert.fail('unrelated text triggered a layout query');
  const controls = Array.from({ length: 2000 }, (_, index) => ({
    ...control({ text: `Video ${index}` }),
    childElementCount: index % 2,
    getClientRects: unexpectedLayout,
    getBoundingClientRect: unexpectedLayout,
  }));
  assert.equal(inspect(controls, [], { getComputedStyle: unexpectedLayout }), 'unknown');
});
