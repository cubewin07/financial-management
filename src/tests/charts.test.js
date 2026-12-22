// Chart foundations: category colours stay distinct and axes land on round numbers.
import assert from 'node:assert/strict';
import { CATEGORIES, CATEGORY_COLOR_PALETTE, getCategoryColor } from '../utils/finance.js';
import { getNiceTicks } from '../utils/chartScale.js';

console.log('--- Running chart tests ---');

{
  const colors = CATEGORIES.map(getCategoryColor);
  assert.equal(new Set(colors).size, CATEGORIES.length, 'no two built-in categories share a colour');
  assert.equal(getCategoryColor(' FOOD '), getCategoryColor('Food'));
  assert.ok(CATEGORY_COLOR_PALETTE.includes(getCategoryColor('Pets')), 'custom categories get a palette hue');
  assert.equal(getCategoryColor('Pets'), getCategoryColor('pets'), 'and keep it');
  console.log('✓ category colours are distinct and stable');
}

{
  assert.deepEqual(getNiceTicks(1681.56), [0, 500, 1000, 1500, 2000]);
  assert.deepEqual(getNiceTicks(100), [0, 25, 50, 75, 100]);
  assert.deepEqual(getNiceTicks(34200, { min: 30100 }), [30000, 32000, 34000, 36000]);
  assert.deepEqual(getNiceTicks(0), [0, 1], 'an empty chart still has an axis');
  for (const max of [0.8, 7, 63, 419, 9999, 123456]) {
    const ticks = getNiceTicks(max);
    assert.equal(ticks[0], 0);
    assert.ok(ticks.at(-1) >= max && ticks.length <= 6, `${max} fits in ${ticks}`);
  }
  console.log('✓ axis ticks are round and cover the data');
}

console.log('All chart tests passed!');
process.exit(0);
