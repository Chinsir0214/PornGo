(() => {
  'use strict';

  const api = window.porngo;
  const disposers = [];
  window.addEventListener('pagehide', () => {
    for (const dispose of disposers.splice(0)) dispose?.();
  }, { once: true });
  const elements = {
    root: document.querySelector('html'),
    appHeader: document.querySelector('.app-header'),
    mainColumn: document.querySelector('.main-column'),
    windowMinimize: document.getElementById('window-minimize'),
    windowMaximize: document.getElementById('window-maximize'),
    windowClose: document.getElementById('window-close'),
    sessionPill: document.getElementById('session-pill'),
    sessionLabel: document.getElementById('session-label'),
    sessionSummary: document.getElementById('session-summary'),
    loginButton: document.getElementById('login-button'),
    themeToggle: document.getElementById('theme-toggle'),
    loginCardButton: document.getElementById('login-card-button'),
    loginHelp: document.getElementById('login-help'),
    logoutButton: document.getElementById('logout-button'),
    credentialsRefresh: document.getElementById('credentials-refresh'),
    credentialsSave: document.getElementById('credentials-save'),
    credentialsFill: document.getElementById('credentials-fill'),
    credentialsDelete: document.getElementById('credentials-delete'),
    deleteCredentialsDialog: document.getElementById('delete-credentials-dialog'),
    deleteCredentialsConfirm: document.getElementById('delete-credentials-confirm'),
    clearSessionConfirm: document.getElementById('clear-session-confirm'),
    deleteCredentialsCancel: document.getElementById('delete-credentials-cancel'),
    notice: document.getElementById('notice'),
    noticeIcon: document.getElementById('notice-icon-use'),
    noticeMessage: document.getElementById('notice-message'),
    noticeClose: document.getElementById('notice-close'),
    parseForm: document.getElementById('parse-form'),
    urlInput: document.getElementById('video-url'),
    urlHelp: document.getElementById('url-help'),
    urlClear: document.getElementById('url-clear'),
    parseButton: document.getElementById('parse-button'),
    videoEmpty: document.getElementById('video-empty'),
    videoDetails: document.getElementById('video-details'),
    performerDetails: document.getElementById('performer-details'),
    performerCount: document.getElementById('performer-selection-count'),
    performerAll: document.getElementById('performer-select-all'),
    performerEntries: document.getElementById('performer-entries'),
    resourceKind: document.getElementById('resource-kind'),
    parsedTitle: document.getElementById('parsed-title'),
    videoMeta: document.getElementById('video-meta'),
    thumbnail: document.getElementById('video-thumbnail'),
    thumbnailPlaceholder: document.getElementById('thumbnail-placeholder'),
    formatRow: document.getElementById('format-row'),
    formatSelect: document.getElementById('format-select'),
    concurrencyCard: document.getElementById('concurrency-card'),
    fragmentConcurrency: document.getElementById('fragment-concurrency'),
    videoConcurrency: document.getElementById('video-concurrency'),
    directoryButton: document.getElementById('directory-button'),
    directoryPath: document.getElementById('directory-path'),
    directoryLabel: document.getElementById('directory-label'),
    downloadButton: document.getElementById('download-button'),
    downloadLabel: document.getElementById('download-label'),
    progressEmpty: document.getElementById('progress-empty'),
    progressContent: document.getElementById('progress-content'),
    progressStatus: document.getElementById('progress-status'),
    progressPercent: document.getElementById('progress-percent'),
    progressTrack: document.getElementById('progress-track'),
    progressFill: document.getElementById('progress-fill'),
    progressItem: document.getElementById('progress-item'),
    progressVideos: document.getElementById('progress-videos'),
    progressDetail: document.getElementById('progress-detail'),
    queueStatus: document.getElementById('queue-status'),
    queueAnnouncement: document.getElementById('queue-announcement'),
    queueToggle: document.getElementById('queue-toggle'),
    queueList: document.getElementById('queue-list'),
    downloadTaskHistory: document.getElementById('download-task-history'),
    downloadTaskList: document.getElementById('download-task-list'),
    progressCard: document.querySelector('.progress-card'),
    cancelButton: document.getElementById('cancel-button'),
    failedDownloads: document.getElementById('failed-downloads'),
    failedBatches: document.getElementById('failed-batches'),
    clearSessionDialog: document.getElementById('clear-session-dialog'),
    clearSessionCancel: document.getElementById('clear-session-cancel')
  };

  const { errorMessage } = window.PornGoRenderer;
  const app = {
    api, elements, disposers,
    authState: '',
    parsedResource: null,
    selectedItemIndices: [],
    concurrencyOptions: null,
    batchVideoConcurrency: '',
    parsing: false,
    parseGeneration: 0,
    parseAuthState: '',
    failedBatches: new Map(),
    queueExpanded: false,
    directoryLoading: true,
    activeTaskId: null,
    queuedTasks: [],
    downloadTasks: new Map(),
    submittingDownload: false,
    cancelling: false,
  };
  window.PornGoRenderer.initShell(app);
  window.PornGoRenderer.initAuth(app);
  window.PornGoRenderer.initResource(app);
  window.PornGoRenderer.initFailed(app);
  window.PornGoRenderer.initQueue(app);
  window.PornGoRenderer.initDownloads(app);

  app.updateControls();
  if (!api || typeof api.sessionStatus !== 'function' || typeof api.onDownloadEvent !== 'function'
      || typeof api.onLoginClosed !== 'function' || typeof api.getDirectory !== 'function') {
    elements.sessionLabel.textContent = '服务不可用';
    elements.sessionSummary.textContent = '服务不可用';
    app.showNotice('无法连接到桌面服务，请重新启动应用。', 'error');
    elements.loginButton.disabled = true;
    elements.loginCardButton.disabled = true;
    elements.parseButton.disabled = true;
    elements.directoryButton.disabled = true;
    return;
  }

  disposers.push(api.onDownloadEvent(app.onDownloadEvent));
  app.connectAccount();
  api.concurrencyOptions().then(app.configureConcurrency).catch((error) => {
    app.configureConcurrency({ fragment: [1, 4], video: [1, 2] });
    app.showNotice(`读取下载并发设置失败，已使用默认设置：${errorMessage(error)}`, 'error');
  });
  elements.directoryLabel.textContent = '正在读取保存目录…';
  api.getDirectory().then((selected) => {
    if (selected) app.setDirectory(selected);
  }).catch((error) => {
    elements.directoryLabel.textContent = '请选择保存目录';
    elements.directoryLabel.title = '';
    app.showNotice(`读取保存目录失败：${errorMessage(error)}`, 'error');
  }).finally(() => {
    app.directoryLoading = false;
    app.updateDownloadControls();
  });
})();
