'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { observeTaskkill } = require('./taskkill-fixture');
const { spawn } = require('node:child_process');
const { EventEmitter, getEventListeners, once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const { captureMetadata, runDownloadProcess, downloadSpawnOptions, terminateProcessTree } = require('../src/download-process');

test('download roots stay attached and never open a console', () => {
  const { windowsHide, shell, detached, env } = downloadSpawnOptions();
  assert.deepEqual({ windowsHide, shell, detached }, { windowsHide: true, shell: false, detached: undefined });
  assert.equal(env.PYTHONUTF8, '1');
  assert.equal(env.PYTHONIOENCODING, 'utf-8');
});

test('Windows termination targets the created PID and waits for tree killer', async () => {
  const killer = new EventEmitter();
  let command;
  let args;
  let options;
  const child = { pid: 4321, kill() { throw new Error('direct kill should not run'); } };
  let finished = false;
  const promise = terminateProcessTree(child, {
    spawnProcess: (cmd, values, opts) => {
      command = cmd; args = values; options = opts; return killer;
    },
  }).then((result) => { finished = true; return result; });
  const root = process.env.SystemRoot;
  assert.equal(command, root && path.win32.isAbsolute(root)
    ? path.win32.join(root, 'System32', 'taskkill.exe') : 'taskkill.exe');
  assert.deepEqual(args, ['/PID', '4321', '/T', '/F']);
  assert.equal(options.shell, false);
  assert.equal(finished, false);
  killer.emit('close', 0);
  assert.equal(await promise, true);
});

test('failed tree killer falls back to the direct child', async () => {
  const killer = new EventEmitter();
  let killed = 0;
  const child = { pid: 4321, kill() { killed++; } };
  const promise = terminateProcessTree(child, {
    spawnProcess: () => killer,
  });
  killer.emit('error', new Error('unavailable'));
  assert.equal(await promise, false);
  assert.equal(killed, 1);
});

test('hung tree killer times out, stops helper, and falls back to direct child', async () => {
  const killer = new EventEmitter();
  let helperKills = 0;
  let childKills = 0;
  killer.kill = () => { helperKills++; };
  const result = await terminateProcessTree({ pid: 4321, kill() { childKills++; } }, {
    spawnProcess: () => killer, timeoutMs: 10,
  });
  assert.equal(result, false);
  assert.equal(helperKills, 1);
  assert.equal(childKills, 1);
  killer.emit('close', 0);
  assert.equal(childKills, 1);
});

test('Windows tree termination also stops a spawned grandchild', { skip: process.platform !== 'win32' }, async (t) => {
  const script = [
    "const { spawn } = require('node:child_process');",
    "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });",
    "process.stdout.write(String(child.pid) + '\\n');",
    'setInterval(() => {}, 1000);',
  ].join(' ');
  const parent = spawn(process.execPath, ['-e', script], {
    windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'ignore'],
  });
  let grandchildPid;
  const probe = observeTaskkill();
  try {
    grandchildPid = await new Promise((resolve, reject) => {
      let output = '';
      const timeout = setTimeout(() => reject(new Error('No grandchild PID')), 5000);
      parent.stdout.on('data', (chunk) => {
        output += chunk.toString();
        const line = output.split(/\r?\n/)[0];
        if (/^\d+$/.test(line)) {
          clearTimeout(timeout);
          resolve(Number(line));
        }
      });
      parent.once('error', reject);
    });
    const closed = once(parent, 'close');
    const terminated = await terminateProcessTree(parent, {
      spawnProcess: probe.spawnProcess,
    });
    if (!terminated && probe.restricted()) {
      t.skip('Windows taskkill is denied by the current sandbox');
      return;
    }
    assert.equal(terminated, true, probe.diagnostic());
    await closed;
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      try { process.kill(grandchildPid, 0); }
      catch (error) {
        if (error.code === 'ESRCH') return;
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.fail('Grandchild remained alive after taskkill /T /F');
  } finally {
    try { process.kill(parent.pid); } catch { /* Already stopped. */ }
    if (grandchildPid) {
      try { process.kill(grandchildPid); } catch { /* Already stopped. */ }
    }
  }
});

function toolParams(script) {
  return { binary: process.execPath, baseArgs: ['-e', script, '--'], video: { url: 'local.test' },
    url: 'local.test', fragmentConcurrency: 1 };
}

test('direct downloads coalesce progress and large metadata retains only requested fields', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'porngo-process-'));
  t.after(async () => { await fs.rm(directory, { recursive: true, force: true }); });
  const file = path.join(directory, '标题.mp4');
  await fs.writeFile(file, '');
  const metadataScript = "process.stdout.write(JSON.stringify({id:'a',title:'A',formats:[{height:720}],description:'x'.repeat(1048576)}))";
  const record = JSON.stringify({ filepath: file, upload_date: '20221104' });
  const script = `process.stdout.write('[download] 1% at 2MiB/s ETA 00:10\\n'.repeat(3000)
    + '[download] 99% at 8MiB/s ETA 00:01\\n' + ${JSON.stringify('PORNGO_FILE:' + record)})`;
  const video = { url: 'local.test' };
  const progress = [];
  const [info, downloaded] = await Promise.all([
    captureMetadata(toolParams(metadataScript), new AbortController().signal),
    runDownloadProcess({ directory, fragmentConcurrency: 1 }, { video },
      (percent, details) => progress.push({ percent, details }), toolParams(script)),
  ]);
  assert.equal(info.formats[1].height, 720);
  assert.equal('description' in info, false);
  assert.equal(downloaded, null);
  assert.equal(video.downloadFileName, '标题.mp4');
  assert.equal((await fs.stat(file)).mtime.toISOString(), '2022-11-04T00:00:00.000Z');
  assert.ok(progress.length >= 2 && progress.length < 20);
  assert.equal(progress.at(-1).percent, 99);
  assert.equal(progress.at(-1).details.eta, '00:01');
});

