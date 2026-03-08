/**
 * CLI Compare Output Tests
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { printCompare, formatCompareTable, buildCompareRows } from '../../src/cli/compare.js';
import type { CompareRow } from '../../src/cli/compare.js';
import type { VariantEntry } from '../../src/core/types.js';

// Capture console.log output
function captureOutput(fn: () => void): string[] {
  const logs: string[] = [];
  const originalLog = console.log;
  console.log = (...args: unknown[]) => logs.push(args.join(' '));
  try {
    fn();
  } finally {
    console.log = originalLog;
  }
  return logs;
}

test('printCompare prints empty message for no rows', () => {
  const output = captureOutput(() => printCompare([]));
  assert.deepEqual(output, ['No variants found.']);
});

test('printCompare prints a formatted table with header and separator', () => {
  const rows: CompareRow[] = [
    {
      name: 'alpha',
      provider: 'zai',
      model: 'glm-4.7',
      baseUrl: 'https://api.z.ai/api/anthropic',
      status: 'ok',
    },
  ];

  const output = captureOutput(() => printCompare(rows));

  assert.equal(output.length, 3); // header + separator + 1 row
  assert.ok(output[0].includes('NAME'));
  assert.ok(output[0].includes('PROVIDER'));
  assert.ok(output[0].includes('MODEL'));
  assert.ok(output[0].includes('BASE URL'));
  assert.ok(output[0].includes('STATUS'));
  assert.ok(output[1].includes('---'));
  assert.ok(output[2].includes('alpha'));
  assert.ok(output[2].includes('zai'));
  assert.ok(output[2].includes('glm-4.7'));
  assert.ok(output[2].includes('ok'));
});

test('formatCompareTable aligns columns correctly', () => {
  const rows: CompareRow[] = [
    { name: 'a', provider: 'zai', model: 'glm-4.7', baseUrl: 'https://api.z.ai', status: 'ok' },
    {
      name: 'long-name',
      provider: 'openrouter',
      model: 'gpt-4o',
      baseUrl: 'https://openrouter.ai/api',
      status: 'wrapper missing',
    },
  ];

  const lines = formatCompareTable(rows);

  assert.equal(lines.length, 4); // header + separator + 2 rows

  // All lines should have aligned columns
  // The second column starts at the same position in all lines
  const row1ProviderIdx = lines[2].indexOf('zai');
  const row2ProviderIdx = lines[3].indexOf('openrouter');
  assert.equal(row1ProviderIdx, row2ProviderIdx);
});

test('printCompare handles multiple rows', () => {
  const rows: CompareRow[] = [
    { name: 'alpha', provider: 'zai', model: 'glm-4.7', baseUrl: 'https://api.z.ai', status: 'ok' },
    {
      name: 'beta',
      provider: 'minimax',
      model: 'MiniMax-M2.1',
      baseUrl: 'https://api.minimax.io',
      status: 'ok',
    },
    {
      name: 'gamma',
      provider: 'mirror',
      model: '-',
      baseUrl: '(default)',
      status: 'binary missing',
    },
  ];

  const output = captureOutput(() => printCompare(rows));

  assert.equal(output.length, 5); // header + separator + 3 rows
  assert.ok(output[2].includes('alpha'));
  assert.ok(output[3].includes('beta'));
  assert.ok(output[4].includes('gamma'));
  assert.ok(output[4].includes('binary missing'));
});

test('buildCompareRows returns empty array for no variants', () => {
  const rows = buildCompareRows([], '/tmp/bin');
  assert.deepEqual(rows, []);
});

test('buildCompareRows handles variant with null meta', () => {
  const variants: VariantEntry[] = [{ name: 'broken', meta: null }];
  const rows = buildCompareRows(variants, '/tmp/bin');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'broken');
  assert.equal(rows[0].provider, '-');
  assert.equal(rows[0].model, '-');
  assert.equal(rows[0].baseUrl, '-');
  assert.equal(rows[0].status, 'missing meta');
});
