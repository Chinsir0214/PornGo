'use strict';

// This runs in the embedded site's page. Only a visible profile/logout pair
// confirms login; the site's anonymous header also includes an account menu.
function inspectSiteLoginState() {
  function visible(node) {
    if (!node.isConnected || node.closest('[aria-hidden="true"], [inert]')) return false;
    const style = getComputedStyle(node);
    if (style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.right <= 0 || rect.bottom <= 0
        || rect.left >= window.innerWidth || rect.top >= window.innerHeight) return false;
    const hit = document.elementFromPoint(
      (Math.max(0, rect.left) + Math.min(window.innerWidth, rect.right)) / 2,
      (Math.max(0, rect.top) + Math.min(window.innerHeight, rect.bottom)) / 2);
    return hit && node.contains(hit);
  }
  const selector = 'a[href], button, [role="menuitem"], span, p, div';
  const keywords = ['profile', '个人资料', '個人資料', 'log out', 'sign out', '注销', '退出登录', '登出',
    'log in', 'sign in', '登录', '登入'];
  const keyword = new RegExp(keywords.join('|').replaceAll(' ', '\\s*'), 'i');
  function inspectControls(query) {
    const controls = [...document.querySelectorAll(query)]
      .filter((node) => node.matches('a[href], button, [role="menuitem"]') || node.childElementCount === 0)
      .filter((node) => keyword.test(node.textContent) || keyword.test(node.getAttribute('aria-label')))
      .filter(visible);
    const labels = controls.flatMap((node) => [
      node.getAttribute('aria-label') || '',
      node.innerText || '',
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
