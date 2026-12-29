// SPDX-License-Identifier: GPL-3.0-only
// Run the shipped installer and build scripts. Speech, compilation, signing and
// opening an app are fixtures. Nothing is installed into the user's profile.
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');

const check = (name,fn) => test('Mac installer '+name,{skip:process.platform==='win32'},fn);
function install(t,{voice='fail',input='y\n',existing=false,buildOnly=false,compileError=false,copyError=false,direct=false}={}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'oirp local kit '));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file = name=>path.join(root,name);
  const create = (name,text)=>{
    fs.mkdirSync(path.dirname(file(name)),{recursive:true});
    fs.writeFileSync(file(name),text,{mode:0o700});
  };
  for(const name of ['Install-macOS.command','mac/build.sh'])
    create(name,fs.readFileSync(path.join(__dirname,'..',name)));
  for(const name of ['LICENSE','NOTICE.md','licenses/OIRP-legacy-MIT.txt','licenses/WebView2-exception.txt',
      'licenses/ielts-on-computer-MIT.txt','licenses/ielts-studio-MIT.txt','licenses/pdfjs-dist.txt',
      'web/index.html','web/test.js','web/test.css','web/test.svg']) create(name,'fixture');
  create('web/audio/part3.m4a','old untracked audio');
  create('saved.zip','old archive');
  const plist=fs.readFileSync(path.join(__dirname,'../mac/Info.plist'));
  create('mac/Info.plist',plist);
  if(existing===true||existing==='known'){
    create('OIRP.app/complete','old app');
    if(existing==='known')create('OIRP.app/Contents/Info.plist',plist);
  }

  create('tools/listening.py',`import os, sys
from pathlib import Path
assert sys.argv[2:] == ['--wav']
if os.environ['VOICE'] in ('replace','remove'):
    Path('OIRP.app').rename('previous.app')
if os.environ['VOICE'] in ('appear','replace'):
    Path('OIRP.app/Contents').mkdir(parents=True)
    Path('OIRP.app/Contents/Info.plist').write_bytes(Path('mac/Info.plist').read_bytes())
    Path('OIRP.app/complete').write_text('other app')
for i in range(1,5):
    if os.environ['VOICE'] == 'cancel': sys.exit(130)
    if i == 2 and os.environ['VOICE'] == 'fail':
        sys.exit('Part 2 voice unavailable')
    Path(sys.argv[1], f'part{i}.wav').write_bytes(
        b'' if i == 3 and os.environ['VOICE'] == 'empty' else b'fixture')
`);
  create('bin/xcrun',`#!/bin/bash
if [[ $1 == --find ]]; then exit 0; fi
touch "$HOME/compiled"
if [[ $LATE == 1 ]]; then
  mkdir OIRP.app
  echo complete > OIRP.app/new
fi
[[ $1 == swiftc && $COMPILE_ERROR == 0 ]] || exit 7
while [[ $# -gt 1 ]]; do shift; done
: > "$1"
`);
  create('bin/codesign','#!/bin/bash\nexit 0\n');
  create('bin/ditto','#!/bin/bash\nmkdir -p "$4" || exit 2\nif [[ $COPY_ERROR == 1 ]]; then exit 32; fi\ncp -R "$3/." "$4/"\n');
  create('bin/open','#!/bin/bash\nprintf "%s" "$1" > "$HOME/opened"\n');
  fs.mkdirSync(file('home'));
  fs.mkdirSync(file('tmp'));
  if(direct)for(let n=1;n<=4;n++)create('tracks/part'+n+'.wav','fixture');
  const args=direct?[file('mac/build.sh'),file('OIRP.app'),file('tracks')]:[file('Install-macOS.command')];
  const result=spawnSync('/bin/bash',args,{
    cwd:file('home'),input,encoding:'utf8',timeout:30000,
    env:{PATH:file('bin')+':/usr/bin:/bin',HOME:file('home'),TMPDIR:file('tmp'),
      VOICE:voice,COPY_ERROR:copyError?'1':'0',LATE:existing==='late'?'1':'0',OIRP_BUILD_ONLY:buildOnly?'1':'0',COMPILE_ERROR:compileError?'1':'0'}
  });
  assert.ifError(result.error);
  const log=result.stdout+result.stderr;
  assert.equal(fs.readFileSync(file('saved.zip'),'utf8'),'old archive');
  assert.equal(fs.readFileSync(file('web/audio/part3.m4a'),'utf8'),'old untracked audio');
  assert.deepEqual(fs.readdirSync(file('tmp')).filter(s=>/^oirp-(voices|build)\./.test(s)),[],log);
  assert.equal(fs.readdirSync(root).filter(s=>s.startsWith('.oirp-ready.')).length,0);
  return {file,log,status:result.status};
}

for(const voice of ['fail','empty'])check('offers an explicit fallback with zero bundled tracks after '+voice,t=>{
  const {file,log,status}=install(t,{voice});
  assert.equal(status,0,log);
  assert.match(log,/without built-in listening/i);
  assert.match(log,/不含内置听力/);
  assert.deepEqual(fs.readdirSync(file('OIRP.app/Contents/Resources/web/audio')),[]);
  assert.ok(fs.existsSync(file('OIRP.app/Contents/Resources/web/index.html')));
  assert.equal(fs.readFileSync(file('home/opened'),'utf8'),file('OIRP.app'));
});

