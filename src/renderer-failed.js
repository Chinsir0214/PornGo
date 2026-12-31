window.PornGoRenderer.initFailed = function (app) {
  'use strict';
  const { elements } = app;
  const { formatQuality, setText } = window.PornGoRenderer;

  function updateFailedControls() {
    for (const batch of app.failedBatches.values()) {
      if (!batch.controls) continue;
      const available = batch.items.filter((item) => !item.pending);
      const selected = available.filter((item) => batch.selected.has(item.itemIndex)).length;
      batch.controls.all.disabled = app.submittingDownload || available.length === 0;
      batch.controls.all.checked = available.length > 0 && selected === available.length;
      batch.controls.all.indeterminate = selected > 0 && selected < available.length;
      batch.controls.retry.disabled = app.submittingDownload || selected === 0;
      batch.controls.retry.textContent = selected > 0 ? `重新下载选中项（${selected}）` : '重新下载选中项';
      for (const item of batch.items) {
        batch.controls.rows.get(item.itemIndex).checkbox.disabled = app.submittingDownload || item.pending;
      }
    }
  }

  function applyFailedBatch({ failedBatch: snapshot, evictedFailedBatchIds = [] }) {
    const current = snapshot && snapshot.revision > (app.failedBatches.get(snapshot.taskId)?.revision ?? -1);
    let removedIds = evictedFailedBatchIds;
    let batch;
    if (current && snapshot.items.length) {
      batch = app.failedBatches.get(snapshot.taskId);
      if (!batch) {
        batch = { selected: new Set() };
        app.failedBatches.set(snapshot.taskId, batch);
      }
      Object.assign(batch, snapshot);
      const available = new Set(batch.items.filter((item) => !item.pending).map((item) => item.itemIndex));
      for (const index of batch.selected) if (!available.has(index)) batch.selected.delete(index);
    } else if (current) {
      removedIds = [...removedIds, snapshot.taskId];
    } else if (!removedIds.length) {
      return;
    }
    let restoreFocus = false;
    for (const id of removedIds) {
      const group = app.failedBatches.get(id)?.controls.group;
      if (group?.contains(document.activeElement)) restoreFocus = true;
      group?.remove();
      app.failedBatches.delete(id);
    }
    renderFailedBatches(batch);
    if (restoreFocus) {
      const next = app.failedBatches.values().next().value;
      const target = next?.controls.allLabel.parentElement && !next.controls.all.disabled
        ? next.controls.all : firstEnabledItemCheckbox(next) || elements.progressStatus;
      target.focus({ preventScroll: true });
    }
  }

  function createFailedBatchControls(batch) {
    const group = document.createElement('section');
    group.className = 'failed-batch';
    const heading = document.createElement('h3');
    const context = document.createElement('p');
    context.className = 'failed-batch-context';
    const allLabel = document.createElement('label');
    allLabel.className = 'failed-select-all';
    const all = document.createElement('input');
    all.type = 'checkbox';
    const allText = document.createElement('span');
    allText.textContent = '全选可重试项';
    all.addEventListener('change', () => {
      batch.selected.clear();
      if (all.checked) batch.items.filter((item) => !item.pending).forEach((item) => batch.selected.add(item.itemIndex));
      renderFailedBatches(batch);
    });
    allLabel.append(all, allText);
    const list = document.createElement('ul');
    list.className = 'failed-items';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'button button-light button-block';
    retry.addEventListener('click', () => retryFailedBatch(batch));
    group.dataset.testid = 'failed-batch';
    group.append(heading, context, allLabel, list, retry);
    elements.failedBatches.append(group);
    return { group, heading, context, allLabel, all, list, retry, rows: new Map() };
  }

  function createFailedItem(batch, index) {
    const row = document.createElement('li');
    row.dataset.testid = 'failed-item';
    const label = document.createElement('label');
    label.className = 'failed-item';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) batch.selected.add(index);
      else batch.selected.delete(index);
      updateFailedControls();
    });
    const copy = document.createElement('span');
    const title = document.createElement('strong');
    const error = document.createElement('span');
    error.className = 'failed-item-error';
    copy.append(title, error);
    label.append(checkbox, copy);
    row.append(label);
    return { row, checkbox, title, error };
  }

  function firstEnabledItemCheckbox(batch) {
    if (!batch) return null;
    for (const { itemIndex } of batch.items) {
      const checkbox = batch.controls.rows.get(itemIndex).checkbox;
      if (!checkbox.disabled) return checkbox;
    }
    return null;
  }

  function renderFailedBatches(batch) {
    let restoreFocus = false;
    if (batch) {
      const view = batch.controls ||= createFailedBatchControls(batch);
      setText(view.heading, `${batch.title || '未命名下载任务'} · ${batch.items.length} 项未成功`);
      setText(view.context, [formatQuality(batch.formatId), batch.directory].filter(Boolean).join(' · '));
      const indices = new Set(batch.items.map((item) => item.itemIndex));
      const focused = document.activeElement;
      const scrollTop = view.list.scrollTop;
      if (batch.items.length <= 1) {
        restoreFocus = view.allLabel.contains(focused);
        view.allLabel.remove();
      } else if (!view.allLabel.parentElement) {
        view.group.insertBefore(view.allLabel, view.list);
      }
      for (const [index, controls] of view.rows) {
        if (indices.has(index)) continue;
        if (controls.row.contains(focused)) restoreFocus = true;
        controls.row.remove();
        view.rows.delete(index);
      }
      batch.items.forEach((item, position) => {
        let controls = view.rows.get(item.itemIndex);
        if (!controls) {
          controls = createFailedItem(batch, item.itemIndex);
          view.rows.set(item.itemIndex, controls);
        }
        const sibling = view.list.children[position];
        if (sibling !== controls.row) view.list.insertBefore(controls.row, sibling || null);
        controls.checkbox.checked = batch.selected.has(item.itemIndex);
        controls.row.dataset.pending = String(Boolean(item.pending));
        setText(controls.title, `第 ${item.itemIndex} 条 · ${item.title || '未命名视频'}`);
        setText(controls.error, item.pending ? '已加入重新下载队列…' : item.error || '下载失败');
      });
      if (view.list.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
      view.list.scrollTop = scrollTop;
    }
    elements.failedDownloads.hidden = app.failedBatches.size === 0;
    updateFailedControls();
    if (restoreFocus) (firstEnabledItemCheckbox(batch) || elements.progressStatus).focus({ preventScroll: true });
  }

  async function retryFailedBatch(batch) {
    if (app.submittingDownload) return;
    const itemIndices = batch.items.filter((item) => !item.pending && batch.selected.has(item.itemIndex)).map((item) => item.itemIndex);
    if (itemIndices.length === 0) return;
    await app.submitDownload({ taskId: batch.taskId, itemIndices },
      { kind: batch.kind, title: batch.title, entryCount: itemIndices.length }, true);
  }

  Object.assign(app, {
    updateFailedControls, applyFailedBatch,
  });
};
