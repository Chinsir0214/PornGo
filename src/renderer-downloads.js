window.PornGoRenderer.initDownloads = function (app) {
  'use strict';
  const { api, elements } = app;
  const { batchCounts, errorMessage, downloadStates, terminalDownloadStates, setText } = window.PornGoRenderer;

  let directory = '';
  let selectingDirectory = false;

  let activeDownloadResource = null;
  const pendingDownloadEvents = [];
  let activeVideoRows = new Map();

  function updateDownloadControls() {
    const downloadWork = hasDownloadWork();
    elements.directoryButton.disabled = app.directoryLoading || selectingDirectory;
    elements.fragmentConcurrency.disabled = !app.concurrencyOptions;
    elements.videoConcurrency.disabled = !app.concurrencyOptions || !app.parsedResource || app.parsedResource.kind === 'video';
    elements.downloadButton.disabled = !app.concurrencyOptions || !app.parsedResource || !directory
      || (app.parsedResource.kind === 'pornstar' && !app.selectedItemIndices.length)
      || !elements.formatSelect.value || app.parsing || app.submittingDownload;
    elements.downloadLabel.textContent = app.submittingDownload ? '正在加入…'
      : downloadWork ? '加入下载队列' : '开始下载';
    elements.downloadButton.classList.toggle('is-busy', app.submittingDownload);
    elements.downloadButton.setAttribute('aria-busy', String(app.submittingDownload));
    elements.cancelButton.hidden = !app.activeTaskId && !app.cancelling;
    elements.cancelButton.disabled = !app.activeTaskId || app.cancelling;
    elements.cancelButton.textContent = app.cancelling ? '正在取消…' : '取消下载';
    updateProgressCardState();
  }

  function updateProgressCardState() {
    const retrying = app.activeTaskId && !app.cancelling && app.downloadTasks.get(app.activeTaskId)?.state === 'retry';
    elements.progressCard.dataset.state = retrying ? 'retrying' : hasDownloadWork() ? 'running'
      : elements.progressContent.hidden ? 'idle' : 'finished';
  }

  function setProgress(percent, status, detail) {
    const numeric = Number(percent);
    const bounded = Number.isFinite(numeric) ? Math.max(0, Math.min(100, numeric)) : 0;
    elements.progressEmpty.hidden = true;
    elements.progressContent.hidden = false;
    setText(elements.progressStatus, status);
    setText(elements.progressPercent, `${Math.round(bounded)}%`);
    elements.progressFill.style.width = `${bounded}%`;
    elements.progressTrack.setAttribute('aria-valuenow', String(Math.round(bounded)));
    setText(elements.progressDetail, detail);
  }

  function setProgressItem(event = {}) {
    const resource = activeDownloadResource;
    if (!resource || resource.kind === 'video') {
      elements.progressItem.hidden = true;
      setText(elements.progressItem, '');
      return;
    }
    const activeVideos = event.activeVideos || [];
    if (activeVideos.length > 1) {
      // Keep the headline steady during concurrent downloads; the rows below show each video's live status.
      setText(elements.progressItem, `当前并发下载：${activeVideos.length} 条视频`);
      elements.progressItem.hidden = false;
      return;
    }
    const activeVideo = activeVideos[0];
    const count = event.itemCount || resource.entryCount;
    const index = event.itemIndex || activeVideo?.itemIndex;
    const position = index ? `第 ${index} / ${count} 条` : `共 ${count} 条`;
    const title = event.currentTitle || activeVideo?.title;
    const retry = event.attempt > 1
      ? ` · 第 ${event.attempt}/${event.maxAttempts} 次尝试` : '';
    setText(elements.progressItem, title ? `${position} · ${title}${retry}` : `${position}${retry}`);
    elements.progressItem.hidden = false;
  }

  function finishProgressItem(counts) {
    const resource = activeDownloadResource;
    if (!resource || resource.kind === 'video') return;
    const parts = [`共 ${resource.entryCount} 条`, counts].filter(Boolean);
    elements.progressItem.textContent = parts.join(' · ');
    elements.progressItem.hidden = false;
  }

  function setDirectory(selected) {
    directory = selected;
    elements.directoryLabel.textContent = selected;
    elements.directoryLabel.title = selected;
    elements.directoryPath.classList.add('has-value');
    delete elements.directoryPath.dataset.invalid;
  }

  async function selectDirectory() {
    if (app.directoryLoading || selectingDirectory) return;
    selectingDirectory = true;
    updateDownloadControls();
    try {
      const selected = await api.selectDirectory();
      if (selected) setDirectory(selected);
    } catch (error) {
      app.showNotice(`选择文件夹失败：${errorMessage(error)}`, 'error');
    } finally {
      selectingDirectory = false;
      updateDownloadControls();
    }
  }

  function activateDownload(task) {
    delete elements.progressCard.dataset.outcome;
    app.activeTaskId = task.taskId;
    activeDownloadResource = task.resource;
    task.state = 'downloading';
    app.addTaskToHistory(task);
    app.cancelling = false;
    setProgress(0, '正在下载', '正在连接媒体服务器…');
    setProgressItem();
    renderActiveVideos([]);
    app.updateControls();
  }

  function hasDownloadWork() {
    return Boolean(app.activeTaskId || app.queuedTasks.length || app.submittingDownload);
  }

  async function startDownload() {
    if (!app.concurrencyOptions || !app.parsedResource || !directory || !elements.formatSelect.value
        || app.parsing || app.submittingDownload) return;
    const resource = app.parsedResource;
    if (resource.kind === 'pornstar' && !app.selectedItemIndices.length) return;
    const request = {
      snapshotId: resource.snapshotId,
      formatId: elements.formatSelect.value,
      fragmentConcurrency: Number(elements.fragmentConcurrency.value),
      videoConcurrency: resource.kind === 'video' ? app.concurrencyOptions.video[0] : Number(app.batchVideoConcurrency),
      directory,
    };
    if (resource.kind === 'pornstar') {
      request.itemIndices = app.selectedItemIndices;
      await submitDownload(request, { kind: resource.kind, title: resource.title, entryCount: app.selectedItemIndices.length });
    } else {
      await submitDownload(request, resource);
    }
  }

  async function submitDownload(request, resource, retry = false) {
    const wasIdle = !hasDownloadWork();
    if (!retry) delete elements.directoryPath.dataset.invalid;
    app.submittingDownload = true;
    app.hideNotice();
    if (wasIdle) {
      delete elements.progressCard.dataset.outcome;
      setProgress(0, '准备下载', '正在创建下载任务…');
      setProgressItem();
    }
    app.updateControls();
    try {
      const task = await (retry ? api.retryDownload(request) : api.download(request));
      if (retry && app.failedBatches.has(request.taskId)) app.applyFailedBatch(task);
      const items = new Map((task.items || []).map((item) => [item.itemIndex, { ...item, state: 'queued' }]));
      const { kind, title, entryCount } = resource;
      const downloadTask = { taskId: task.taskId, resource: { kind, title, entryCount }, retry, items, state: 'queued' };
      app.downloadTasks.set(task.taskId, downloadTask);
      app.queuedTasks.push(downloadTask);
      const earlyEvents = pendingDownloadEvents.filter((event) => event.taskId === task.taskId);
      if (task.queued && earlyEvents.length === 0) {
        app.showNotice('已加入下载队列，前方还有 ' + (task.queuePosition - 1) + ' 个任务。', 'success');
      }
      for (const event of earlyEvents) onDownloadEvent(event);
    } catch (error) {
      const message = errorMessage(error);
      if (!retry && request.directory === directory && /保存目录|下载路径|目录/.test(message)) {
        elements.directoryPath.dataset.invalid = 'true';
      }
      const startupFailed = wasIdle && !app.activeTaskId && app.queuedTasks.length === 0;
      if (startupFailed) {
        elements.progressCard.dataset.outcome = 'failed';
        setProgress(0, '启动失败', message);
      }
      app.showNotice((startupFailed ? '启动失败：' : '加入下载队列失败：') + message, 'error');
    } finally {
      app.submittingDownload = false;
      pendingDownloadEvents.length = 0;
      app.updateControls();
    }
  }

  async function cancelDownload() {
    const taskId = app.activeTaskId;
    if (!taskId || app.cancelling) return;

    const task = app.downloadTasks.get(taskId);
    app.cancelling = true;
    app.renderTaskSummary(task);
    elements.progressStatus.textContent = '正在取消';
    elements.progressDetail.textContent = '正在停止下载任务…';
    app.updateControls();
    try {
      if (await api.cancel(taskId) !== false) return;
      throw new Error('该任务已结束。');
    } catch (error) {
      if (app.activeTaskId !== taskId) return;
      app.cancelling = false;

      app.renderTaskSummary(task);
      if (task.latestActivity) renderDownloadActivity(task.latestActivity);
      else setProgress(task.percent || 0, '正在下载', '正在连接媒体服务器…');
      app.showNotice(`取消下载失败：${errorMessage(error)}`, 'error');
      app.updateControls();
    }
  }

  function renderActiveVideos(videos = []) {
    const nextRows = new Map();
    for (const video of videos) {
      let controls = activeVideoRows.get(video.itemIndex);
      if (!controls) {
        const row = document.createElement('div');
        row.className = 'download-list-row progress-video';
        row.dataset.testid = 'progress-item';
        row.setAttribute('role', 'listitem');
        const title = document.createElement('span');
        title.className = 'progress-video-title';
        const speed = document.createElement('span');
        speed.className = 'progress-video-speed';
        const eta = document.createElement('span');
        eta.className = 'progress-video-eta';
        row.append(title, speed, eta);
        controls = { row, title, speed, eta };
      }
      const title = video.title || '未命名视频';
      const speed = video.speed || '测速中…';
      const eta = video.eta ? `剩余 ${video.eta}` : '';
      setText(controls.title, `第 ${video.itemIndex} 条 · ${title}`);
      setText(controls.speed, speed);
      setText(controls.eta, eta);
      controls.eta.hidden = !eta;
      nextRows.set(video.itemIndex, controls);
    }
    const children = elements.progressVideos.children;
    const rows = [...nextRows.values()].map(({ row }) => row);
    if (children.length !== rows.length || rows.some((row, index) => children[index] !== row)) {
      elements.progressVideos.replaceChildren(...rows);
    }
    elements.progressVideos.hidden = rows.length === 0;
    activeVideoRows = nextRows;
  }

  function onDownloadEvent(event) {
    if (event.taskId !== app.activeTaskId) {
      const queuedIndex = app.queuedTasks.findIndex((task) => task.taskId === event.taskId);
      if (queuedIndex < 0) {
        // The first event can arrive before the download IPC reply.
        if (app.submittingDownload && !app.downloadTasks.has(event.taskId)) pendingDownloadEvents.push(event);
        return;
      }
      if (event.type === 'started' && !app.activeTaskId) {
        const [task] = app.queuedTasks.splice(queuedIndex, 1);
        task.percent = event.percent;
        activateDownload(task);
      } else if (terminalDownloadStates.includes(event.type)) {
        const [task] = app.queuedTasks.splice(queuedIndex, 1);
        app.updateTaskDetails(task, event);
        app.addTaskToHistory(task);
        app.recordFinishedTask(task.taskId);
        app.applyFailedBatch(event);
        app.updateControls();
      }
      return;
    }
    if (event.type === 'started') return;
    const task = app.downloadTasks.get(event.taskId);
    app.updateTaskDetails(task, event);
    if (event.type === 'progress' || event.type === 'retry') {
      if (!app.cancelling) renderDownloadActivity(event);
    } else {
      finishDownload(event);
    }
  }

  function renderDownloadActivity(event) {
    const activeVideos = event.activeVideos || [];
    updateProgressCardState();
    renderActiveVideos(activeVideos);
    const activeCount = activeVideos.length;
    const parts = [
      activeCount === 1 ? '同时下载 1 条' : '',
      event.retryCount > 0 ? `${event.retryCount} 条等待重试` : '',
    ];
    if (event.type === 'retry') parts.push(activeCount > 0 ? '失败项已加入重试队列' : '等待重试任务启动');
    const detail = parts.filter(Boolean).join(' · ') || (activeCount > 1 ? '' : event.message || '正在下载…');
    setProgress(event.percent, downloadStates[app.downloadActivityState(event, activeCount)], detail);
    setProgressItem(event);
  }

  function finishDownload(event) {
    const batch = activeDownloadResource?.kind !== 'video';
    const counts = batch ? batchCounts(event) : '';
    if (event.type === 'completed') {
      const count = batch ? Number(event.completedCount ?? activeDownloadResource?.entryCount) : 0;
      const summary = count > 0 ? `${count} 条视频已保存到所选文件夹。` : '文件已保存到所选文件夹。';
      setProgress(100, '下载完成', event.message || summary);
      app.showNotice(count > 0 ? `${count} 条视频下载完成。` : '下载完成。', 'success');
    } else if (event.type === 'partial') {
      const message = event.message || '部分视频未能下载。';
      setProgress(event.percent ?? 100, '部分完成', message);
      app.showNotice(`批量下载部分完成：${[counts, message].filter(Boolean).join(' · ')}`, 'error');
    } else if (event.type === 'failed') {
      const message = event.message || '下载过程中发生错误。';
      setProgress(event.percent, '下载失败', message);
      app.showNotice(`下载失败：${[counts, message].filter(Boolean).join(' · ')}`, 'error');
    } else if (event.type === 'cancelled') {
      setProgress(event.percent, '已取消', event.message || '下载任务已取消。');
    } else {
      return;
    }
    elements.progressCard.dataset.outcome = event.type;
    app.applyFailedBatch(event);
    app.recordFinishedTask(event.taskId);
    finishProgressItem(counts);
    renderActiveVideos([]);
    app.activeTaskId = null;
    activeDownloadResource = null;
    app.cancelling = false;
    app.updateControls();
    if (event.type === 'cancelled') setText(elements.queueAnnouncement, event.message || '下载任务已取消。');
  }

  elements.directoryButton.addEventListener('click', selectDirectory);
  elements.downloadButton.addEventListener('click', startDownload);
  elements.cancelButton.addEventListener('click', cancelDownload);
  elements.queueToggle.addEventListener('click', () => {
    app.queueExpanded = !app.queueExpanded;
    app.renderQueue();
  });

  Object.assign(app, {
    updateDownloadControls, setDirectory, hasDownloadWork, submitDownload, onDownloadEvent,
  });
};
