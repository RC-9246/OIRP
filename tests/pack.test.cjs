'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
require('../web/core.js');

const cli = path.resolve(__dirname, '../tools/paper.cjs');
function workspace(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oirp paper '));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const file = name => path.join(dir, name);
  const read = name => JSON.parse(fs.readFileSync(file(name), 'utf8'));
  const run = (...args) => {
    const {status, stderr, stdout} = spawnSync(process.execPath, [cli, ...args], {cwd:dir, encoding:'utf8'});
    return {status, stderr, stdout};
  };
  const created = run('template', 'my draft.json');
  assert.equal(created.status, 0, created.stderr);
  return {dir,file,read,run};
}

// Silent PCM is generated just for the container round-trip. Playback is tested separately.
function wav(seed) {
  const b = Buffer.alloc(44 + 320);
  b.write('RIFF'); b.writeUInt32LE(b.length - 8,4); b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22);
  b.writeUInt32LE(16000,24); b.writeUInt32LE(32000,28);
  b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write('data',36);
  b.writeUInt32LE(b.length - 44,40); b.writeInt16LE(seed,44);
  return b;
}

test('CLI creates an editable paper and packs four local files in part order', t => {
  const {run,file,read} = workspace(t);
  const draft = read('my draft.json');
  assert.equal(Core.validate(draft,true), draft);
  assert.deepEqual(draft.listening.map(p=>p.audio), [1,2,3,4].map(i=>'audio/part'+i+'.m4a'));
  assert.equal(Core.navEntries(draft.listening).length,40);
  assert.equal(Core.navEntries(draft.reading).length,40);
  assert.equal(draft.writing.length,2);
  assert.ok(draft.speaking.intro.length && draft.speaking.discussion.length);
  assert.notEqual(run('validate','my draft.json').status,0);
  for (const i of [4,2,1,3]) fs.writeFileSync(file('part'+i+'.wav'), wav(i));
  draft.title = '本地练习';
  fs.writeFileSync(file('my draft.json'), '\ufeff' + JSON.stringify(draft));
  const packed = run('pack','my draft.json','.','ready.json');
  assert.equal(packed.status,0,packed.stderr);
  const ready = read('ready.json');
  assert.equal(Core.validate(ready), ready);
  assert.equal(run('validate','ready.json').status,0);
  assert.equal(ready.title,draft.title);
  ready.listening.forEach(({audio},i) => assert.equal(audio, 'data:audio/wav;base64,'+wav(i+1).toString('base64')));
  assert.deepEqual(ready.reading,draft.reading);
  assert.notEqual(run('template','ready.json').status,0);
  assert.notEqual(run('pack','my draft.json','.','ready.json').status,0);
  assert.deepEqual(read('ready.json'),ready);
});

test('pack refuses missing, ambiguous or mislabelled media and malformed input without writing', t => {
  const {run,file,read} = workspace(t);
  function reject(pattern) {
    const r=run('pack','my draft.json','.','ready.json');
    assert.notEqual(r.status,0);
    assert.match(r.stderr,pattern);
    assert.equal(fs.existsSync(file('ready.json')),false);
  }
  reject(/part1/);
  for (let i=1;i<=4;i++) fs.writeFileSync(file('part'+i+'.wav'),wav(i));
  fs.writeFileSync(file('part1.mp3'),wav(1));
  reject(/part1/);
  fs.unlinkSync(file('part1.wav'));
  reject(/audio\/mpeg/);
  const draft=read('my draft.json');
  draft.listening[0].audio='../unrelated.mp3';
  fs.writeFileSync(file('my draft.json'), JSON.stringify(draft));
  reject(/audio/);
  draft.listening[0].audio='audio/part1.m4a';
  draft.reading[0].groups[0].items[0].n=2;
  fs.writeFileSync(file('my draft.json'), JSON.stringify(draft));
  reject(/question 1/);
  fs.writeFileSync(file('my draft.json'), '{bad syntax');
  reject(/JSON/);
});

test('pack refuses links, oversized audio and oversized JSON', t => {
  const {run,file} = workspace(t);
  if (process.platform !== 'win32') {
    fs.writeFileSync(file('elsewhere.wav'), wav(0));
    fs.symlinkSync(file('elsewhere.wav'), file('part1.wav'));
    assert.match(run('pack','my draft.json','.','ready.json').stderr,/regular file/);
    fs.unlinkSync(file('part1.wav'));
  }
  fs.writeFileSync(file('part1.wav'),wav(1));
  fs.truncateSync(file('part1.wav'),32*1024*1024+1);
  assert.match(run('pack','my draft.json','.','ready.json').stderr,/32 MiB/);
  fs.truncateSync(file('my draft.json'),160*1024*1024+1);
  assert.match(run('validate','my draft.json').stderr,/160 MiB/);
  assert.equal(fs.existsSync(file('ready.json')),false);
});
