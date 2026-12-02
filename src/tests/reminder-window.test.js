// A bill alerts only once its own reminder window has opened, on every screen.
import assert from 'node:assert/strict';
import { addDays, format } from 'date-fns';
import { renderPage } from './helpers/harness.js';

console.log('--- Running reminder window tests ---');

const bill = (id, label, dueIn, remind) => ({
  id, label, amount: 10, base_amount: 10, currency: 'NZD', frequency: 'monthly', active: true,
  start_date: format(addDays(new Date(), dueIn), 'yyyy-MM-dd'), remind_days_before: remind,
});
const subscriptions = [
  bill(1, 'Inside-window', 2, 3),
  bill(2, 'Not-yet-due', 20, 3),
  bill(3, 'Same-day-only', 5, 0),
  bill(4, 'Beyond-thirty', 45, 60),
];

{
  const html = await renderPage('pages/NotificationsPage.jsx', { subscriptions });
  assert.ok(html.includes('Inside-window'));
  for (const label of ['Not-yet-due', 'Same-day-only', 'Beyond-thirty']) {
    assert.equal(html.includes(label), false, `${label} should not alert yet`);
  }
  console.log('✓ the notifications page respects each reminder window');
}

{
  const html = await renderPage('components/shell/Topbar.jsx', { subscriptions });
  assert.match(html, />1<\/span>/, 'the bell badge counts only open reminder windows');
  const quiet = await renderPage('components/shell/Topbar.jsx', { subscriptions: subscriptions.slice(1) });
  assert.doesNotMatch(quiet, /rounded-full bg-\[var\(--secondary-container\)\]/, 'no badge when nothing is due');
  console.log('✓ the top bar bell respects each reminder window');
}

console.log('All reminder window tests passed!');
