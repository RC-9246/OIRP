'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/reading.js');
const {WRITING, WritingChart} = globalThis;
const chart = WRITING[0].chart;

test('Westford graphic has five pairs of accurately scaled bars, values, legend and labels', () => {
  const svg = WritingChart(chart);
  assert.match(svg, /viewBox="0 0 550 330"/);
  assert.match(svg, /role="img"/);
  assert.match(svg, /<title>Use of public library services in Westford<\/title>/);
  assert.match(svg, />% of adults<\/text>/);
  for (const year of ['2005','2025']) assert.ok(svg.includes('>'+year+'</text>'));
  assert.equal((svg.match(/rotate\(-30 /g)||[]).length,5);
  for (const label of chart.labels) assert.ok(svg.includes('>'+label+'</text>'));
  for (let tick=0;tick<=80;tick+=10) assert.ok(svg.includes('>'+tick+'</text>'));
  const bars = [...svg.matchAll(/<rect class="w-bar" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)];
  const values=[68,54,22,38,41,16,12,29,19,38];
  assert.equal(bars.length,10);
  assert.deepEqual([...svg.matchAll(/<text class="w-value" [^>]*>(\d+)<\/text>/g)].map(m=>Number(m[1])),values);
  bars.forEach((m,i) => {
    const [x,y,w,height]=m.slice(1).map(Number);
    assert.ok(x>50 && x+w<540 && y>55 && y<225);
    if(i)assert.ok(x>Number(bars[i-1][1])+Number(bars[i-1][3]));
    assert.ok(Math.abs(height-2.1*values[i])<0.001);
    assert.ok(Math.abs(y+height-225)<0.001);
  });
  assert.doesNotMatch(svg, /<script|href=|url\(|<foreignObject/i);
});

test('only the original Westford chart is eligible, including a copy with different property order', () => {
  const {labels,title,series,unit} = structuredClone(chart);
  assert.equal(WritingChart({labels,title,series,unit}), WritingChart(chart));
  for (const input of [undefined,null,{},[],0,{...chart,extra:1},{...chart,labels:labels.slice(1)},
    {...chart,title:'<img src=x>'},{...chart,unit:'percentage'},{...chart,series:[...series,null]}]) {
    assert.equal(WritingChart(input),null);
  }
  for (const change of [
    c=>c.series[0].name='2019',
    c=>c.series[0].values[0]=69,
    c=>c.series[0].values[0]='68',
    c=>c.series[0].values.pop(),
    c=>c.labels[0]='<svg onload="alert(1)">',
    c=>c.series[1].other=12
  ]) {
    const copy=structuredClone(chart);
    change(copy);
    assert.equal(WritingChart(copy),null);
  }
});