for(const existing of [true,'known'])check('keeps an existing installation when speech fails, '+existing,t=>{
  const {file,log,status}=install(t,{existing});
  assert.notEqual(status,0,log);
  assert.equal(fs.readFileSync(file('OIRP.app/complete'),'utf8'),'old app');
  assert.ok(!fs.existsSync(file('home/compiled'))&&!fs.existsSync(file('home/opened')));
});

for(const voice of ['appear','replace','remove'])check('stops on a changed destination during rendering, '+voice,t=>{
  const {file,log,status}=install(t,{voice,existing:voice==='appear'?false:'known'});
  assert.notEqual(status,0,log);
  if(voice==='remove')assert.ok(!fs.existsSync(file('OIRP.app')));
  else assert.equal(fs.readFileSync(file('OIRP.app/complete'),'utf8'),'other app');
  if(voice!=='appear')assert.equal(fs.readFileSync(file('previous.app/complete'),'utf8'),'old app');
  assert.match(log,/destination changed/i);
  assert.match(log,/安装目标已变更/);
  assert.ok(!fs.existsSync(file('home/compiled'))&&!fs.existsSync(file('home/opened')));
});

for(const existing of [false,'known'])check('supports direct builds without a render step, '+existing,t=>{
  const {file,log,status}=install(t,{existing,direct:true});
  assert.equal(status,0,log);
  assert.equal(fs.readdirSync(file('OIRP.app/Contents/Resources/web/audio')).length,4);
  assert.ok(!fs.existsSync(file('home/opened')));
});

check('keeps a complete copy that appeared during the fallback build',t=>{
  const {file,log,status}=install(t,{existing:'late'});
  assert.notEqual(status,0,log);
  assert.equal(fs.readFileSync(file('OIRP.app/new'),'utf8').trim(),'complete');
  assert.ok(!fs.existsSync(file('home/opened')));
});

check('honours interrupted synthesis without offering or starting a fallback',t=>{
  const {file,log,status}=install(t,{voice:'cancel'});
  assert.equal(status,130,log);
  assert.doesNotMatch(log,/without built-in listening/i);
  assert.ok(!fs.existsSync(file('home/compiled'))&&!fs.existsSync(file('home/opened')));
});

for(const opts of [{input:'n\n'},{input:'\n'},{input:''},{buildOnly:true}])
  check('stops without interactive consent '+JSON.stringify(opts),t=>{
    const {file,log,status}=install(t,opts);
    assert.notEqual(status,0,log);
    assert.ok(!fs.existsSync(file('OIRP.app'))&&!fs.existsSync(file('home/compiled'))&&!fs.existsSync(file('home/opened')));
  });

check('passes all four generated tracks to a complete build, keeping build-only quiet',t=>{
  const {file,log,status}=install(t,{voice:'ok',buildOnly:true,input:''});
  assert.equal(status,0,log);
  assert.deepEqual(fs.readdirSync(file('OIRP.app/Contents/Resources/web/audio')).sort(),
    ['part1.wav','part2.wav','part3.wav','part4.wav']);
  assert.ok(!fs.existsSync(file('home/opened')));
});

check('cleans its generated tracks even if compilation fails',t=>{
  const {file,status}=install(t,{voice:'ok',compileError:true});
  assert.equal(status,7);
  assert.ok(!fs.existsSync(file('OIRP.app'))&&!fs.existsSync(file('home/opened')));
});

check('a complete build does not replace another app created during compilation',t=>{
  const {status,file}=install(t,{voice:'ok',existing:'late'});
  assert.notEqual(status,0);
  assert.equal(fs.readFileSync(file('OIRP.app/new'),'utf8').trim(),'complete');
  assert.ok(!fs.existsSync(file('home/opened')));
});
for (const voice of ['ok','fail'])check('failed copy leaves a clean destination for retry, '+voice,t=>{
  const {status,file}=install(t,{voice,copyError:true});
  assert.notEqual(status,0);
  assert.ok(!fs.existsSync(file('OIRP.app')));
  assert.ok(!fs.existsSync(file('home/opened')));
});

for(const copyError of [true,false])check('updates only a recognised application after a verified copy, copyError='+copyError,t=>{
  const {file,status,log}=install(t,{voice:'ok',existing:'known',copyError});
  if(copyError){
    assert.notEqual(status,0);
    assert.equal(fs.readFileSync(file('OIRP.app/complete'),'utf8'),'old app');
  }else{
    assert.equal(status,0,log);
    assert.ok(!fs.existsSync(file('OIRP.app/complete')));
    assert.equal(fs.readdirSync(file('OIRP.app/Contents/Resources/web/audio')).length,4);
  }
});
check('an unrecognised destination is never replaced by a complete build',t=>{
  const {file,status}=install(t,{voice:'ok',existing:true});
  assert.notEqual(status,0);
  assert.equal(fs.readFileSync(file('OIRP.app/complete'),'utf8'),'old app');
  assert.ok(!fs.existsSync(file('home/opened')));
});
