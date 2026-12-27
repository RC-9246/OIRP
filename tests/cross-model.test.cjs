const test = require('node:test');
const assert = require('node:assert/strict');
const {reviews} = require('../calibration/blind-ratings.json');
const audit = require('../calibration/cross-model.json');
test('recalculate cross-model agreement on the frozen synthetic writing sample', () => {
  const rows = Object.entries(audit.third).flatMap(([id, bands]) =>
    bands.map((band,i) => [reviews[0][id].bands[i],reviews[1][id].bands[i],band]));
  assert.equal(rows.length,audit.criteriaCompared);
  assert.equal(rows.filter(([a,b,c])=>a===c).length,audit.agreementWithFirst);
  assert.equal(rows.filter(([a,b,c])=>b===c).length,audit.agreementWithSecond);
  assert.equal(rows.filter(([a,b,c])=>a===b && b===c).length,audit.unanimous);
  assert.equal(Math.max(...rows.map(row => Math.max(...row) - Math.min(...row))),audit.largestDifference);
});
