window.PornGoRenderer.initQueue = function (app) {
  'use strict';
  const { api, elements } = app;
  const { batchCounts, errorMessage, kindNames, downloadStates, terminalDownloadStates, setText, createIcon } = window.PornGoRenderer;

  const queueRows = new Map();
  const cancellingQueuedTasks = new Set();
  const finishedTaskIds = [];

  function renderQueue() {
    const count = app.queuedTasks.length;
    const status = `排队等待：${count} 个任务`;
    const queueIds = new Set(app.queuedTasks.map((task) => task.taskId));
    let lostFocusIndex = null;
    for (const [taskId, controls] of queueRows) {
      if (queueIds.has(taskId)) continue;
      if (document.activeElement === controls.remove) lostFocusIndex = controls.index;
      controls.row.remove();
      queueRows.delete(taskId);
    }
    if (count === 0) app.queueExpanded = false;
    const toggleFocused = document.activeElement === elements.queueToggle;
    elements.queueToggle.hidden = count === 0;
    if (count === 0 && toggleFocused) elements.progressStatus.focus({ preventScroll: true });
    setText(elements.queueStatus, status);
    setText(elements.queueAnnouncement, status);
    elements.queueToggle.setAttribute('aria-expanded', String(app.queueExpanded));
    elements.queueList.hidden = count === 0 || !app.queueExpanded;
    app.queuedTasks.forEach((task, index) => {
      let controls = queueRows.get(task.taskId);
      if (!controls) {
        const row = document.createElement('div');
        row.className = 'download-list-row queue-row';
        row.dataset.testid = 'queue-item';
        row.setAttribute('role', 'listitem');
        const title = document.createElement('span');
        title.className = 'queue-row-title';
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'button button-outline queue-row-remove';
        remove.addEventListener('click', () => removeQueuedTask(task.taskId));
        row.append(title, remove);
        if (task.items.size) {
          task.view = createTaskDetails(task, true);
          row.append(task.view.details);
        }
        elements.queueList.append(row);
        controls = { row, title, remove };
        queueRows.set(task.taskId, controls);
      }
      const { title, remove } = controls;
      controls.index = index;
      const resource = task.resource;
      const name = resource.title || `下载任务 ${index + 1}`;
      const kind = kindNames[resource.kind] || '下载';
      title.textContent = `${index + 1}. ${kind} · ${name}`;
      const removing = cancellingQueuedTasks.has(task.taskId);
      remove.textContent = removing ? '移除中…' : '移除';
      remove.setAttribute('aria-disabled', String(removing));
      remove.setAttribute('aria-label', `${removing ? '正在从队列移除' : '从队列移除'}：${name}`);
    });
    if (lostFocusIndex !== null) {
      const next = app.queuedTasks[Math.min(lostFocusIndex, count - 1)];
      const target = next ? queueRows.get(next.taskId).remove
        : !elements.cancelButton.disabled ? elements.cancelButton : elements.progressStatus;
      target.focus();
    }
  }

  function createTaskDetails(task, queued = false) {
    const details = document.createElement('details');
    details.className = 'download-task-details';
    const summary = document.createElement('summary');
    const title = document.createElement('span');
    title.className = 'download-task-title';
    const status = document.createElement('span');
    status.className = 'download-task-status';
    const disclosure = createIcon('chevron-down', 'download-task-summary-icon');
    const meta = document.createElement('span');
    meta.className = 'download-task-meta';
    meta.append(status, disclosure);
    summary.append(title, meta);
    const error = document.createElement('p');
    error.className = 'download-task-error';
    error.hidden = true;
    const items = document.createElement('ul');
    items.className = 'download-task-items';
    details.append(summary, error, items);
    const view = { details, summary, title, status, error, items, rows: new Map() };
    if (queued) {
      title.textContent = `视频明细 · ${task.items.size} 条`;
      status.hidden = true;
    }
    details.addEventListener('toggle', () => {
      if (!details.open || view.rows.size) return;
      for (const item of task.items.values()) renderTaskItem(view, item);
    });
    return view;
  }

  function renderTaskItem(view, item) {
    if (!view) return;
    let controls = view.rows.get(item.itemIndex);
    if (!controls) {
      if (!view.details.open) return;
      const row = document.createElement('li');
      const title = document.createElement('strong');
      const status = document.createElement('span');
      status.className = 'download-task-status';
      const progress = document.createElement('progress');
      progress.max = 100;
      const error = document.createElement('span');
      error.className = 'download-task-error';
      const file = document.createElement('span');
      file.className = 'download-task-file';
      row.append(title, status, progress, error, file);
      view.items.append(row);
      controls = { title, status, progress, error, file };
      view.rows.set(item.itemIndex, controls);
    }
    setText(controls.title, `${item.itemIndex}. ${item.title || '未命名视频'}`);
    controls.status.dataset.state = item.state;
    const percent = Number.isFinite(item.percent) ? Math.round(item.percent) : null;
    setText(controls.status, [downloadStates[item.state], percent === null ? '' : `${percent}%`,
      item.attempt > 1 ? `第 ${item.attempt}/${item.maxAttempts} 次尝试` : '',
      item.speed, item.eta ? `剩余 ${item.eta}` : ''].filter(Boolean).join(' · '));
    controls.progress.hidden = percent === null || item.state !== 'downloading';
    if (!controls.progress.hidden) {
      controls.progress.value = percent;
      controls.progress.setAttribute('aria-label', `${item.title || '未命名视频'}的下载进度`);
    }
    setText(controls.error, item.error || '');
    controls.error.hidden = !item.error;
    setText(controls.file, item.fileName || '');
    controls.file.hidden = !item.fileName || item.fileName === item.title;
  }

  function renderTaskSummary(task) {
    const { view } = task;
    const count = task.items.size || task.resource.entryCount;
    const showPercent = Number.isFinite(task.percent)
      && (!terminalDownloadStates.includes(task.state) || task.state === 'completed');
    const videoTitle = task.resource.kind === 'video' ? task.items.get(1)?.title : '';
    setText(view.title, videoTitle || task.resource.title || '未命名下载任务');
    const state = task.taskId === app.activeTaskId && app.cancelling && !terminalDownloadStates.includes(task.state) ? 'cancelling' : task.state;
    view.status.dataset.state = state;
    setText(view.status, [task.retry ? '重新下载' : '', downloadStates[state],
      count > 0 ? `${count} 条` : '', showPercent ? `${Math.round(task.percent)}%` : '',
      task.counts].filter(Boolean).join(' · '));
    setText(view.error, task.error || '');
    view.error.hidden = !task.error || (task.state !== 'cancelled'
      && Array.from(task.items.values()).some((item) => item.error === task.error));
  }

  function addTaskToHistory(task) {
    const row = document.createElement('li');
    const hadFocus = task.view && document.activeElement === task.view.summary;
    task.view ||= createTaskDetails(task);
    task.view.status.hidden = false;
    renderTaskSummary(task);
    row.append(task.view.details);
    elements.downloadTaskList.append(row);
    elements.downloadTaskHistory.hidden = false;
    if (hadFocus) task.view.summary.focus();
  }

  function recordFinishedTask(taskId) {
    finishedTaskIds.push(taskId);
    if (finishedTaskIds.length <= 50) return;
    const oldest = finishedTaskIds.shift();
    app.downloadTasks.get(oldest)?.view?.details.parentElement?.remove();
    app.downloadTasks.delete(oldest);
  }

  function downloadActivityState(event, active) {
    return active === 0 && (event.retryCount > 0 || event.type === 'retry') ? 'retry' : 'downloading';
  }

  function updateTaskDetails(task, event) {
    const item = event.itemUpdate;
    if (item && task.items.has(item.itemIndex)) {
      const previous = task.items.get(item.itemIndex);
      const next = { ...item, title: item.title || previous.title };
      task.items.set(item.itemIndex, next);
      if (task.view?.rows.has(next.itemIndex)) {
        renderTaskItem(task.view, next);
      }
    }
    if (Number.isFinite(event.percent)) task.percent = event.percent;
    if (task.items.size > 1) task.counts = batchCounts(event);
    if (terminalDownloadStates.includes(event.type)) {
      task.state = event.type;
      task.error = ['failed', 'partial', 'cancelled'].includes(event.type) ? event.message : '';
      for (const item of task.items.values()) {
        if (terminalDownloadStates.includes(item.state)) continue;
        item.state = event.type === 'partial' ? 'failed' : event.type;
        item.speed = '';
        item.eta = '';
        if (item.state === 'failed') item.error = event.message;
        if (item.state === 'completed') item.percent = 100;
        if (task.view?.rows.has(item.itemIndex)) renderTaskItem(task.view, item);
      }
    } else if (['progress', 'retry'].includes(event.type)) {
      task.latestActivity = event;
      const activeVideos = event.activeVideos || [];
      task.state = downloadActivityState(event, activeVideos.length);
    }
    if (task.view && task.state !== 'queued') renderTaskSummary(task);
  }

  async function removeQueuedTask(taskId) {
    if (cancellingQueuedTasks.has(taskId)
        || !app.queuedTasks.some((task) => task.taskId === taskId)) return;
    cancellingQueuedTasks.add(taskId);
    renderQueue();
    try {
      const removed = await api.removeQueued(taskId);
      if (!removed && app.activeTaskId === taskId) app.showNotice('该任务已开始下载，无法从等待队列移除。');
    } catch (error) {
      app.showNotice(`移除排队任务失败：${errorMessage(error)}`, 'error');
    } finally {
      cancellingQueuedTasks.delete(taskId);
      renderQueue();
    }
  }

  Object.assign(app, {
    renderQueue, renderTaskSummary, addTaskToHistory, recordFinishedTask, downloadActivityState, updateTaskDetails,
  });
};
