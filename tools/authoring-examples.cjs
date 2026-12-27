#!/usr/bin/env node
// Regenerate only the five public, synthetic authoring downloads. No inputs.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
if (args.length && (args.length!==1 || args[0]!=='--check')) {
  throw new Error('Usage: node tools/authoring-examples.cjs [--check]');
}
const check = args.length===1;
require('../web/core.js');
require('../web/listening.js');
require('../web/reading.js');
require('../web/speaking.js');
require('../web/authoring.js');
const {Authoring,Core} = globalThis;
const single = Authoring.example('single');
const full = Authoring.example('full');
Core.validate(full.paper,true);
Core.validate({...full.paper,writing:single.paper.writing,track:single.paper.track},true);
const json = obj => JSON.stringify(obj,null,2);
const files = {
  'prompt.en.txt':Authoring.prompt('en'),
  'prompt.zh-CN.txt':Authoring.prompt('zh'),
  'oirp-draft-v1.schema.json':json(Authoring.schema),
  'example-single.json':json(single),
  'example-full.json':json(full)
};
const out = path.resolve(__dirname,'../docs/authoring');
if (!check) fs.mkdirSync(out,{recursive:true});
for (const [name,value] of Object.entries(files)) {
  const file = path.join(out,name);
  if (check) {
    if (fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n')!==value+'\n') {
      throw new Error('Stale download '+name+'. Run node tools/authoring-examples.cjs');
    }
  } else {
    fs.writeFileSync(file,value+'\n','utf8');
  }
}
console.log(check ? 'All five OIRP authoring downloads are current.' : 'Generated five OIRP authoring downloads.');
