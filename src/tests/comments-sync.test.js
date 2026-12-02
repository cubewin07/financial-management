// Comments loading must scale past 1000 expenses, survive concurrent reloads, and sync on resume.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  loadHook, mountHook, createSupabase, deferred, settle, stubBrowser,
} from './helpers/harness.js';

stubBrowser();
console.log('--- Running comments & reviewer sync tests ---');

function createEventTargetBrowser() {
  const docListeners = new Map();
  const winListeners = new Map();
  const makeTarget = (map) => ({
    addEventListener(type, fn) {
      const set = map.get(type) || new Set();
      set.add(fn);
      map.set(type, set);
    },
    removeEventListener(type, fn) {
      map.get(type)?.delete(fn);
    },
    dispatch(type) {
      for (const fn of map.get(type) || []) fn();
    },
  });
  const doc = { ...makeTarget(docListeners), visibilityState: 'visible' };
  const win = makeTarget(winListeners);
  globalThis.document = doc;
  globalThis.window = win;
  return { doc, win };
}

// 1. Inner-join query (no separate expenses fetch or .in() list) + strips joined expenses field
{
  const useComments = await loadHook('hooks/useComments.js');
  const sb = createSupabase((q) => {
    if (q.table === 'expense_comments' && q.action === 'select') {
      return {
        data: [
          {
            id: 10,
            expense_id: 501,
            author_role: 'reviewer',
            body: 'Check this',
            created_at: '2026-10-01T10:00:00Z',
            expenses: { user_id: 'owner-1' },
          },
        ],
        error: null,
      };
    }
    if (q.table === 'month_comments' && q.action === 'select') {
      return { data: [], error: null };
    }
    return { data: [], error: null };
  });
  globalThis.__SUPABASE__ = sb;

  const hook = mountHook(useComments, { userId: 'owner-1' });
  await settle();

  assert.equal(sb.log.some((q) => q.table === 'expenses'), false, 'must not query expenses table separately');
  const ecQuery = sb.log.find((q) => q.table === 'expense_comments' && q.action === 'select');
  assert.ok(ecQuery, 'must query expense_comments');
  assert.equal(ecQuery.filters['expenses.user_id'], 'owner-1', 'must filter by joined expenses.user_id');
  assert.equal('expense_id' in ecQuery.filters, false, 'must not pass unbounded .in(expense_id, ...)');

  const comments = hook.result.getExpenseComments(501);
  assert.equal(comments.length, 1);
  assert.equal(comments[0].body, 'Check this');
  assert.equal('expenses' in comments[0], false, 'joined expenses object should be stripped');
  hook.unmount();
  console.log('✓ useComments uses expenses!inner(user_id) join without .in()');
}

// 2. Mutation race guard: in-flight loadComments must not overwrite newly posted comments
{
  const useComments = await loadHook('hooks/useComments.js');
  let expenseLoadDeferred = null;
  let monthLoadDeferred = null;

  globalThis.__SUPABASE__ = createSupabase((q) => {
    if (q.table === 'expense_comments' && q.action === 'select') {
      return expenseLoadDeferred ? expenseLoadDeferred.promise : { data: [], error: null };
    }
    if (q.table === 'month_comments' && q.action === 'select') {
      return monthLoadDeferred ? monthLoadDeferred.promise : { data: [], error: null };
    }
    if (q.table === 'expense_comments' && q.action === 'insert') {
      return {
        data: {
          id: 99,
          expense_id: 77,
          author_role: 'reviewer',
          body: 'New expense note',
          created_at: '2026-10-02T12:00:00Z',
        },
        error: null,
      };
    }
    if (q.table === 'month_comments' && q.action === 'insert') {
      return {
        data: {
          id: 88,
          user_id: 'owner-2',
          month: '2026-10',
          author_role: 'reviewer',
          body: 'New month advice',
          created_at: '2026-10-02T12:00:00Z',
        },
        error: null,
      };
    }
    return { data: [], error: null };
  });

  const hook = mountHook(useComments, { userId: 'owner-2' });
  await settle();

  // Start an in-flight refresh that resolves with stale empty arrays AFTER mutations complete
  expenseLoadDeferred = deferred();
  monthLoadDeferred = deferred();
  const staleRefresh = hook.result.refreshComments();

  await hook.result.addCommentToExpense(77, 'New expense note', 'reviewer');
  await hook.result.saveReviewerMonthComment('2026-10', 'New month advice', 'reviewer');

  assert.equal(hook.result.getExpenseComments(77).length, 1);
  assert.equal(hook.result.getMonthComments('2026-10').length, 1);

  expenseLoadDeferred.resolve({ data: [], error: null });
  monthLoadDeferred.resolve({ data: [], error: null });
  await staleRefresh;
  await settle();

  assert.equal(hook.result.getExpenseComments(77).length, 1, 'stale load must not wipe newly posted expense comment');
  assert.equal(hook.result.getMonthComments('2026-10').length, 1, 'stale load must not wipe newly posted month comment');
  hook.unmount();
  console.log('✓ useComments mutation race guard preserves new comments over stale reloads');
}

