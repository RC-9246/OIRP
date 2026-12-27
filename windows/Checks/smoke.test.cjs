// Exercise the same WebView2 assertions as the published Windows entry.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../WindowsSmoke.cs'), 'utf8').split('"""')[1];
const focus = source.slice(source.indexOf('const checkFocus='), source.indexOf('checkFocus();'));

test('answer focus depends on the host window but the active input is always required', () => {
  function check(focused, duration, reduced=false, active=true, pseudo=focused) {
    const input8 = {matches:selector=>selector===':focus' && pseudo};
    vm.runInNewContext(focus+'checkFocus()', {
      input8, motionOff:reduced, requireState:assert.ok,
      document:{activeElement:active?input8:null, hasFocus:()=>focused},
      getComputedStyle:()=>({transitionDuration:duration})
    });
  }
  for (const focused of [true,false]) {
    const expected = focused?'0.1s':'0.2s';
    check(focused,expected);
    check(focused,'0s',true);
    assert.throws(()=>check(focused,focused?'0.2s':'0.1s'),assert.AssertionError);
    assert.throws(()=>check(focused,expected,true),assert.AssertionError);
    assert.throws(()=>check(focused,expected,false,false),assert.AssertionError);
    assert.throws(()=>check(focused,expected,false,true,!focused),assert.AssertionError);
  }
});

async function check(advance) {
  const probe = source.slice(source.indexOf('const playing=async'), source.indexOf('Date.now=()=>'));
  const track = {
    paused:false, seeking:false, readyState:4, muted:true, currentTime:0.5,
    currentSrc:'https://oirp.local/audio/part1.wav',
    played:{length:1, start:()=>0, end:()=>0.5}
  };
  const until = async predicate => {
    if (predicate()) return;
    advance(track);
    if (!predicate()) throw Error('No playback');
  };
  await vm.runInNewContext(probe + 'playing(0)', {tracks:[track], until, requireState:assert.ok});
}

test('a completed recovery seek alone cannot pass the Windows audio check', async () => {
  await assert.rejects(check(track => { track.currentTime = 2; }), /No playback/);
});

test('the Windows audio check accepts subsequent playback after a seek', async () => {
  await check(track => {
    track.currentTime = 2.1;
    track.played = {length:2, start:i=>[0,2][i], end:i=>[0.5,2.1][i]};
  });
});
