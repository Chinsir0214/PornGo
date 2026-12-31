'use strict';

const { spawn } = require('node:child_process');
const { readMetadata } = require('./resource-parser');
const path = require('node:path');
const { StringDecoder } = require('node:string_decoder');
const { FILE_METADATA_PREFIX, artifactYtdlpArgs, parseFileMetadata, applyPublicationTime } = require('./download-artifact');
const { parseProgressLine, explainYtdlpError } = require('./ytdlp-protocol');

function downloadSpawnOptions() {
  return { windowsHide: true, shell: false,
    env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' } };
}

function taskkillExecutable() {
  const root = process.env.SystemRoot;
  return root && path.win32.isAbsolute(root) ? path.win32.join(root, 'System32', 'taskkill.exe') : 'taskkill.exe';
}

function stopDirectChild(child) {
  try { child.kill(); } catch {}
}

async function terminateProcessTree(child, {
  spawnProcess = spawn, timeoutMs = 5000,
} = {}) {
  const pid = child && child.pid;
  if (!Number.isSafeInteger(pid) || pid <= 0) {
    stopDirectChild(child);
    return false;
  }

  return new Promise((resolve) => {
    let killer;
    try {
      killer = spawnProcess(taskkillExecutable(), ['/PID', String(pid), '/T', '/F'], {
        windowsHide: true, shell: false, stdio: 'ignore',
      });
    } catch {
      stopDirectChild(child);
      resolve(false);
      return;
    }
    let done = false;
    let timer;
    const finish = (success) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!success) stopDirectChild(child);
      resolve(success);
    };
    killer.once('error', () => finish(false));
    killer.once('close', (code) => finish(code === 0));
    timer = setTimeout(() => {
      if (done) return;
      done = true;
      try { killer.kill(); } catch {}
      stopDirectChild(child);
      resolve(false);
    }, timeoutMs);
  });
}

function watchCancellation(child, signal) {
  function stop() {
    stop.done ||= terminateProcessTree(child).finally(() => {
      // Descendants can keep the pipes open after the downloader exits.
      child.stdout?.destroy?.();
      child.stderr?.destroy?.();
    });
  }
  signal.addEventListener('abort', stop, { once: true });
  const cleanup = () => signal.removeEventListener('abort', stop);
  child.once('error', cleanup);
  child.once('close', cleanup);
  return stop;
}

const MAX_METADATA_BYTES = 64 * 1024 * 1024;
const PROGRESS_INTERVAL_MS = 150;

function launchError(error, packaged) {
  if (error.code !== 'ENOENT') return `无法启动 yt-dlp：${error.message}`;
  return packaged ? '安装包缺少 yt-dlp。请重新安装包含下载工具的完整版本。'
    : '未找到 yt-dlp。请在 PornGo 目录运行 powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/fetch-tools.ps1，然后重启应用。';
}

async function captureMetadata(params, signal) {
  const { binary, baseArgs, url, batch, packaged } = params;
  const args = [...baseArgs, batch ? '--yes-playlist' : '--no-playlist',
    ...(batch ? ['--flat-playlist'] : []), '--dump-single-json', '--skip-download', url];
  signal.throwIfAborted();
  const child = spawn(binary, args, downloadSpawnOptions());
  const stop = watchCancellation(child, signal);
  const chunks = [];
  let bytes = 0;
  let stderr = '';
  const decoder = new StringDecoder('utf8');
  let oversized = false;
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      if (signal.aborted || oversized) return;
      bytes += chunk.length;
      if (bytes > MAX_METADATA_BYTES) {
        chunks.length = 0;
        oversized = true;
        stop();
      } else chunks.push(chunk);
    });
    child.stderr.on('data', (chunk) => { stderr = (stderr + decoder.write(chunk)).slice(-4000); });
    child.once('error', (error) => reject(new Error(launchError(error, packaged))));
    child.once('close', (code) => {
      stderr += decoder.end();
      if (signal.aborted) reject(new Error('已取消解析。'));
      else if (oversized) reject(new Error('页面视频信息过大，已停止解析。'));
      else if (code === 0) resolve();
      else reject(new Error(explainYtdlpError(stderr, `yt-dlp 退出，代码 ${code}。`)));
    });
  }).finally(() => stop.done);
  return readMetadata(Buffer.concat(chunks, bytes).toString('utf8'), batch);
}

