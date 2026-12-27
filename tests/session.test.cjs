const test=require('node:test'), assert=require('node:assert/strict');
require('../web/session.js');
const seconds=[449,450,451,450];
test('four embedded previews are not double counted; single 120s check',()=>{
 const s=Session.create('full','strict',seconds,1000);
 assert.equal(s.duration,1920);
 assert.deepEqual(Session.locate(s,450000),{index:1,offset:0});
 assert.equal(Session.locate(s,1801000).index,4);
 assert.equal(Session.pause(s,41000),s);
 assert.equal(Session.remaining(s,61000),1860);
 assert.equal(Session.advance(s,61000),s);
});
test('strict catches up across deadlines, protects answers and cannot duplicate',()=>{
 const s=Session.create('full','strict',seconds,0);
 s.answers[1]='test';
 const r=Session.catchUp(s,1920000);
 assert.equal(r.section,'reading'); assert.equal(r.results[0].answers[1],'test');
 assert.deepEqual(r.answers,{}); assert.equal(r.deadline,5520000);
 const end=Session.catchUp(r,99999999);
 assert.equal(end.status,'complete');assert.equal(end.results.length,3);
 assert.equal(end.results[2].completedAt,9120000);
 assert.equal(Session.catchUp(end,99999999),end);
});
test('practice may pause and submit; restart rolls clock by exact interval',()=>{
 const s=Session.create('writing','practice',[],500);
 const p=Session.pause(s,2500);
 assert.equal(Session.remaining(p,10000500),3598);
 assert.equal(Session.catchUp(p,10000500),p);
 const r=Session.resume(p,4500);assert.equal(r.deadline,3602500);
 assert.equal(Session.advance(r,9000).status,'complete');
 assert.throws(()=>Session.create('listening','strict',[1,2,3,4]));
});
test('highlights coalesce and support removal without modifying text',()=>{
 require('../web/words.js');
 const stream=Words.tokenize([{text:'An  old map'},{text:'New fields'}]);
 assert.equal(stream.wordCount,5);
 const a=Words.addHighlight(Words.addHighlight([],2,3),1,2);
 assert.deepEqual([...Words.coverageSet(a)],[1,2,3]);
 assert.equal(Words.removeHighlightAt(a,2).length,0);
});
