// Mobile UX density, chart controls & shell polish (Issue #46).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPage } from './helpers/harness.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

console.log('--- Running mobile polish & chart tests ---');

{
  const dashSrc = read('src/pages/DashboardPage.jsx');
  assert.match(dashSrc, /flex flex-col/, 'DashboardPage uses flex-col for responsive mobile ordering');
  const heroOrder = dashSrc.match(/order-(\d+) sm:order-none[^"]*">\s*<div[^>]*>\s*<BalanceHero/)?.[1];
  const listsOrder = dashSrc.match(/order-(\d+) sm:order-none grid/)?.[1];
  assert.ok(heroOrder && listsOrder, 'BalanceHero and the lists have responsive mobile order classes');
  assert.ok(Number(heroOrder) < Number(listsOrder), 'BalanceHero appears before the lists on mobile');

  const { getMonthVerdict } = await import('../utils/monthVerdict.js');
  const heroHtml = await renderPage('components/dashboard/BalanceHero.jsx', {
    remaining: 100, effectiveBudget: 1000, spent: 900, monthName: 'December',
    verdict: getMonthVerdict({ totalSpent: 900, effectiveBudget: 1000, now: new Date(2026, 11, 15) }),
  });
  assert.match(heroHtml, /Heading for \$860\.00 over budget|Early signs point to \$860\.00 over budget/, 'the balance card says where the month is heading');
  assert.match(heroHtml, /Keep to \$5\.88 a day for the 17 days left/, 'and what is safe to spend');

  const goalsHtml = await renderPage('components/dashboard/SavingsGoalWidget.jsx', {
    goals: [{ id: 1, name: 'Emergency Fund', target_amount: 1000, current_amount: 250, priority: 'high' }],
  });
  assert.match(goalsHtml, /sm:hidden/, 'SavingsGoalWidget renders condensed mobile rows');
  assert.match(goalsHtml, /hidden sm:block/, 'SavingsGoalWidget preserves detailed desktop cards');
  console.log('✓ Dashboard prioritizes BalanceHero on mobile and condenses SavingsGoalWidget');
}

{
  const breakdownSrc = read('src/pages/SpendingBreakdownPage.jsx');
  assert.match(
    breakdownSrc,
    /selectedCategory && activeTab !== 'transactions'[\s\S]*?lg:hidden/,
    'SpendingBreakdownPage shows a mobile jump chip when a category filter is selected off-screen',
  );

  const metricHtml = await renderPage('components/SummaryMetricCard.jsx', {
    featured: true,
    label: 'Budget Remaining',
    value: '$1,234.56',
    hint: '14 transactions recorded',
  });
  const labelClass = metricHtml.match(/<span class="([^"]*)"[^>]*>Budget Remaining/)?.[1] || '';
  const hintClass = metricHtml.match(/<span class="([^"]*)"[^>]*>14 transactions recorded/)?.[1] || '';
  assert.ok(!labelClass.split(/\s+/).includes('truncate'), 'SummaryMetricCard label wraps instead of truncating');
  assert.ok(!hintClass.split(/\s+/).includes('truncate'), 'SummaryMetricCard hint wraps instead of truncating');
  console.log('✓ SpendingBreakdownPage adds mobile filter jump chip and SummaryMetricCard avoids clipping');
}

{
  const chartHtml = await renderPage('components/dashboard/MonthlySpendingChart.jsx', {
    data: [{ name: 'Groceries', value: 1234.5 }, { name: 'Bills', value: 200 }],
    previous: { Groceries: 900 },
  });
  assert.match(chartHtml, /Groceries[\s\S]*?1,234\.50[\s\S]*?86%/, 'every bar carries its own amount and share');
  assert.match(chartHtml, /900\.00 at this point last month/, 'last month\'s mark is readable without seeing it');

  const dailyTrendSrc = read('src/components/breakdown/DailyTrendChart.jsx');
  assert.doesNotMatch(
    dailyTrendSrc,
    /if \(showProjection && projectedTrend && projectedTrend\.length > 0\)/,
    'DailyTrendChart decouples future Ideal Budget & Prev Month dates from showProjection',
  );
  console.log('✓ MonthlySpendingChart labels every bar; DailyTrendChart decouples runway from Forecast');
}

{
  const notFoundSrc = read('src/pages/NotFoundPage.jsx');
  assert.match(notFoundSrc, /100dvh/, 'NotFoundPage uses dynamic viewport height (dvh)');
  assert.doesNotMatch(
    notFoundSrc,
    /<div\s+ref=\{wrapRef\}\s+className="[^"]*\bz-10\b/,
    'NotFoundPage wrapper must not trap warp flash in a z-10 stacking context',
  );
  assert.match(notFoundSrc, /fixed inset-0 z-\[200\]/, 'NotFoundPage warp flash sits above Topbar and MobileBottomNav');

  const navHtml = await renderPage('components/shell/MobileBottomNav.jsx', {});
  const tabMatches = [...navHtml.matchAll(/<(?:a|button)[^>]*class="([^"]*flex flex-col items-center justify-center[^"]*)"/g)];
  assert.equal(tabMatches.length, 4, 'MobileBottomNav renders 4 tab links/buttons');
  for (const [, cls] of tabMatches) {
    assert.ok(cls.split(/\s+/).includes('min-h-[44px]'), 'each MobileBottomNav tab has min-h-[44px]');
  }

  const indexCss = read('src/index.css');
  assert.match(
    indexCss,
    /@media \(max-width:\s*639px\)\s*\{\s*@supports \(-webkit-touch-callout:\s*none\)/,
    'index.css scopes 16px iOS input font-size rule to < 640px mobile viewports',
  );
  console.log('✓ NotFoundPage stacking/dvh, MobileBottomNav 44px targets, and index.css media scoping verified');
}

console.log('All mobile polish & chart tests passed!');
process.exit(0);
