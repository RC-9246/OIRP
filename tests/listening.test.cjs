'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const child = require('node:child_process');

test('Original listening paper covers 40 independently keyed slots', () => {
  require('../web/listening.js');
  const parts = globalThis.LISTENING;
  assert.equal(parts.length, 4);
  const kinds = new Set();
  for (const [p, part] of parts.entries()) {
    assert.equal(part.audio, 'audio/part' + (p+1) + '.m4a');
    let next = p * 10 + 1;
    for (const group of part.groups) {
      kinds.add(group.kind);
      if (group.pick) {
        assert.equal(group.items.length, group.pick);
        assert.equal(new Set(group.items.map(q=>q.key[0])).size, group.pick);
      }
      for (const item of group.items) {
        assert.equal(item.n,next++);
        assert.ok(item.key.length > 0);
        assert.ok(item.explanation?.length > 20);
        const options = item.options || group.options;
        if (options) {
          for (const key of item.key) assert.ok(/^[A-Z]$/.test(key) && options[key.charCodeAt(0)-65]);
        } else {
          assert.equal((item.row?.join(' ') || item.prompt).split('___').length,2);
          for (const key of item.key) assert.ok(key && key.split(/\s+/).length <= group.limit);
        }
        if (item.row) assert.equal(item.row.length, group.columns.length);
      }
    }
    assert.equal(next, p * 10 + 11);
  }
  for (const kind of ['form','table','multi','map','single','matching','note']) assert.ok(kinds.has(kind));
});

test('Recordings have pre-reading, midpoint and checking intervals, with the correct number of conversation partners', () => {
  const scripts = require('../tools/listening.json');
  assert.equal(scripts.length, 4);
  for (const [i, script] of scripts.entries()) {
    assert.ok(script.map(a=>a.text).join(' ').split(/\s+/).length >= 650);
    assert.equal(new Set(script.map(a=>a.speaker)).size, i%2 ? 2 : 3);
    assert.deepEqual(script.filter(a=>a.gap>=15).map(a=>a.gap), [30,30,30]);
    for (const line of script) {
      assert.ok(line.text && line.gap >= 0 && line.gap <= 30);
      assert.ok(['Daniel','Karen','Moira','Samantha'].includes(line.speaker));
    }
  }
});

test('The independent transcript solve earns 40/40 and order does not matter for 14–15', () => {
  require('../web/listening.js');
  require('../web/core.js');
  const words = ('Kelton 18 6 leaves cotton Mill drawing garden shelf 45 ' +
    'B C A B E F C G B D C A B B A E C G A D ' +
    'railway wind snow grid logs sawdust drainage card butter pollution').split(' ');
  const answers = Object.fromEntries(words.map((word,i) => [i+1,word]));
  answers[14]=['E','B'];
  delete answers[15];
  const raw = () => globalThis.Core.score(globalThis.LISTENING,answers,'listening').raw;
  assert.equal(raw(),40);
  Object.assign(answers,{2:'18th',3:'six',10:'forty-five',31:'station'});
  assert.equal(raw(),40);
  answers[14]=['E','D'];
  assert.equal(raw(),39);
});

function audioFile(i) {
  const base = path.resolve(process.env.OIRP_AUDIO_DIR, 'part'+i);
  return fs.existsSync(base+'.m4a') ? base+'.m4a' : base+'.wav';
}

test('Locally rendered audio totals 30 minutes, excluding the separate 2-minute review', {
  skip: !(process.env.OIRP_AUDIO_DIR && process.platform === 'darwin')
}, () => {
  let duration = 0;
  for (let i=1; i<=4; ++i) {
    const file = audioFile(i);
    assert.ok(fs.statSync(file).size > 1000000);
    const meta = child.execFileSync('/usr/bin/afinfo',[file],{encoding:'utf8'});
    assert.match(meta,/1 ch,\s+22050 Hz, (?:aac|Int16)/);
    const seconds = Number(meta.match(/estimated duration: ([\d.]+)/)[1]);
    assert.ok(Math.abs(seconds - 450) < .1);
    duration += seconds;
  }
  assert.ok(Math.abs(duration - 1800) < .4);
});

test('Speech is audible and every track has exactly three long 30-second silences', {
  skip: !process.env.OIRP_AUDIO_DIR || process.env.OIRP_FIXTURE_AUDIO==='1' ||
    (!process.env.OIRP_FFMPEG && [1,2,3,4].some(i=>audioFile(i).endsWith('.m4a')))
}, () => {
  for (let i=1; i<=4; ++i) {
    const file=audioFile(i);
    // The generator writes a canonical 44-byte PCM header. For compressed files,
    // decode the actual packet stream with the optional local tool.
    const pcm=file.endsWith('.wav') ? fs.readFileSync(file).subarray(44) :
      child.execFileSync(process.env.OIRP_FFMPEG,
        ['-v','error','-nostdin','-i',file,'-f','s16le','-ac','1','-ar','22050','-'],
        {maxBuffer:24000000});
    const pauses=[];
    let quiet=0, active=0, energy=0;
    for (let p=0; p+4410<=pcm.length; p+=4410) {
      let e=0;
      for (let j=0;j<4410;j+=2) e+=pcm.readInt16LE(p+j)**2;
      energy+=e;
      if (Math.sqrt(e/2205)<80) quiet++;
      else {
        if (quiet>100) pauses.push(quiet/10);
        quiet=0;
        active++;
      }
    }
    if (quiet>100) pauses.push(quiet/10);
    assert.ok(active>2400 && Math.sqrt(energy/(pcm.length/2))>1000);
    assert.equal(pauses.length,3);
    assert.ok(pauses.every(s=>s>=29.8 && s<31.8), JSON.stringify(pauses));
  }
});
