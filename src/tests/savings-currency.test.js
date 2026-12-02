// A goal keeps its own currency; totals and carry-over live in the budget currency.
// Nothing may cross between the two without an exchange rate.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { createRequire } from 'node:module';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { getGoalsTotals, formatCurrency } from '../utils/finance.js';
import { withConvertedGoalAmounts } from '../utils/exchangeRates.js';
import {
  allocateCarryOverToGoal,
  getSuggestedGoalAllocation,
} from '../utils/carryOver.js';

const rates = { NZD: 1, USD: 0.5, VND: 14000 };
const goals = [
  { id: 1, name: 'Local', currency: 'NZD', current_amount: 100, target_amount: 400 },
  { id: 2, name: 'Trip', currency: 'USD', current_amount: 50, target_amount: 100 },
];

console.log('--- Running savings currency tests ---');

{
  const converted = withConvertedGoalAmounts(goals, 'NZD', rates);
  assert.equal(converted[1].current_amount, 50, 'stored amounts stay in the goal currency');
  assert.equal(converted[1].base_current_amount, 100);
  assert.equal(converted[1].base_target_amount, 200);

  const totals = getGoalsTotals(converted);
  assert.equal(totals.saved, 200);
  assert.equal(totals.target, 600);
  assert.equal(totals.remaining, 400);
  assert.equal(totals.percent, 33);
  console.log('✓ totals add goals in the budget currency');
}

{
  const converted = withConvertedGoalAmounts(
    [goals[0], { id: 3, currency: 'XXX', current_amount: 999, target_amount: 999 }, { id: 4, current_amount: 5, target_amount: 10 }],
    'NZD',
    rates
  );
  assert.equal(converted[1].conversion_missing, true);
  assert.equal(converted[2].currency, 'NZD', 'a goal with no currency uses the budget currency');
  assert.equal(getGoalsTotals(converted).saved, 105, 'an unknown currency counts as 0, never as 1:1');
  console.log('✓ goals without a rate are left out of totals');
}

// Records every money movement so the test can check what was taken and what arrived.
const ledger = (overrides = {}) => {
  const moves = [];
  return {
    moves,
    args: {
      amount: 100,
      goal: goals[1],
      carryOver: 500,
      budgetCurrency: 'NZD',
      rates,
      ratesReady: true,
      takeFromCarryOver: async (value) => { moves.push(['take', value]); return true; },
      depositToGoal: async (id, value) => { moves.push(['deposit', id, value]); },
      refundToCarryOver: async (value) => { moves.push(['refund', value]); return true; },
      ...overrides,
    },
  };
};

{
  const { moves, args } = ledger();
  await allocateCarryOverToGoal(args);
  assert.deepEqual(moves, [['take', 100], ['deposit', 2, 50]]);
  console.log('✓ carry-over is converted into the goal currency before deposit');
}

{
  const { moves, args } = ledger({ depositToGoal: async () => { throw new Error('offline'); } });
  await assert.rejects(allocateCarryOverToGoal(args), /offline/);
  assert.deepEqual(moves, [['take', 100], ['refund', 100]], 'the refund is in the budget currency');
  console.log('✓ a failed deposit refunds the original budget-currency amount');
}

for (const [label, overrides, message] of [
  ['unknown currency', { goal: { id: 9, currency: 'XXX' } }, /exchange rate/i],
  ['rates still loading', { ratesReady: false }, /still loading/i],
  ['too small to convert', { amount: 0.01, goal: { id: 9, currency: 'USD' }, rates: { NZD: 1, USD: 0.1 } }, /too small/i],
  ['missing goal', { goal: undefined }, /goal/i],
  ['more than available', { amount: 501 }, /exceeds/i],
  ['zero', { amount: 0 }, /greater than zero/i],
]) {
  const { moves, args } = ledger(overrides);
  await assert.rejects(allocateCarryOverToGoal(args), message, label);
  assert.deepEqual(moves, [], `${label}: no money may move`);
}
console.log('✓ transfers that cannot be converted safely move nothing');

{
  const { moves, args } = ledger({ goal: goals[0], ratesReady: false });
  await allocateCarryOverToGoal(args);
  assert.deepEqual(moves, [['take', 100], ['deposit', 1, 100]]);
  console.log('✓ same-currency transfers need no rates');
}

{
  // USD 50 short = NZD 100.
  assert.equal(getSuggestedGoalAllocation(goals[1], 500, 'NZD', rates), 100);
  assert.equal(getSuggestedGoalAllocation(goals[1], 30, 'NZD', rates), 30, 'capped at the carry-over');
  // Rounding must not leave the goal a few dong short.
  const dong = { currency: 'VND', current_amount: 0, target_amount: 1000000 };
  const suggested = getSuggestedGoalAllocation(dong, 500, 'NZD', rates);
  assert.ok(suggested * rates.VND >= dong.target_amount, `${suggested} NZD should fill the goal`);
  assert.ok(suggested - dong.target_amount / rates.VND < 0.01 + 1e-9);
  assert.equal(getSuggestedGoalAllocation({ ...goals[1], current_amount: 100 }, 80, 'NZD', rates), 80);
  console.log('✓ suggested amounts are expressed in the budget currency');
}

// The screens must label each goal with its own currency and totals with the budget currency.
{
  const require = createRequire(import.meta.url);
  const render = async (relative, props) => {
    const { outputFiles } = await esbuild.build({
      entryPoints: [fileURLToPath(new URL(relative, import.meta.url))],
      bundle: true,
      write: false,
      platform: 'node',
      format: 'cjs',
      jsx: 'automatic',
      packages: 'external',
      plugins: [{
        name: 'no-confirm-context',
        setup(build) {
          build.onResolve({ filter: /ConfirmationContext$/ }, () => ({ path: 'confirm', namespace: 'stub' }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const useConfirm = () => async () => true;' }));
        },
      }],
    });
    const module = { exports: {} };
    new Function('require', 'module', outputFiles[0].text)(require, module);
    const { StaticRouter } = require('react-router');
    return ReactDOMServer.renderToStaticMarkup(
      React.createElement(StaticRouter, { location: '/' }, React.createElement(module.exports.default, props))
    );
  };

  const converted = withConvertedGoalAmounts(goals, 'NZD', rates);
  for (const file of ['../pages/SavingsGoalsPage.jsx', '../components/dashboard/SavingsGoalWidget.jsx']) {
    const html = await render(file, { goals: converted, defaultCurrency: 'NZD' });
    assert.ok(html.includes(formatCurrency(50, 'USD')), `${file} shows the USD goal in USD`);
    // en-NZ prints NZD as "$50.00" and USD as "US$50.00".
    assert.equal(formatCurrency(50, 'NZD'), '$50.00');
    assert.equal(/(?<!US)\$50\.00 \//.test(html), false, `${file} must not relabel USD 50 as NZD`);
    assert.ok(html.includes(formatCurrency(200, 'NZD')), `${file} totals in the budget currency`);
  }
  console.log('✓ goal cards use the goal currency and totals use the budget currency');
}

console.log('All savings currency tests passed!');