function runDownloadProcess(task, { video }, reportProgress, {
  binary, baseArgs, packaged, signal = new AbortController().signal, spawnProcess = spawn, applyTime = applyPublicationTime,
}) {
  return new Promise((resolve) => {
    signal.throwIfAborted();
    const args = [
      ...baseArgs, '--no-playlist', '--newline',
      ...artifactYtdlpArgs(task.directory, video.downloadTitle, video.url),
    ];
    if (task.format) args.push('-f', task.format);
    args.push('-N', String(task.fragmentConcurrency));
    args.push(video.url);
    const child = spawnProcess(binary, args, downloadSpawnOptions());
    const stop = watchCancellation(child, signal);
    let nextProgress = 0;
    let timer;
    let pending;
    function flush() {
      clearTimeout(timer);
      timer = null;
      if (!pending || signal.aborted) return;
      reportProgress(highestProgress, pending);
      pending = null;
      nextProgress = performance.now() + PROGRESS_INTERVAL_MS;
    }
    let stderr = '';
    let lineBuffer = '';
    let settled = false;
    let highestProgress = 0;
    let fileMetadata = null;
    const stdoutDecoder = new StringDecoder('utf8');
    const stderrDecoder = new StringDecoder('utf8');
    const complete = (error) => {
      if (settled) return;
      settled = true;
      flush();
      resolve(Promise.resolve(stop.done).then(() => error));
    };
    const handleLine = (line) => {
      const metadata = parseFileMetadata(line);
      if (metadata) {
        fileMetadata = metadata;
        video.downloadFileName = path.basename(metadata.filepath);
        return;
      }
      const progress = parseProgressLine(line);
      if (!progress) return;
      highestProgress = Math.max(highestProgress, progress.percent);
      pending = progress;
      const delay = nextProgress - performance.now();
      if (delay <= 0) flush();
      else timer ||= setTimeout(flush, delay);
    };
    child.stdout.on('data', (chunk) => {
      lineBuffer += stdoutDecoder.write(chunk);
      const lines = lineBuffer.split(/\r\n|\r|\n/);
      lineBuffer = lines.pop();
      // Keep complete file records even if the path spans many chunks.
      if (!lineBuffer.startsWith(FILE_METADATA_PREFIX)) lineBuffer = lineBuffer.slice(-16384);
      for (const line of lines) handleLine(line);
    });
    child.stderr.on('data', (chunk) => { stderr = (stderr + stderrDecoder.write(chunk)).slice(-4000); });
    child.on('error', (error) => complete({ message: launchError(error, packaged), retryable: error.code !== 'ENOENT' }));
    child.on('close', async (code) => {
      if (settled) return;
      stderr += stderrDecoder.end();
      lineBuffer += stdoutDecoder.end();
      if (lineBuffer) handleLine(lineBuffer);
      if (code === 0 && !fileMetadata) {
        complete({ message: '视频已下载，但未取得最终文件信息，无法确认发布时间设置。', retryable: false });
        return;
      }
      if (code === 0 && fileMetadata) {
        try { await applyTime(fileMetadata, task.directory); }
        catch (error) {
          complete({ message: `视频已下载，但设置发布时间失败：${error.message}`, retryable: false });
          return;
        }
      }
      if (code === 0) return complete(null);
      const message = explainYtdlpError(stderr, `下载失败（退出码 ${code}）。`);
      const permanent = /redirection detected|require[sd]? log[ -]?in|log[ -]?in (?:is )?required|sign in to|video (?:has been |is )?(?:deleted|removed|private)|no video formats found|requested format is not available/i;
      complete({ message, retryable: !permanent.test(stderr) });
    });
  });
}

module.exports = { captureMetadata, downloadSpawnOptions, terminateProcessTree, runDownloadProcess };
