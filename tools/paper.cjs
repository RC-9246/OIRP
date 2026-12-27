#!/usr/bin/env node
// OIRP paper v1. Only built-in modules and the same validator as the desktop app.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
require('../web/core.js');
const {Core} = globalThis;
const MiB = 1024 * 1024;
const formats = {m4a:'audio/mp4', wav:'audio/wav', mp3:'audio/mpeg'};
const usage = [
  'node tools/paper.cjs template DEST.json',
  'node tools/paper.cjs template-gt DEST.json',
  'node tools/paper.cjs pack INPUT.json AUDIO_DIR OUTPUT.json',
  'node tools/paper.cjs validate INPUT.json',
  'See docs/papers.md. Use only original or authorised materials.'
].join('\n');

function readLocal(file, limit) {
  const check = stat => {
    if (!stat.isFile()) throw Error('Expected a regular file, without a symbolic link.');
    if (stat.size > limit * MiB) throw Error('File exceeds ' + limit + ' MiB.');
  };
  check(fs.lstatSync(file));
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    check(fs.fstatSync(fd));
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function readJSON(file) {
  const bytes = readLocal(file, 160);
  try {
    return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
  } catch {
    throw Error('Invalid UTF-8 JSON. Check quotes, commas and braces.');
  }
}

function saveJSON(file, paper, pretty=false) {
  if (!/\.json$/i.test(file)) throw Error('Choose a new file ending in .json.');
  const json = JSON.stringify(paper,null,pretty ? 2 : 0) + '\n';
  if (Buffer.byteLength(json) > 160 * MiB) throw Error('Packed JSON exceeds 160 MiB.');
  fs.writeFileSync(file,json,{flag:'wx', mode:0o600});
}

function template() {
  require('../web/listening.js');
  require('../web/reading.js');
  require('../web/speaking.js');
  const {LISTENING, READING, WRITING, Speaking} = globalThis;
  return Core.validate({
    version:1, id:'harbour-template-v1', title:'Harbour practice copy', track:'Academic',
    listening:LISTENING, reading:READING, writing:WRITING, speaking:Speaking.paper
  },true);
}

function pack(file, audioDir) {
  const paper = Core.validate(readJSON(file),true);
  // Never resolve a path from JSON. The draft markers identify slots only.
  for (const [i,part] of paper.listening.entries()) {
    if (part.audio !== 'audio/part' + (i+1) + '.m4a') {
      throw Error('Use the original audio marker for listening part ' + (i+1) + '.');
    }
  }
  const root = fs.realpathSync(audioDir);
  let bytes = 0;
  for (const [i,part] of paper.listening.entries()) {
    const stem = 'part' + (i+1);
    const matches = Object.keys(formats).filter(ext =>
      fs.lstatSync(path.join(root,stem+'.'+ext),{throwIfNoEntry:false}));
    if (matches.length !== 1) throw Error('Provide exactly one ' + stem + '.m4a, .wav or .mp3.');
    const ext = matches[0];
    const data = readLocal(path.join(root,stem+'.'+ext),32);
    bytes += data.length;
    if (bytes > 96 * MiB) throw Error('Total media exceeds 96 MiB.');
    part.audio = 'data:' + formats[ext] + ';base64,' + data.toString('base64');
  }
  return Core.validate(paper);
}

function main([command, ...args]) {
  if ((command === 'template' || command === 'template-gt') && args.length === 1) {
    const source = template();
    if (command === 'template-gt') require('../web/bellhaven.js');
    const draft = command === 'template-gt' ? globalThis.Bellhaven(source) : source;
    saveJSON(args[0], Core.validate(draft, true), true);
    console.log('Draft saved. Edit the text and keys, then pack four local recordings.');
  } else if (command === 'pack' && args.length === 3) {
    saveJSON(args[2], pack(args[0],args[1]));
    console.log('Paper packed. Check listening duration and playback in OIRP.');
  } else if (command === 'validate' && args.length === 1) {
    const paper = Core.validate(readJSON(args[0]));
    console.log('Valid OIRP v1 ' + paper.track +
      ' structure and media headers. Playback and timing still need a device check.');
  } else if (command === '--help' || command === '-h') {
    console.log(usage);
  } else {
    throw Error(usage);
  }
}

try {
  main(process.argv.slice(2));
} catch (e) {
  console.error('OIRP • ' + (e.code === 'EEXIST' ? 'Destination exists. Choose a new filename.' : e.message));
  process.exitCode = 1;
}
