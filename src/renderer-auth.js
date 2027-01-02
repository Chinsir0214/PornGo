window.PornGoRenderer.initAuth = function (app) {
  'use strict';
  const { api, elements, disposers } = app;
  const { errorMessage, createRevisionGuard, bindConfirmation } = window.PornGoRenderer;

  let loginBusy = false;
  let loginWindowOpen = false;
  const acceptLoginWindowRevision = createRevisionGuard();
  let credentialsRevision = 0;
  let credentialsReady = false;
  let credentialsAvailable = false;
  let credentialsSaved = false;
  let credentialsUnreadable = false;
  let credentialsBusy = false;
  const acceptAuthRevision = createRevisionGuard();

  function updateAuthControls() {
    const downloadWork = app.hasDownloadWork();
    const loginLabel = loginBusy ? '正在打开…' : loginWindowOpen ? '显示登录窗口' : '内嵌网页登录';
    elements.loginButton.disabled = loginBusy || downloadWork;
    elements.loginButton.textContent = loginLabel;
    elements.loginButton.classList.toggle('is-busy', loginBusy);
    elements.loginButton.setAttribute('aria-busy', String(loginBusy));
    elements.logoutButton.disabled = loginBusy || downloadWork;
    const credentialsLocked = !credentialsReady || credentialsBusy || loginBusy || downloadWork;
    elements.credentialsSave.disabled = credentialsLocked || !credentialsAvailable || !loginWindowOpen;
    elements.credentialsSave.textContent = credentialsSaved ? '更新网页登录账号密码' : '保存网页登录账号密码';
    elements.credentialsSave.setAttribute('aria-busy', String(credentialsBusy));
    elements.credentialsFill.hidden = !credentialsSaved;
    elements.credentialsFill.disabled = credentialsLocked || !credentialsAvailable || credentialsUnreadable || !credentialsSaved || !loginWindowOpen;
    elements.credentialsDelete.hidden = !credentialsSaved;
    elements.credentialsDelete.disabled = credentialsLocked || !credentialsSaved;
    elements.deleteCredentialsConfirm.disabled = elements.credentialsDelete.hidden || elements.credentialsDelete.disabled;
    elements.clearSessionConfirm.disabled = elements.logoutButton.hidden || elements.logoutButton.disabled;
  }

  function setSession(result) {
    const saved = result.cookieCount > 0;
    app.authState = result.loginState + '/' + saved;
    if (result.loginState === 'error') {
      elements.sessionPill.dataset.state = 'unverified';
      elements.sessionLabel.textContent = '暂无法读取会话';
      elements.sessionSummary.textContent = '状态暂不可用';
      elements.sessionSummary.dataset.state = 'unverified';
      elements.logoutButton.hidden = true;
      updateAuthControls();
      return;
    }
    const verified = saved && result.loginState === 'verified';
    const recent = saved && result.loginState === 'recently_verified';
    const signedOut = saved && result.loginState === 'signed_out';
    const state = verified ? 'verified' : recent ? 'recently-verified' : saved ? 'unverified' : 'empty';
    elements.sessionPill.dataset.state = state;
    elements.sessionLabel.textContent = verified ? '网站已确认登录'
      : recent ? '最近确认登录' : signedOut ? '网站显示未登录'
        : saved ? '内嵌会话已保存' : '内嵌会话未保存';
    elements.sessionSummary.textContent = verified ? '已登录'
      : recent ? '最近确认登录' : signedOut ? '未登录 · 网站数据已保存'
        : saved ? '会话已保存 · 登录状态待确认' : '尚未保存';
    elements.sessionSummary.dataset.state = state;
    elements.logoutButton.hidden = !saved;
    updateAuthControls();
  }

  function applySessionStatus(result) {
    if (!acceptAuthRevision(result.revision)) return false;
    setSession(result);
    return true;
  }

  function applyLoginWindowState(state) {
    if (!acceptLoginWindowRevision(state.revision)) return false;
    loginWindowOpen = state.windowOpen;
    updateAuthControls();
    return true;
  }

  async function openLogin() {
    if (loginBusy) return;
    loginBusy = true;
    updateAuthControls();
    try {
      const result = await api.openLogin();
      if (applyLoginWindowState(result) && loginWindowOpen) {
        app.showNotice('登录窗口已打开。');
      }
    } catch (error) {
      app.showNotice(`打开登录窗口失败：${errorMessage(error)}`, 'error');
    } finally {
      loginBusy = false;
      updateAuthControls();
    }
  }

  function onLoginClosed(result) {
    if (!applySessionStatus(result)) return;

    if (!app.hasDownloadWork() && app.parseAuthState !== app.authState && (app.parsedResource || app.parsing)) {
      app.parseGeneration++;
      app.parsing = false;
      app.clearResource();
    }
    if (result.loginState === 'recently_verified') {
      app.showNotice('最近确认过登录。', 'success');
    } else if (result.loginState === 'error') {
      app.showNotice('暂无法确认登录状态。', 'error');
    } else {
      app.showNotice(elements.sessionLabel.textContent);
    }
    updateAuthControls();
  }

  async function logout() {
    if (loginBusy) return;
    loginBusy = true;
    updateAuthControls();
    try {
      const result = await api.logout();
      if (!applySessionStatus(result)) return;
      app.parseGeneration++;
      app.parsing = false;
      app.clearResource();
      app.showNotice('内嵌窗口会话已清除。', 'success');
    } catch (error) {
      app.showNotice(`清除会话失败：${errorMessage(error)}`, 'error');
    } finally {
      loginBusy = false;
      updateAuthControls();
    }
  }

  function setCredentialsStatus(result) {
    elements.credentialsRefresh.hidden = true;
    credentialsReady = true;
    credentialsAvailable = Boolean(result && result.available);
    credentialsSaved = Boolean(result && result.saved);
    credentialsUnreadable = Boolean(result && result.error);
    updateAuthControls();
  }

  async function refreshCredentials() {
    const revision = ++credentialsRevision;
    elements.credentialsRefresh.disabled = true;
    try {
      const result = await api.credentialsStatus();
      if (revision === credentialsRevision) setCredentialsStatus(result);
    } catch (error) {
      if (revision !== credentialsRevision) return;
      elements.credentialsRefresh.hidden = false;
      app.showNotice(`读取保存的账号密码失败：${errorMessage(error)}`, 'error');
    } finally {
      if (revision === credentialsRevision) elements.credentialsRefresh.disabled = false;
    }
  }

  function connectAccount() {
    disposers.push(api.onLoginClosed(onLoginClosed));
    disposers.push(api.onLoginWindowChanged(applyLoginWindowState));
    disposers.push(api.onSessionStatusChanged(applySessionStatus));
    disposers.push(api.onCredentialsChanged((result) => {
      credentialsRevision++;
      setCredentialsStatus(result);
    }));
    refreshCredentials();
    api.sessionStatus().then(applySessionStatus).catch((error) => {
      if (app.authState) return;
      setSession({ loginState: 'error' });
      app.showNotice(`读取会话失败：${errorMessage(error)}`, 'error');
    });
  }

  async function changeCredentials(action) {
    if (credentialsBusy || loginBusy || app.hasDownloadWork() || !credentialsReady) return;
    if (action !== 'delete' && (!credentialsAvailable || !loginWindowOpen)) return;
    if (action !== 'save' && !credentialsSaved) return;
    if (action === 'fill' && credentialsUnreadable) return;
    const method = action === 'save' ? 'saveCredentials'
      : action === 'fill' ? 'fillCredentials' : 'deleteCredentials';
    credentialsBusy = true;
    updateAuthControls();
    try {
      const result = await api[method]();
      if (action === 'fill' && (!result || result.filled !== true)) {
        throw new Error('网页登录状态已变化，请等待登录页加载后重试。');
      }
      app.showNotice(action === 'save' ? '账号密码已加密保存到本机。'
        : action === 'fill' ? '已填入账号密码，请确认登录。'
          : '保存的账号密码已删除。当前网站会话仍会保留。', 'success');
    } catch (error) {
      const label = action === 'save' ? '保存账号密码' : action === 'fill' ? '填充账号密码' : '删除账号密码';
      app.showNotice(`${label}失败：${errorMessage(error)}`, 'error');
    } finally {
      credentialsBusy = false;
      updateAuthControls();
    }
  }

  elements.loginButton.addEventListener('click', openLogin);
  elements.accountPanel.addEventListener('beforetoggle', (event) => {
    elements.accountToggle.setAttribute('aria-expanded', String(event.newState === 'open'));
  });
  elements.accountPanel.addEventListener('click', (event) => {
    if (event.target.closest('button') && elements.accountPanel.matches(':popover-open')) {
      elements.accountPanel.hidePopover();
      elements.accountToggle.focus();
    }
  });
  elements.credentialsRefresh.addEventListener('click', refreshCredentials);
  elements.credentialsSave.addEventListener('click', () => changeCredentials('save'));
  elements.credentialsFill.addEventListener('click', () => changeCredentials('fill'));
  bindConfirmation(elements.credentialsDelete, elements.deleteCredentialsDialog,
    elements.deleteCredentialsCancel, () => changeCredentials('delete'),
    elements.loginButton, elements.accountToggle);
  bindConfirmation(elements.logoutButton, elements.clearSessionDialog, elements.clearSessionCancel,
    logout, elements.loginButton, elements.accountToggle);

  Object.assign(app, { updateAuthControls, connectAccount });
};
