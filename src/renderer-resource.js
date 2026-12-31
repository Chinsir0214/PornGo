window.PornGoRenderer.initResource = function (app) {
  'use strict';
  const { api, elements } = app;
  const { formatDuration, safeThumbnailUrl, errorMessage, kindNames } = window.PornGoRenderer;

  let performerChecks = [];
  let composingUrl = false;

  const concurrencySettingsKey = 'porngo.downloadConcurrency';
  const urlHelpText = '支持 Pornhub 视频、片单和明星视频页（HTTP/HTTPS）';

  function configureConcurrency(options) {
    const selectors = [
      [elements.fragmentConcurrency, options.fragment, '片'],
      [elements.videoConcurrency, options.video, '条'],
    ];
    let saved;
    try {
      saved = JSON.parse(window.localStorage.getItem(concurrencySettingsKey) || 'null');
    } catch {
    }
    for (const [select, values, unit] of selectors) {
      const optionsFragment = document.createDocumentFragment();
      for (const value of values) {
        const option = document.createElement('option');
        option.value = String(value);
        option.textContent = `${value === 1 ? '顺序' : '并发'} · ${value} ${unit}`;
        optionsFragment.append(option);
      }
      select.replaceChildren(optionsFragment);
    }
    app.concurrencyOptions = options;
    const fragment = options.fragment.map(String);
    const video = options.video.map(String);
    elements.fragmentConcurrency.value = fragment.includes(saved?.fragmentConcurrency)
      ? saved.fragmentConcurrency : fragment[0];
    app.batchVideoConcurrency = video.includes(saved?.videoConcurrency)
      ? saved.videoConcurrency : video[0];
    setVideoConcurrency();
    app.updateDownloadControls();
  }

  function setVideoConcurrency() {
    if (app.concurrencyOptions) {
      elements.videoConcurrency.value = app.parsedResource?.kind === 'video'
        ? String(app.concurrencyOptions.video[0]) : app.batchVideoConcurrency;
    }
  }

  function saveConcurrencySettings() {
    if (!app.concurrencyOptions) return;
    if (app.parsedResource && app.parsedResource.kind !== 'video') app.batchVideoConcurrency = elements.videoConcurrency.value;
    try {
      window.localStorage.setItem(concurrencySettingsKey, JSON.stringify({
        fragmentConcurrency: elements.fragmentConcurrency.value,
        videoConcurrency: app.batchVideoConcurrency,
      }));
    } catch {
    }
  }

  function updateParseControls() {
    const hasUrl = Boolean(elements.urlInput.value.trim());
    elements.urlClear.hidden = !hasUrl;
    elements.urlClear.disabled = !hasUrl;
    elements.parseButton.disabled = !hasUrl || app.parsing;
    elements.parseButton.textContent = app.parsing ? '解析中…' : '解析链接';
    elements.parseButton.classList.toggle('is-busy', app.parsing);
    elements.parseButton.setAttribute('aria-busy', String(app.parsing));
  }

  function updatePerformerSelection() {
    app.selectedItemIndices = performerChecks.flatMap((checkbox, index) => checkbox.checked ? [index + 1] : []);
    const total = performerChecks.length;
    const count = app.selectedItemIndices.length;
    elements.performerAll.checked = total > 0 && count === total;
    elements.performerAll.indeterminate = count > 0 && count < total;
    elements.performerCount.textContent = `已选 ${count} / ${total} 条`;
    app.updateDownloadControls();
  }

  function showPerformerEntries(entries) {
    const rows = document.createDocumentFragment();
    performerChecks = entries.map((entry) => {
      const row = document.createElement('label');
      row.className = 'performer-entry';
      row.title = entry.url;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = true;
      const title = document.createElement('strong');
      title.textContent = entry.title;
      row.append(checkbox, title);
      rows.append(row);
      return checkbox;
    });
    elements.performerEntries.replaceChildren(rows);
    elements.performerDetails.open = true;
    elements.performerDetails.hidden = false;
    elements.performerCount.hidden = false;
    updatePerformerSelection();
  }

  function clearResource() {
    if (app.parsedResource?.kind === 'pornstar') {
      elements.performerDetails.hidden = true;
      elements.performerCount.hidden = true;
      elements.performerEntries.replaceChildren();
      performerChecks = [];
      app.selectedItemIndices = [];
    }
    app.parsedResource = null;
    setVideoConcurrency();
    elements.mainColumn.classList.remove('has-resource');
    elements.videoEmpty.hidden = false;
    elements.videoDetails.hidden = true;
    elements.formatRow.hidden = true;
    elements.concurrencyCard.hidden = true;
    elements.parsedTitle.textContent = '';
    elements.parsedTitle.title = '';
    elements.videoMeta.textContent = '';
    elements.videoMeta.title = '';
    elements.resourceKind.textContent = '已解析的内容';
    elements.thumbnailPlaceholder.classList.remove('is-batch');
    elements.thumbnail.removeAttribute('src');
    elements.thumbnail.hidden = true;
    elements.thumbnailPlaceholder.hidden = false;
    elements.formatSelect.replaceChildren();
    updateParseControls();
    app.updateDownloadControls();
  }

  function showResource(resource) {
    app.parsedResource = resource;
    elements.mainColumn.classList.add('has-resource');
    const kind = kindNames[resource.kind] || kindNames.video;
    const isBatch = resource.kind === 'playlist' || resource.kind === 'pornstar';
    setVideoConcurrency();
    elements.resourceKind.textContent = `已解析的${kind}`;
    elements.thumbnailPlaceholder.classList.toggle('is-batch', isBatch);
    const title = resource.title || `未命名${kind}`;
    elements.parsedTitle.textContent = title;
    elements.parsedTitle.title = title;
    const count = resource.entryCount;
    const declaredCount = resource.declaredCount;
    let playlistCount = '';
    if (resource.kind === 'playlist') {
      playlistCount = declaredCount > count
        ? `标注 ${declaredCount} 条，可下载 ${count} 条` : `${count} 条视频`;
    }
    const details = [kind, playlistCount,
      resource.id ? `ID ${String(resource.id)}` : '', !isBatch ? formatDuration(resource.duration) : ''].filter(Boolean);
    elements.videoMeta.textContent = details.join(' · ');
    elements.videoMeta.title = resource.warning || '';

    const thumbnail = safeThumbnailUrl(resource.thumbnail);
    elements.thumbnail.hidden = !thumbnail;
    elements.thumbnailPlaceholder.hidden = Boolean(thumbnail);
    if (thumbnail) elements.thumbnail.src = thumbnail;
    else elements.thumbnail.removeAttribute('src');

    const choices = resource.formats;
    const options = document.createDocumentFragment();
    for (const format of choices) {
      const option = document.createElement('option');
      option.value = String(format.id);
      option.textContent = format.label || String(format.id);
      options.append(option);
    }
    elements.formatSelect.replaceChildren(options);
    elements.videoEmpty.hidden = true;
    if (resource.kind === 'pornstar') showPerformerEntries(resource.entries);
    elements.videoDetails.hidden = false;
    elements.formatRow.hidden = false;
    elements.concurrencyCard.hidden = false;
    app.updateDownloadControls();
  }

  async function parseResource(event) {
    event.preventDefault();
    if (app.parsing || composingUrl) return;
    const url = elements.urlInput.value.trim();
    if (!url) {
      elements.urlInput.setAttribute('aria-invalid', 'true');
      elements.urlHelp.textContent = '请粘贴 Pornhub 页面网址。';
      app.showNotice('请粘贴 Pornhub 页面网址。', 'error');
      elements.urlInput.focus();
      return;
    }
    elements.urlInput.removeAttribute('aria-invalid');
    elements.urlHelp.textContent = urlHelpText;
    const generation = ++app.parseGeneration;
    app.parseAuthState = app.authState;
    clearResource();
    app.hideNotice();
    app.parsing = true;
    updateParseControls();
    app.updateDownloadControls();
    try {
      const resource = await api.parse(url);
      if (generation !== app.parseGeneration || elements.urlInput.value.trim() !== url) return;
      if ((resource.kind === 'playlist' || resource.kind === 'pornstar') && resource.entryCount <= 0) {
        throw new Error('没有找到可下载的视频。');
      }
      showResource(resource);
    } catch (error) {
      if (generation === app.parseGeneration) {
        const message = errorMessage(error);
        elements.urlInput.setAttribute('aria-invalid', 'true');
        elements.urlHelp.textContent = message;
        app.showNotice(`解析失败：${message}`, 'error');
      }
    } finally {
      if (generation === app.parseGeneration) {
        app.parsing = false;
        updateParseControls();
        app.updateDownloadControls();
      }
    }
  }

  elements.parseForm.addEventListener('submit', parseResource);

  function handleUrlInput() {
    if (composingUrl) return;
    elements.urlInput.removeAttribute('aria-invalid');
    elements.urlHelp.textContent = urlHelpText;
    app.parseGeneration++;
    app.parsing = false;
    clearResource();
  }
  elements.urlInput.addEventListener('input', handleUrlInput);
  elements.urlInput.addEventListener('compositionstart', () => { composingUrl = true; });
  elements.urlInput.addEventListener('compositionend', () => {
    composingUrl = false;
    handleUrlInput();
  });
  elements.urlClear.addEventListener('click', () => {
    elements.urlInput.value = '';
    elements.urlInput.dispatchEvent(new Event('input', { bubbles: true }));
    elements.urlInput.focus();
  });
  elements.formatSelect.addEventListener('change', () => app.updateDownloadControls());
  elements.performerAll.addEventListener('change', () => {
    for (const checkbox of performerChecks) checkbox.checked = elements.performerAll.checked;
    updatePerformerSelection();
  });
  elements.performerEntries.addEventListener('change', updatePerformerSelection);
  elements.fragmentConcurrency.addEventListener('change', saveConcurrencySettings);
  elements.videoConcurrency.addEventListener('change', saveConcurrencySettings);
  elements.thumbnail.addEventListener('error', () => {
    elements.thumbnail.hidden = true;
    elements.thumbnailPlaceholder.hidden = false;
  });

  Object.assign(app, {
    configureConcurrency, updateParseControls, clearResource,
  });
};
