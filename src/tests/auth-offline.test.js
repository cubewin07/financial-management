// A signal drop must not wipe a mounted app, and a cached session is trusted only when
// the server cannot be reached.
import assert from 'node:assert/strict';
import { analyzeSupabaseError } from '../lib/connectionHealth.js';
import { resolveAuthGuardState, resolveSessionCheck } from '../lib/authSession.js';

console.log('--- Running offline auth tests ---');

const session = { user: { id: 'u1' } };

{
  const base = { isClientOffline: true, isPaused: false, session, authView: 'app' };
  assert.equal(resolveAuthGuardState({ ...base, isAppMounted: true }), 'app');
  assert.equal(resolveAuthGuardState({ ...base, isAppMounted: true, isPaused: true }), 'app');
  console.log('✓ going offline keeps a mounted app on screen');

  assert.equal(resolveAuthGuardState({ ...base, isAppMounted: false }), 'offline', 'offline cold start stays blocked');
  assert.equal(resolveAuthGuardState({ ...base, isAppMounted: true, authView: 'login', session: null }), 'offline');
  assert.equal(resolveAuthGuardState({ ...base, isAppMounted: true, authView: 'checking' }), 'offline');
  assert.equal(resolveAuthGuardState({ isClientOffline: false, isPaused: false, session, authView: 'login' }), 'login');
  console.log('✓ offline still blocks anyone who is not already inside the app');
}

const check = (error, { session: live = null, stored = session } = {}) =>
  resolveSessionCheck({ session: live, error, analysis: analyzeSupabaseError(error), storedSession: stored });

{
  assert.deepEqual(check(null), { view: 'login', session: null });
  for (const error of [
    { status: 400, message: 'Invalid Refresh Token: Already Used' },
    { status: 401, message: 'JWT expired' },
  ]) {
    assert.deepEqual(check(error), { view: 'login', session: null }, error.message);
  }
  console.log('✓ a reachable server with no session sends the user to login');
}

{
  for (const error of [
    { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' },
    { name: 'AuthRetryableFetchError', status: 0, message: 'Load failed' },
    { name: 'AuthRetryableFetchError', status: 500, message: 'Internal error' },
    { message: 'Supabase request timed out after 8000ms' },
    { status: 502, message: 'Bad Gateway' },
  ]) {
    assert.deepEqual(check(error), { view: 'app', session }, error.message);
  }
  console.log('✓ network failures and timeouts may use the cached session');

  assert.deepEqual(check({ message: 'Failed to fetch' }, { stored: null }), { view: 'paused', session: null });
  assert.deepEqual(check({ status: 503, message: 'Service Unavailable' }), { view: 'paused', session: null });
  // supabase-js also reports 503 as a retryable fetch error; paused still wins over the cache.
  assert.deepEqual(
    check({ name: 'AuthRetryableFetchError', status: 503, message: 'Service Unavailable' }),
    { view: 'paused', session: null }
  );
  console.log('✓ a paused project, or no cache during an outage, shows the paused screen');
}

{
  const live = { user: { id: 'u2' } };
  assert.deepEqual(check(null, { session: live }), { view: 'app', session: live });
  console.log('✓ a live session always wins');
}

console.log('All offline auth tests passed!');
