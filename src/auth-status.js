'use strict';

// This runs in the embedded site's page. Only a visible profile/logout pair
// confirms login; the site's anonymous header also includes an account menu.
function inspectSiteLoginState() {
  function visible(node) {
    if (!node.isConnected || node.closest('[aria-hidden="true"], [inert]')) return false;
    const viewport = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    let rect = [...node.getClientRects()].find((item) => item.width > 0 && item.height > 0
      && item.right > viewport.left && item.bottom > viewport.top
      && item.left < viewport.right && item.top < viewport.bottom);
    if (!rect) return false;
    let left = Math.max(rect.left, viewport.left);
    let right = Math.min(rect.right, viewport.right);
    let top = Math.max(rect.top, viewport.top);
    let bottom = Math.min(rect.bottom, viewport.bottom);
    let opacity = 1;
    for (let current = node; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      opacity *= Number(style.opacity);
      if (style.display === 'none' || style.visibility === 'hidden'
          || style.visibility === 'collapse' || style.contentVisibility === 'hidden'
          || !Number.isFinite(opacity) || opacity <= 0.02) return false;
      if (current === node) continue;
      const clipped = current.getBoundingClientRect();
      if (/(?:hidden|clip|scroll|auto)/.test(style.overflowX)) {
        left = Math.max(left, clipped.left);
        right = Math.min(right, clipped.right);
      }
      if (/(?:hidden|clip|scroll|auto)/.test(style.overflowY)) {
        top = Math.max(top, clipped.top);
        bottom = Math.min(bottom, clipped.bottom);
      }
      if (left >= right || top >= bottom) return false;
    }
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return Boolean(hit && (node.contains(hit) || hit === node.parentElement));
  }
  const selector = 'a[href], button, [role="menuitem"], span, p, div';
  const keywords = ['profile', '个人资料', '個人資料', 'log out', 'sign out', '注销', '退出登录', '登出',
    'log in', 'sign in', '登录', '登入'];
  const keyword = new RegExp(keywords.join('|').replaceAll(' ', '\\s*'), 'i');
  function mayHaveLabel(node) {
    const raw = node.textContent || '';
    if (keyword.test(node.getAttribute('aria-label') || '') || keyword.test(raw)) return true;
    if (!node.childElementCount) return false;
    // A hidden child can interrupt a keyword in textContent but disappear from innerText.
    const text = raw.toLowerCase();
    return keywords.some((word) => {
      let index = -1;
      for (const char of word) {
        if (char === ' ') continue;
        index = text.indexOf(char, index + 1);
        if (index === -1) return false;
      }
      return true;
    });
  }
  function inspectControls(query) {
    const controls = [...document.querySelectorAll(query)]
      .filter((node) => node.matches('a[href], button, [role="menuitem"]') || node.childElementCount === 0)
      .filter(mayHaveLabel)
      .filter(visible);
    const labels = controls.flatMap((node) => [
      node.getAttribute('aria-label') || '',
      typeof node.innerText === 'string' ? node.innerText : node.textContent || '',
    ].map((value) => value.trim()).filter(Boolean));
    const profile = labels.some((label) => /(?:查看您的个人资料|查看个人资料|查看您的個人資料|查看個人資料|view (?:your|my) profile)/i.test(label));
    const logout = labels.some((label) => /^(?:注销|退出登录|登出|log\s*out|sign\s*out)$/i.test(label));
    const signIn = labels.some((label) => /^(?:登录|登入|log\s*in|sign\s*in)$/i.test(label));
    return { profile, logout, signIn };
  }
  const headers = 'header, nav, [role="banner"], [role="navigation"], #header, #headerWrapper, #headerContainer';
  let { profile, logout, signIn } = inspectControls(`:is(${headers}) :is(${selector})`);
  if (!signIn && !(profile && logout)) {
    ({ profile, logout, signIn } = inspectControls(selector));
  }
  if (profile && logout && !signIn) return { state: 'verified' };
  if (signIn && !(profile && logout)) return { state: 'signed_out' };
  return { state: 'unknown' };
}

function createRevisionGate() {
  let revision = 0;
  return {
    current: () => revision,
    begin: () => ++revision,
    isCurrent: (value) => value === revision,
  };
}

function resolveObservedLogin(observed, previouslyVerified) {
  if (observed === 'verified') return { loginState: 'verified', recentlyVerified: true };
  if (observed === 'signed_out') return { loginState: 'signed_out', recentlyVerified: false };
  return { loginState: previouslyVerified ? 'recently_verified' : 'unknown', recentlyVerified: previouslyVerified };
}

module.exports = { inspectSiteLoginState, createRevisionGate, resolveObservedLogin };
