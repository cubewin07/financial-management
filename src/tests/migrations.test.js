// Realtime can only match a filtered DELETE event when the table sends its full old row,
// and Supabase records one migration per numeric version.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.resolve(srcDir, '../supabase/migrations');
const migrations = readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort();

console.log('--- Running migration tests ---');

{
  const versions = migrations.map((file) => file.split('_')[0]);
  const duplicates = versions.filter((version, index) => versions.indexOf(version) !== index);
  assert.deepEqual(duplicates, [], 'every migration needs its own version prefix');
  console.log(`✓ ${migrations.length} migrations have unique versions`);
}

{
  const filteredTables = new Set();
  for (const file of readdirSync(path.join(srcDir, 'hooks'))) {
    const source = readFileSync(path.join(srcDir, 'hooks', file), 'utf8');
    for (const [, table] of source.matchAll(/table:\s*'(\w+)',\s*filter:/g)) filteredTables.add(table);
  }
  assert.ok(filteredTables.size >= 4, 'the scan should find the filtered Realtime channels');

  // The last statement in migration order decides what a fresh database ends up with.
  const identity = {};
  for (const file of migrations) {
    const sql = readFileSync(path.join(migrationsDir, file), 'utf8').replace(/--.*$/gm, '');
    for (const [, table, mode] of sql.matchAll(/alter\s+table\s+(?:public\.)?(\w+)\s+replica\s+identity\s+(\w+)/gi)) {
      identity[table] = mode.toLowerCase();
    }
  }

  for (const table of filteredTables) {
    assert.equal(identity[table], 'full', `${table} is filtered in Realtime, so DELETE events need REPLICA IDENTITY FULL`);
  }
  console.log(`✓ all ${filteredTables.size} filtered Realtime tables end with REPLICA IDENTITY FULL`);
}

console.log('All migration tests passed!');