// 3. refreshComments reloads after error
{
  const useComments = await loadHook('hooks/useComments.js');
  let failLoad = true;
  globalThis.__SUPABASE__ = createSupabase((q) => {
    if (q.table === 'expense_comments' && q.action === 'select') {
      return failLoad
        ? { data: null, error: { message: 'temporary outage' } }
        : { data: [{ id: 1, expense_id: 10, author_role: 'owner', body: 'Recovered', created_at: '2026-10-01T00:00:00Z' }], error: null };
    }
    return { data: [], error: null };
  });

  const hook = mountHook(useComments, { userId: 'owner-3' });
  await settle();
  assert.equal(hook.result.error, 'temporary outage');
  assert.equal(typeof hook.result.refreshComments, 'function');

  failLoad = false;
  await hook.result.refreshComments();
  await settle();
  assert.equal(hook.result.error, '');
  assert.equal(hook.result.getExpenseComments(10).length, 1);
  hook.unmount();
  console.log('✓ useComments exposes refreshComments to recover from load errors');
}

// 4. CandidateReport retries comments via refreshComments rather than window.location.reload()
{
  const candidateReportSrc = fs.readFileSync(
    fileURLToPath(new URL('../components/reviewer/CandidateReport.jsx', import.meta.url)),
    'utf8',
  );
  assert.doesNotMatch(candidateReportSrc, /window\.location\.reload/, 'CandidateReport must not call window.location.reload');
  assert.match(candidateReportSrc, /refreshComments/, 'CandidateReport must wire refreshComments to ErrorState');
  console.log('✓ CandidateReport retries comments without full page reload');
}

// 5. useCandidateReport and useRevieweeOverviews sync on focus/visibilitychange gated by shouldTriggerVisibilitySync
{
  const { win, doc } = createEventTargetBrowser();

  const useCandidateReport = await loadHook('hooks/useCandidateReport.js');
  let reportQueries = 0;
  globalThis.__SUPABASE__ = {
    ...createSupabase((q) => {
      if (q.table === 'expenses') reportQueries += 1;
      return { data: [], error: null };
    }),
    auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  };

  const reportHook = mountHook(useCandidateReport, { candidateOwnerId: 'cand-1', period: 'current-month' });
  await settle();
  const initialReportQueries = reportQueries;
  assert.ok(initialReportQueries >= 1);

  doc.visibilityState = 'hidden';
  doc.dispatch('visibilitychange');
  await settle();
  assert.equal(reportQueries, initialReportQueries, 'hidden document must not trigger sync');

  doc.visibilityState = 'visible';
  win.dispatch('focus');
  await settle();
  assert.equal(reportQueries, initialReportQueries + 1, 'visible focus must refresh useCandidateReport');

  // Immediate second focus is throttled by shouldTriggerVisibilitySync
  win.dispatch('focus');
  await settle();
  assert.equal(reportQueries, initialReportQueries + 1, 'throttled focus must not re-fetch immediately');
  reportHook.unmount();

  const useRevieweeOverviews = await loadHook('hooks/useRevieweeOverviews.js');
  let overviewQueries = 0;
  globalThis.__SUPABASE__ = {
    ...createSupabase((q) => {
      if (q.table === 'expenses') overviewQueries += 1;
      return { data: [], error: null };
    }),
    auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  };

  const candidates = [{ owner_user_id: 'cand-sync-1' }];
  const overviewHook = mountHook(
    ({ list, opts }) => useRevieweeOverviews(list, opts),
    { list: candidates, opts: { enabled: true, currentUserId: 'rev-1' } },
  );
  await settle();
  const initialOverviewQueries = overviewQueries;
  assert.ok(initialOverviewQueries >= 1);

  win.dispatch('focus');
  await settle();
  assert.equal(overviewQueries, initialOverviewQueries + 1, 'visible focus must refresh useRevieweeOverviews');

  win.dispatch('focus');
  await settle();
  assert.equal(overviewQueries, initialOverviewQueries + 1, 'throttled focus must not re-fetch overviews immediately');
  overviewHook.unmount();
  console.log('✓ useCandidateReport and useRevieweeOverviews sync on focus/visibility via shouldTriggerVisibilitySync');
}

console.log('All comments & reviewer sync tests passed!');
process.exit(0);
