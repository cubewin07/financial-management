// A receipt photo is purged only after its data is safely stored, one worker or tap handles each
// receipt, and a failed step is always reported.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createSupabase, deferred, loadHook, mountHook, settle, stubBrowser } from './helpers/harness.js';

console.log('--- Running receipt integrity tests ---');
console.error = () => {};
console.warn = () => {};

// --- Command-line scripts, run against a stand-in Supabase server ---

const root = fileURLToPath(new URL('../../', import.meta.url));

async function runScript(script, args, respond) {
  const requests = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const url = new URL(req.url, 'http://localhost');
      const request = {
        method: req.method,
        area: url.pathname.startsWith('/storage') ? 'storage' : 'db',
        query: Object.fromEntries(url.searchParams),
        body: raw ? JSON.parse(raw) : undefined,
      };
      requests.push(request);
      const { status = 200, rows = [], error } = respond(request) || {};
      const single = (req.headers.accept || '').includes('pgrst.object');
      let code = status;
      let body = error ? { message: error } : rows;
      if (!error && single) {
        if (rows.length === 1) body = rows[0];
        else {
          code = 406;
          body = { code: 'PGRST116', details: 'Results contain 0 rows', message: 'no rows' };
        }
      }
      res.writeHead(error && status === 200 ? 400 : code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const env = {
    ...process.env,
    SUPABASE_URL: `http://127.0.0.1:${server.address().port}`,
    SUPABASE_SERVICE_ROLE_KEY: 'test-key',
  };
  const outcome = await new Promise((done) => {
    execFile(process.execPath, [`tooling/scripts/${script}`, ...args], { cwd: root, env, timeout: 20000 },
      (error, stdout, stderr) => done({ code: error ? error.code ?? 1 : 0, stdout, stderr }));
  });
  server.close();
  return { ...outcome, requests };
}

const docket = (vendor, extra = {}) => ({ vendor, date: '2026-09-16', items: [{ item: 'Milk', amount: 4 }], ...extra });
const record = { id: 'test-fixture', user_id: 'u1', file_path: 'u1/a.webp', status: 'processing' };
const purged = (requests) => requests.some((r) => r.area === 'storage' && r.method === 'DELETE');
const commit = (args, overrides = {}) => runScript('commit-receipt.js', ['--id=test-fixture', ...args], (r) => {
  if (r.area === 'storage') return { rows: [] };
  if (overrides[r.method]) return overrides[r.method];
  if (r.method === 'GET') return { rows: [record] };
  if (r.method === 'POST') return { rows: [{ id: 'sibling-1' }] };
  return { rows: [{ id: record.id }] };
});
const data = (value) => `--data=${typeof value === 'string' ? value : JSON.stringify(value)}`;
const twoDockets = data([docket('A'), docket('B')]);

{
  const ok = await commit([twoDockets]);
  assert.equal(ok.code, 0, ok.stderr);
  assert.ok(purged(ok.requests));
  assert.deepEqual(JSON.parse(ok.stdout).siblingIds, ['sibling-1']);

  const noSibling = await commit([twoDockets], { POST: { error: 'insert refused' } });
  assert.notEqual(noSibling.code, 0, 'a lost sibling docket must fail the command');
  assert.equal(purged(noSibling.requests), false, 'the photo is kept for a retry');
  assert.equal(noSibling.requests.some((r) => r.method === 'PATCH'), false, 'nothing half-committed');

  const noPrimary = await commit([twoDockets], { PATCH: { rows: [] } });
  assert.notEqual(noPrimary.code, 0, 'an update that touches no row is a failure');
  assert.equal(purged(noPrimary.requests), false);
  assert.ok(noPrimary.requests.some((r) => r.method === 'DELETE' && r.area === 'db'), 'siblings rolled back');
  console.log('✓ the photo is purged only once every docket is stored');
}

{
  for (const PATCH of [{ error: 'update refused' }, { rows: [] }]) {
    const failed = await commit(['--error=Blurry'], { PATCH });
    assert.notEqual(failed.code, 0);
    assert.equal(purged(failed.requests), false);
  }
  const flagged = await commit(['--error=Blurry']);
  assert.equal(flagged.code, 0, flagged.stderr);
  assert.ok(purged(flagged.requests));
  console.log('✓ flagging a receipt as failed verifies the write before purging');
}

{
  const badDate = await commit([data(docket('A', { date: '2026-02-31' }))]);
  assert.notEqual(badDate.code, 0, '31 February is not a date');
  assert.equal(badDate.requests.some((r) => r.method !== 'GET'), false);

  const badAmount = await commit([data('{"vendor":"A","date":"2026-09-16","items":[{"item":"x","amount":1e999}]}')]);
  assert.notEqual(badAmount.code, 0, 'an infinite amount is rejected');

  const badTotal = await commit([data('{"vendor":"A","date":"2026-09-16","total":1e999,"items":[{"item":"x","amount":4,"date":"2026-13-01"}]}')]);
  assert.equal(badTotal.code, 0, badTotal.stderr);
  const stored = badTotal.requests.find((r) => r.method === 'PATCH').body.extracted_data;
  assert.equal(stored.total, 4, 'an infinite total falls back to the item sum');
  assert.equal(stored.items[0].date, '2026-09-16', 'an impossible item date falls back to the docket date');
  console.log('✓ impossible dates and infinite amounts never reach the database');
}

{
  const scratch = new URL('../../scratch/receipts/test-fixture.webp', import.meta.url);
  const row = { ...record, status: 'pending' };
  const fetchRun = (claim, download = {}) => runScript('fetch-receipts.js', [], (r) => {
    if (r.area === 'storage') return { rows: [], ...download };
    if (r.method === 'GET') return { rows: [row] };
    return claim;
  });

  const lost = await fetchRun({ rows: [] });
  const claim = lost.requests.find((r) => r.method === 'PATCH');
  assert.equal(claim.query.status, 'eq.pending', 'only a pending receipt can be claimed');
  assert.deepEqual(JSON.parse(lost.stdout).receipts, [], 'a receipt claimed elsewhere is skipped');
  assert.equal(lost.requests.some((r) => r.area === 'storage'), false);

  const refused = await fetchRun({ error: 'update refused' });
  assert.deepEqual(JSON.parse(refused.stdout).receipts, []);
  assert.match(refused.stderr, /update refused/);

  const noFile = await fetchRun({ rows: [{ id: record.id }] }, { status: 404, error: 'missing' });
  const patches = noFile.requests.filter((r) => r.method === 'PATCH');
  assert.deepEqual(patches.map((r) => r.body.status), ['processing', 'pending'], 'a failed download is released');

  try {
    const won = await fetchRun({ rows: [{ id: record.id }] });
    assert.equal(JSON.parse(won.stdout).receipts.length, 1);
    assert.ok(existsSync(scratch));
  } finally {
    rmSync(scratch, { force: true });
  }
  console.log('✓ each receipt is claimed by one fetch before it is processed');
}

// --- Upload ---

{
  const useReceiptUploader = await loadHook('hooks/useReceiptUploader.js');
  const supabase = createSupabase((q) => (q.action === 'insert' ? { data: { id: 'r1' }, error: null } : null));
  globalThis.__SUPABASE__ = supabase;
  const uploader = mountHook(() => useReceiptUploader(), {});
  const file = new File(['jpeg-bytes'], 'IMG_1.JPEG', { type: '' });
  await uploader.result.uploadReceipts([file], 'u1');
  const upload = supabase.log.find((q) => q.action === 'storage.upload').payload;
  assert.match(upload.path, /\.jpg$/);
  assert.equal(upload.options.contentType, 'image/jpeg');
  assert.equal(upload.body.type, 'image/jpeg', 'storage reads the type from the body itself');
  console.log('✓ a JPEG without a MIME type is uploaded as a JPEG');
}

// --- Review queue ---

stubBrowser();
const useReceiptQueue = await loadHook('hooks/useReceiptQueue.js');
const ready = (id, items = [{ item: 'Milk', amount: 4 }], extra = {}) => ({
  id, status: 'ready_for_review', file_path: `u1/${id}.webp`, created_at: new Date().toISOString(),
  extracted_data: { vendor: `Shop ${id}`, date: '2026-09-16', total: 4, items }, ...extra,
});
const queue = async (rows, respond = () => null, onExpensesAdded = async () => {}) => {
  const supabase = createSupabase((q) => {
    if (q.action === 'select') return { data: rows, error: null };
    const custom = respond(q);
    if (custom) return custom;
    const ids = [].concat(q.filters.id ?? []);
    return { data: ids.map((id) => ({ id, file_path: `u1/${id}.webp` })), error: null };
  });
  globalThis.__SUPABASE__ = supabase;
  const handle = mountHook(useReceiptQueue, { userId: 'u1', onExpensesAdded });
  await settle();
  return { handle, supabase };
};

{
  const gates = { a: deferred(), b: deferred() };
  const { handle } = await queue([ready('a'), ready('b')], (q) => (q.action === 'update' ? gates[q.filters.id]?.promise : null));
  const first = handle.result.approveReceipt('a');
  const second = handle.result.approveReceipt('b');
  gates.a.resolve({ data: [{ id: 'a' }], error: null });
  await first;
  assert.equal(handle.result.isApproving, true, 'another approval is still running');
  assert.equal(await handle.result.approveAll(), false);
  assert.equal(await handle.result.dismissReceipt('b'), false, 'cannot discard a receipt being saved');
  gates.b.resolve({ data: [{ id: 'b' }], error: null });
  await second;
  assert.equal(handle.result.isApproving, false);
  console.log('✓ approvals stay locked until all of them finish');
}

{
  const gate = deferred();
  const { handle, supabase } = await queue([ready('a')], (q) => (q.action === 'delete' ? gate.promise : null));
  const dismissal = handle.result.dismissReceipt('a');
  assert.equal(await handle.result.dismissReceipt('a'), false, 'a second tap is ignored');
  assert.equal(await handle.result.approveReceipt('a'), false);
  gate.resolve({ data: null, error: { message: 'offline' } });
  await assert.rejects(dismissal);
  assert.equal(handle.result.error, 'offline');
  assert.equal(supabase.log.filter((q) => q.action === 'delete').length, 1);
  console.log('✓ a dismissal in progress locks its receipt');
}

{
  let fail = true;
  const { handle } = await queue([ready('a')], (q) =>
    (q.action === 'delete' && fail ? { data: null, error: { message: 'offline' } } : null));
  await assert.rejects(handle.result.dismissReceipt('a'));
  fail = false;
  assert.equal(await handle.result.dismissReceipt('a'), true);
  assert.equal(handle.result.error, null, 'a successful retry clears the old error');
  console.log('✓ a successful dismissal clears the previous error');
}

for (const action of ['approveReceipt', 'dismissReceipt', 'approveAll']) {
  const gate = deferred();
  const { handle } = await queue([ready('a')], (q) => (q.action !== 'select' ? gate.promise : null));
  const running = handle.result[action]('a').catch(() => {});
  globalThis.__SUPABASE__ = createSupabase(() => ({ data: [], error: null }));
  handle.rerender({ userId: 'u2', onExpensesAdded: async () => {} });
  assert.equal(handle.result.isApproving, false);
  gate.resolve({ data: null, error: { message: 'old account failure' } });
  await running;
  await settle();
  assert.equal(handle.result.error, null, `${action} must not report into the next account`);
  assert.equal(handle.result.isApproving, false);
}
console.log('✓ work started by one account never updates another');

{
  const saved = [];
  const rows = [ready('a'), ready('empty', [])];
  const { handle } = await queue(rows, () => null, async (items) => { saved.push(...items); });
  assert.equal(await handle.result.approveAll(), true);
  assert.equal(saved.length, 1);
  assert.match(handle.result.error, /Shop empty/, 'the skipped receipt is named');
  await handle.result.refreshQueue();
  assert.match(handle.result.error, /Shop empty/, 'a background refresh keeps the notice');
  handle.result.clearError();
  assert.equal(handle.result.error, null);
  console.log('✓ Approve All says which receipts still need review');
}

{
  const old = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const rows = [
    { id: 'stuck', status: 'uploading', file_path: 'u1/stuck.webp', created_at: old, extracted_data: {} },
    { id: 'now', status: 'uploading', file_path: 'u1/now.webp', created_at: new Date().toISOString(), extracted_data: {} },
  ];
  const { handle, supabase } = await queue(rows);
  assert.equal(handle.result.pendingCount, 1);
  assert.deepEqual(handle.result.failedReceipts.map((r) => r.id), ['stuck']);
  const release = supabase.log.find((q) => q.action === 'update');
  assert.equal(release.payload.status, 'failed');
  assert.equal(release.filters.status, 'uploading', 'never overrides an upload that has since finished');
  assert.equal(supabase.log.some((q) => q.action === 'storage.remove'), false, 'no file is deleted unasked');
  console.log('✓ an abandoned upload stops counting as pending');
}

console.log('All receipt integrity tests passed!');
