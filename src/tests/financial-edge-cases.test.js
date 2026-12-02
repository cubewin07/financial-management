// Financial UI edge cases: CarryOverCoverCard $0 budget guard, SavingsGoalsPage due-today & overdue
// styling, and BulkReviewForm saving locks + mobile scroll behavior.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { format, subDays } from 'date-fns';
import { renderPage } from './helpers/harness.js';
import { getLocalDateString } from '../utils/finance.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

console.log('--- Running financial UI edge case tests ---');

{
  const noBudget = await renderPage('components/dashboard/CarryOverCoverCard.jsx', {
    remaining: -50,
    budget: 0,
    reserve: 100,
    onAllocate() {},
  });
  assert.equal(noBudget, '', 'CarryOverCoverCard must not render when monthly budget is $0');

  const overBudget = await renderPage('components/dashboard/CarryOverCoverCard.jsx', {
    remaining: -25,
    budget: 200,
    reserve: 100,
    onAllocate() {},
  });
  assert.match(overBudget, /You&#x27;re \$25\.00 over budget/);

  const zeroRemaining = await renderPage('components/dashboard/CarryOverCoverCard.jsx', {
    remaining: 0,
    budget: 200,
    reserve: 100,
    onAllocate() {},
  });
  assert.match(zeroRemaining, /Your budget is used up/);
  console.log('✓ CarryOverCoverCard ignores $0 budget and handles over/zero-remaining budgets');
}

{
  const todayStr = getLocalDateString();
  const yesterdayStr = format(subDays(new Date(), 1), 'yyyy-MM-dd');

  const dueTodayHtml = await renderPage('pages/SavingsGoalsPage.jsx', {
    goals: [
      { id: 1, name: 'Laptop', target_amount: 1000, current_amount: 400, priority: 'high', deadline_date: todayStr },
    ],
  });
  assert.match(dueTodayHtml, /Due today/, 'goal due today shows Due today');
  assert.doesNotMatch(dueTodayHtml, /1 day left/, 'goal due today does not say 1 day left');
  assert.doesNotMatch(dueTodayHtml, /Save ~/, 'goal due today does not suggest monthly pace');
  assert.match(dueTodayHtml, /text-amber-300/, 'goal due today highlights pace in amber');

  const overdueHtml = await renderPage('pages/SavingsGoalsPage.jsx', {
    goals: [
      { id: 2, name: 'Trip', target_amount: 500, current_amount: 100, priority: 'medium', deadline_date: yesterdayStr },
    ],
  });
  assert.match(overdueHtml, /Deadline passed/);
  assert.match(overdueHtml, /text-rose-300/, 'overdue goal styles pace text in rose');
  assert.doesNotMatch(overdueHtml, /text-teal-300[^"]*">Deadline passed/, 'overdue mobile pace text is not teal');

  const savingsSrc = read('src/pages/SavingsGoalsPage.jsx');
  assert.doesNotMatch(savingsSrc, /Carry-over fully allocated!/, 'dead unreachable carry-over branch is removed');
  console.log('✓ SavingsGoalsPage handles due-today and overdue goals cleanly');
}

{
  const html = await renderPage('components/expenses/BulkReviewForm.jsx', {
    initialItems: [{ amount: 12.5, category: 'Food', date: '2026-10-01', note: 'Lunch' }],
    isSaving: true,
    onSave() {},
    onCancel() {},
  });
  const addRowBtn = html.match(/<button[^>]*>[\s\S]*?Add Row[\s\S]*?<\/button>/)?.[0] || '';
  assert.match(addRowBtn, /disabled=""/, 'Add Row is disabled while isSaving');

  const removeBtn = html.match(/<button[^>]*aria-label="Remove item 1"[^>]*>/)?.[0] || '';
  assert.match(removeBtn, /disabled=""/, 'Row Remove button is disabled while isSaving');

  const amountInput = html.match(/<input[^>]*placeholder="0\.00"[^>]*>/)?.[0] || '';
  assert.match(amountInput, /disabled=""/, 'Amount input is disabled while isSaving');

  const noteInput = html.match(/<input[^>]*placeholder="What was this for\?"[^>]*>/)?.[0] || '';
  assert.match(noteInput, /disabled=""/, 'Note input is disabled while isSaving');

  assert.doesNotMatch(html, /max-h-\[50dvh\]/, 'BulkReviewForm avoids nested mobile scroll container');
  console.log('✓ BulkReviewForm disables all controls while saving and avoids nested mobile scroll');
}

console.log('All financial UI edge case tests passed!');
process.exit(0);
