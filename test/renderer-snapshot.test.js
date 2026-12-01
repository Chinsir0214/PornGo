'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createResourceParser } = require('../src/resource-parser');
const { createDownloadTasks } = require('../src/download-tasks');
const { createRendererHarness } = require('./helpers/renderer-harness');

const origin = 'https://www.pornhub.com';
const videoUrl = (id) => origin + '/view_video.php?viewkey=' + id;
const selected = { title: 'Selected video', url: videoUrl('selected') };

for (const [kind, url, displayedTitle] of [
  ['video', selected.url, selected.title],
  ['playlist', origin + '/playlist/12345', 'Selected playlist'],
  ['pornstar', origin + '/pornstar/performer', 'Selected performer'],
]) {
  test('download uses the displayed ' + kind + ' after five older parses finish', async () => {
    const waiting = [];
    const parser = createResourceParser({
      async captureMetadata(resource) {
        if (resource.kind === 'pornstar') return { title: displayedTitle, videos: [selected] };
        if (resource.id !== 'selected') await new Promise((resolve) => waiting.push(resolve));
        return { id: resource.id, title: resource.id === 'selected' ? selected.title : resource.id,
          formats: [{ id: 'best', label: 'Best' }] };
      },
      async fetchSitePage(url) {
        if (url === origin + '/playlist/12345') {
          return '<title>Selected playlist</title><script>var playlistId = "12345"; var token = "a"; var itemsCount = 1;</script>';
        }
        if (url.startsWith(origin + '/playlist/viewChunked')) {
          return '<a href="/view_video.php?viewkey=selected" title="Selected video">Selected video</a>';
        }
        return '';
      },
    });
    assert.equal(parser.getSnapshot(undefined), undefined);
    const downloads = [];
    let onDownloadEvent;
    const tasks = createDownloadTasks({
      getSnapshot: parser.getSnapshot,
      validateDownloadDirectory: async (directory) => directory,
      realpath: async (directory) => directory,
      mkdir: async () => {},
      createCookieFile: async () => ({ cleanup: async () => {} }),
      resolveVideoTitle: parser.resolveVideoTitle,
      downloadOne: async (_task, item) => { downloads.push(item.video.url); },
      emitDownload: (event) => onDownloadEvent(event),
    });
    const { element } = createRendererHarness({
      parse: parser.parse,
      download: tasks.startDownload,
      onDownloadEvent: (callback) => { onDownloadEvent = callback; },
    });
    function submitUrl(url) {
      element('video-url').value = url;
      element('video-url').dispatch('input');
      return element('parse-form').dispatch('submit');
    }
    await new Promise(setImmediate);
    const slow = Array.from({ length: 5 }, (_, i) => submitUrl(videoUrl('old' + i)));
    await submitUrl(url);
    for (const resume of waiting.splice(0)) resume();
    await Promise.all(slow);
    assert.equal(element('parsed-title').textContent, displayedTitle);
    assert.equal(element('download-button').disabled, false);

    await assert.rejects(parser.parse('invalid link'), /链接格式无效/);
    const click = element('download-button').dispatch('click');
    // A new parse may start before the download submission reads its snapshot.
    const next = submitUrl(videoUrl('next'));
    await click;
    waiting[0]();
    await next;
    await new Promise(setImmediate);
    assert.deepEqual(downloads, [selected.url]);
  });
}
