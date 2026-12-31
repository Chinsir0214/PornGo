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
    for (const button of [elements.loginButton, elements.loginCardButton]) {
      button.disabled = loginBusy || downloadWork;
      button.textContent = loginLabel;
      button.classList.toggle('is-busy', loginBusy);
      button.setAttribute('aria-busy', String(loginBusy));
    }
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
      elements.loginHelp.textContent = '暂无法检查网站登录状态。解析和下载仍会尝试使用已保存的会话。';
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
    elements.loginHelp.textContent = verified ? '网站已确认当前登录。解析和下载会使用已保存的会话。'
      : recent ? '最近已在网站确认登录。解析和下载会使用已保存的会话。'
        : signedOut ? '网站显示未登录。请在网页登录窗口重新登录。'
          : saved ? '登录完成后可自行关闭浏览器。解析和下载会使用已保存的会话。'
            : '在内嵌窗口登录 Pornhub。解析和下载会自动使用该窗口保存的网站会话。';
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
        app.showNotice('登录窗口已打开。登录完成后可自行关闭浏览器。');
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
      app.showNotice('网页登录窗口已关闭，最近确认过登录。解析和下载将使用已保存的会话。', 'success');
    } else if (result.loginState === 'signed_out') {
      app.showNotice('网页登录窗口已关闭，网站显示未登录。需要账号的视频请重新登录。');
    } else if (result.loginState === 'error') {
      app.showNotice('网页登录窗口已关闭，暂无法确认网站数据。解析和下载仍会尝试使用当前会话。');
    } else if (result.cookieCount > 0) {
      app.showNotice('网页登录窗口已关闭，网站数据已保存。解析和下载将使用当前会话。');
    } else {
      app.showNotice('内嵌网页登录窗口已关闭，尚无网站数据。');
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
      app.showNotice(action === 'save' ? '账号密码已加密保存到本机。请返回网页登录窗口确认并提交登录。'
        : action === 'fill' ? '已填入账号密码，请在网页登录窗口确认并提交登录。'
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
  elements.loginCardButton.addEventListener('click', openLogin);
  elements.credentialsRefresh.addEventListener('click', refreshCredentials);
  elements.credentialsSave.addEventListener('click', () => changeCredentials('save'));
  elements.credentialsFill.addEventListener('click', () => changeCredentials('fill'));
  bindConfirmation(elements.credentialsDelete, elements.deleteCredentialsDialog,
    elements.deleteCredentialsCancel, () => changeCredentials('delete'),
    () => elements.credentialsSave.disabled ? elements.loginButton : elements.credentialsSave);
  bindConfirmation(elements.logoutButton, elements.clearSessionDialog, elements.clearSessionCancel, logout, elements.loginButton);

  Object.assign(app, { updateAuthControls, connectAccount });
};
