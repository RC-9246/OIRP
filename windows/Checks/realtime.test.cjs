// Run the actual adapter with a short bridge fixture. No clock or media simulation
// here counts as exam evidence. Windows requires a complete run of realtime.ps1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../../tests', name), 'utf8');
const [,adapter,,failure] = read('WindowsRealtime.cs').split('"""');
const shared = read('realtime-evidence.cjs');
const wrap = script => new vm.Script(adapter + '\n' + shared + '\n' + script + '\n' + failure);
const document = {hidden:false, hasFocus:()=>false};

test('the current shared LRW exercise parses inside the Windows adapter', () => {
  wrap(read('realtime-mac.js'));
});

test('progress and the test decision stay out of the application bridge', async () => {
  const calls = [];
  const window = {nativeCall:async (op, args) => { calls.push([op, args]); return 'ok'; }};
  await wrap(String.raw`
    await window.nativeCall('snapshot',{name:'wall-reading'});
    window.loaded=await window.nativeCall('load');
    await window.nativeCall('finishTest',{data:'PASS test\n{"interruptions":1}'});
  `).runInNewContext({window, document});
  assert.deepEqual(calls, [['load', undefined]]);
  assert.equal(window.loaded, 'ok');
  assert.equal(window.winTimed.phase, 'wall-reading');
  assert.equal(window.winTimed.hidden, false);
  assert.equal(window.winTimed.focused, false);
  // A PASS string alone cannot overrule a bad trace.
  assert.ok(window.winTimed.report.failures.includes('interrupted'));
  assert.ok(window.winTimed.report.failures.includes('played ranges'));
});

test('a missing trace cannot generate a report', async () => {
  const window = {};
  await wrap("await window.nativeCall('finishTest',{data:'PASS test'});").runInNewContext({window, document});
  assert.equal(window.winTimed.failed, 'Incomplete exercise');
  assert.equal(window.winTimed.report, undefined);
});

test('only fixed failure labels reach the console adapter', async () => {
  for (const [message, expected] of [['Answers and flag', 'Answers and flag'], ['Unknown private text', 'Incomplete exercise']]) {
    const window = {};
    await wrap('throw Error(message);').runInNewContext({window, document, message});
    assert.equal(window.winTimed.failed, expected);
    assert.equal(window.winTimed.report, undefined);
  }
});