test('performer metadata includes only supported videos', async () => {
  const script = "console.log(JSON.stringify({entries:[{id:'ph1234',title:'A'},{url:'https://example.test/'}]}))";
  const result = await captureMetadata({ ...toolParams(script), batch: true }, new AbortController().signal);
  assert.deepEqual(result.videos, [{ title: 'A', url: 'https://www.pornhub.com/view_video.php?viewkey=ph1234' }]);
});

test('download errors and normal exits both release the abort listener', async () => {
  const { signal } = new AbortController();
  for (const event of ['error', 'close']) {
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() });
    const pending = runDownloadProcess({ directory: os.tmpdir(), fragmentConcurrency: 1 }, toolParams(''),
      () => {}, { ...toolParams(''), signal, spawnProcess: () => child });
    assert.equal(getEventListeners(signal, 'abort').length, 1);
    child.emit(event, event === 'error' ? new Error('spawn failed') : 1);
    assert.ok((await pending).message);
    assert.equal(getEventListeners(signal, 'abort').length, 0);
  }
});

test('cancelling a running download stops the child and prevents new work on the same signal', async () => {
  const controller = new AbortController();
  const params = toolParams("console.log('[download] 1% at 1MiB/s ETA 00:10'); setTimeout(() => {}, 10000)");
  const error = await runDownloadProcess({ directory: os.tmpdir(), fragmentConcurrency: 1 }, params,
    () => controller.abort(), { ...params, signal: controller.signal });
  assert.ok(controller.signal.aborted);
  assert.ok(error.message);
  await assert.rejects(captureMetadata(params, controller.signal), { name: 'AbortError' });
});

test('metadata parsing reports malformed JSON and stops a running tool on quit', async () => {
  const controller = new AbortController();
  await assert.rejects(captureMetadata(toolParams("console.log('bad data')"), controller.signal), /无法解析/);
  const pending = captureMetadata(toolParams('setTimeout(() => {}, 10000)'), controller.signal);
  controller.abort();
  await assert.rejects(pending, /取消解析/);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
});
