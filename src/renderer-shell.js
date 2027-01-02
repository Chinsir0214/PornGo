window.PornGoRenderer.initShell = function (app) {
  'use strict';
  const { api, elements, disposers } = app;

  const themeKey = 'porngo.theme';

  function setCreamTheme(enabled) {
    if (enabled) elements.root.dataset.theme = 'cream';
    else delete elements.root.dataset.theme;
    elements.themeToggle.setAttribute('aria-pressed', String(enabled));
    elements.themeToggle.setAttribute('title', enabled ? '切换为经典深紫主题' : '切换为奶白主题');
  }

  try {
    if (window.localStorage.getItem(themeKey) === 'cream') setCreamTheme(true);
  } catch {
  }
  elements.themeToggle.addEventListener('click', () => {
    const enabled = elements.root.dataset.theme !== 'cream';
    setCreamTheme(enabled);
    try {
      window.localStorage.setItem(themeKey, enabled ? 'cream' : 'classic');
    } catch {
    }
  });

  function setWindowState(state) {
    const maximized = Boolean(state && state.maximized);
    elements.windowMaximize.classList.toggle('is-maximized', maximized);
    elements.windowMaximize.setAttribute('aria-label', maximized ? '还原窗口' : '最大化窗口');
    elements.windowMaximize.title = maximized ? '还原' : '最大化';
  }

  if (api) {
    api.windowState().then(setWindowState).catch(() => {});
    disposers.push(api.onWindowState(setWindowState));
    elements.windowMinimize.addEventListener('click', () => api.minimizeWindow().catch(() => {}));
    elements.windowMaximize.addEventListener('click', () => api.toggleMaximizeWindow().then(setWindowState).catch(() => {}));
    elements.windowClose.addEventListener('click', () => api.closeWindow().catch(() => {}));
    elements.appHeader.addEventListener('dblclick', (event) => {
      if (event.target.closest('button, .header-actions, .window-controls')) return;
      api.toggleMaximizeWindow().then(setWindowState).catch(() => {});
    });
  }

  function showNotice(message, kind = 'info') {
    elements.notice.dataset.kind = kind;
    elements.notice.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    elements.notice.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
    elements.noticeIcon.setAttribute('href', '#icon-notice-' + kind);
    elements.noticeMessage.textContent = String(message);
    elements.notice.classList.toggle('repeats-url-help', kind === 'error' &&
      (message === elements.urlHelp.textContent || message === `解析失败：${elements.urlHelp.textContent}`));
    elements.noticeClose.disabled = false;
    elements.noticeClose.hidden = false;
    elements.notice.classList.remove('sr-only');
  }

  function hideNotice() {
    elements.notice.classList.add('sr-only');
    elements.noticeClose.hidden = true;
    elements.noticeMessage.textContent = '';
    elements.noticeClose.disabled = true;
  }

  function updateControls() {
    app.updateParseControls();
    app.updateDownloadControls();
    app.updateAuthControls();
    app.renderQueue();
    app.updateFailedControls();
  }

  elements.noticeClose.addEventListener('click', hideNotice);

  Object.assign(app, {
    showNotice, hideNotice, updateControls,
  });
};
