// Reviewer Hub UX: FilterBar active search, filterByCategory reset, AdviceComposer month,
// CommentDrawer alignment & submitting locks, .btn-primary:disabled, and ReviewerManager hygiene.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPage } from './helpers/harness.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

console.log('--- Running Reviewer Hub UX tests ---');

{
  const html = await renderPage('components/reviewer/FilterBar.jsx', {
    state: { filterType: 'all', categoryFilter: 'all', searchQuery: 'coffee' },
    onChange() {},
  });
  assert.match(html, /Open search \(active:/, 'collapsed search toggle announces active search query');
  const filterBarSrc = read('src/components/reviewer/FilterBar.jsx');
  assert.match(filterBarSrc, /e\.key === 'Escape'[\s\S]*clearSearch\(\)/, 'Escape clears and closes mobile search');
  console.log('✓ FilterBar clears mobile search on Escape and badges active search');
}

{
  const reportSrc = read('src/components/reviewer/CandidateReport.jsx');
  assert.match(reportSrc, /isValidMonthKey/, 'CandidateReport validates month keys for adviceBounds');
  assert.match(
    reportSrc,
    /const filterByCategory = \(cat\) => \{[\s\S]*filterType:\s*'all'[\s\S]*categoryFilter:\s*cat[\s\S]*searchQuery:\s*''/,
    'filterByCategory resets stale filterType and searchQuery',
  );
  const composerHtml = await renderPage('components/reviewer/AdviceComposer.jsx', {
    monthKey: '2026-10',
    name: 'Alex',
  });
  assert.match(composerHtml, /October 2026/, 'AdviceComposer displays the target month');
  console.log('✓ CandidateReport validates adviceBounds, resets stale filters, and shows target month in AdviceComposer');
}

{
  const tokensCss = read('src/styles/design-tokens.css');
  assert.match(tokensCss, /\.btn-primary:disabled\s*\{/, 'design-tokens.css styles disabled .btn-primary buttons');

  const comments = [
    { id: 1, author_role: 'reviewer', author_email: 'rev@example.com', body: 'Reviewer note', created_at: '2026-10-01T10:00:00Z' },
    { id: 2, author_role: 'owner', body: 'Owner reply', created_at: '2026-10-01T11:00:00Z' },
  ];

  const getBubbleClass = (html, text) => {
    const matches = [...html.matchAll(/<div class="([^"]*max-w-\[88%\][^"]*)">([\s\S]*?)<\/p><\/div>/g)];
    const hit = matches.find((m) => m[2].includes(text));
    assert.ok(hit, `bubble for "${text}" should exist`);
    return hit[1];
  };

  const ownerView = await renderPage('components/comments/CommentDrawer.jsx', {
    open: true,
    onClose() {},
    expense: { id: 10, category: 'Food', date: '2026-10-01', note: 'Lunch' },
    comments,
    role: 'owner',
    onSubmitComment() {},
  });
  assert.ok(getBubbleClass(ownerView, 'Owner reply').includes('ml-auto'), 'owner own bubble is right-aligned in owner view');
  assert.ok(!getBubbleClass(ownerView, 'Reviewer note').includes('ml-auto'), 'reviewer bubble is left-aligned in owner view');

  const reviewerView = await renderPage('components/comments/CommentDrawer.jsx', {
    open: true,
    onClose() {},
    expense: { id: 10, category: 'Food', date: '2026-10-01', note: 'Lunch' },
    comments,
    role: 'reviewer',
    onSubmitComment() {},
  });
  assert.ok(getBubbleClass(reviewerView, 'Reviewer note').includes('ml-auto'), 'reviewer own bubble is right-aligned in reviewer view');
  assert.ok(!getBubbleClass(reviewerView, 'Owner reply').includes('ml-auto'), 'owner bubble is left-aligned in reviewer view');

  const drawerSrc = read('src/components/comments/CommentDrawer.jsx');
  assert.equal(
    (drawerSrc.match(/disabled=\{hasDraft \|\| isSubmitting\}/g) || []).length,
    2,
    'both Next and Skip buttons disable while isSubmitting',
  );
  console.log('✓ CommentDrawer aligns bubbles by self/other and locks navigation while submitting');
}

{
  const managerWithList = await renderPage('components/reviewer/ReviewerManager.jsx', {
    myReviewers: [{ id: 1, member_user_id: 'rev-1', member_email: 'dad@example.com' }],
    onAddReviewer() {},
    onRemoveReviewer() {},
  });
  assert.match(managerWithList, /<summary[^>]*min-h-\[44px\]/, 'ReviewerManager summary meets 44px touch target');

  const managerWithForm = await renderPage('components/reviewer/ReviewerManager.jsx', {
    myReviewers: [],
    onAddReviewer() {},
    onRemoveReviewer() {},
  });
  assert.match(managerWithForm, /<form[^>]*novalidate=""/i, 'ReviewerManager invite form uses noValidate');

  const managerSrc = read('src/components/reviewer/ReviewerManager.jsx');
  assert.match(managerSrc, /removingId/, 'ReviewerManager tracks removingId to prevent concurrent revoke clicks');
  assert.match(managerSrc, /role="alert"/, 'ReviewerManager error banner announces role="alert"');
  assert.match(managerSrc, /role="status"/, 'ReviewerManager success banner announces role="status"');
  console.log('✓ ReviewerManager has noValidate, 44px summary, removingId lock, and alert/status roles');
}

console.log('All Reviewer Hub UX tests passed!');
process.exit(0);
