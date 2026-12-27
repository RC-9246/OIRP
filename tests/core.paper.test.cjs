// End-to-end proof of the original objective papers' scoring and validation.
// Keys here intentionally use variants and reverse both choose-TWO selections.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/listening.js');
require('../web/reading.js');
require('../web/bellhaven.js');
const {Core, LISTENING, READING, WRITING} = globalThis;
const paper = {
  version:1, id:'objective-smoke', title:'Full paper', track:'Academic',
  listening:LISTENING, reading:READING, writing:WRITING,
  speaking:{intro:['A question?'],card:'Describe a place.',follow:['Why?'],discussion:['Do people agree?']}
};
const attempts = {
  listening: ['Kelton','18','six','leaves','cotton','mill','drawing','Garden','shelf','forty-five',
    'B','C','A',['E','B'],null,'F','C','G','B','D','C','A','B','B','A','E','C','G','A','D',
    'railroad','wind','snow','grid','logs','sawdust','drainage','card','butter','pollution'],
  reading:['FALSE','TRUE','NOT GIVEN','chain','counterweight','drum','pencil','envelope','ledger','ferries',
    'glue','newspapers','photographs','v','ii','vii','iv','F','A','G','C','A','B','D','A','F',
    'B','D','A','C','E','C','F','A',['E','B'],null,'NO','NOT GIVEN','YES','NO']
};
test('both built-in objective papers and writing tasks pass import checks in built-in mode',()=>{
  assert.equal(Core.validate(paper,true),paper);
  assert.throws(()=>Core.validate(paper),/audio/);
});
const gt=globalThis.Bellhaven(paper);
const pilot={listening:attempts.listening,reading:[
  'D','A','B','E','F','C','B','FALSE','FALSE','TRUE','NOT GIVEN','TRUE','FALSE','NOT GIVEN',
  'dispatcher','barcode','safe','ruler','drying','receipt','D','A','C','G','travel receipts',
  'a demonstration','the training coordinator','ii','vi','ix','v','viii','i','iii','C','A','D','NO','YES','NOT GIVEN'
]};
test('Bellhaven has independent GT tasks, paired audio and no mutation of Academic keys',()=>{
  assert.equal(Core.validate(gt,true),gt);
  assert.throws(()=>Core.validate(gt),/audio/);
  assert.equal(gt.track,'General Training');
  assert.equal(gt.listening[2].groups[1].kind,'select');
  assert.equal(paper.listening[2].groups[1].kind,'matching');
  assert.deepEqual(gt.listening.map(p=>p.audio),paper.listening.map(p=>p.audio));
  assert.match(gt.writing[0].prompt,/Dear Sam,/);
  const text=gt.reading.flatMap(p=>p.paragraphs.map(a=>a.text)).join(' ');
  assert(Core.words(text)>=2150&&Core.words(text)<=2375);
});
for(const [source,answers] of [[paper,attempts],[gt,pilot]])for(const type of Object.keys(answers)) {
  const paper = source, attempts = answers;
  test(paper.track+' '+type+' complete paper, all correct, all blank and all 40 single-point omissions',()=>{
    const entries=attempts[type].map((v,i)=>[i+1,v]).filter(([,v])=>v!==null);
    const full=Object.fromEntries(entries), parts=paper[type];
    assert.equal(Core.answeredSet(parts,full).size,40);
    const report=Core.score(parts,full,type,paper.track);
    assert.equal(report.raw,40,JSON.stringify(report.questions.filter(q=>!q.correct)));
    assert.equal(report.band,9);
    assert.equal(Core.score(parts,{},type,paper.track).questions.filter(q=>q.blank).length,40);
    let omissions=0;
    for(const [n,value] of entries) {
      const variants=Array.isArray(value)?value.map(v=>[v]):[''];
      for(const variant of variants) {
        const reduced={...full,[n]:variant};
        const attempt=Core.score(parts,reduced,type,paper.track);
        assert.equal(attempt.raw,39,'question '+n);
        assert.equal(Core.answeredSet(parts,reduced).size,39);
        assert.equal(attempt.questions.filter(q=>q.blank).length,1);
        omissions++;
      }
    }
    assert.equal(omissions,40);
  });
}
