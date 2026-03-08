/**
 * Benchmark command - tests API connectivity and response time for all variants
 */

import * as core from '../../core/index.js';
import { benchmarkVariants } from '../../core/benchmark.js';
import type { BenchmarkResult } from '../../core/benchmark.js';
import type { ParsedArgs } from '../args.js';

export interface BenchmarkCommandOptions {
  opts: ParsedArgs;
}

const formatLatency = (ms: number): string => {
  if (ms === 0) return '-';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
};

const printBenchmarkTable = (results: BenchmarkResult[]): void => {
  if (results.length === 0) {
    console.log('No variants found.');
    return;
  }

  const nameWidth = Math.max(7, ...results.map((r) => r.name.length));
  const providerWidth = Math.max(8, ...results.map((r) => r.provider.length));
  const statusWidth = 6;
  const latencyWidth = 9;
  const errorWidth = Math.max(5, ...results.map((r) => (r.error ?? '').length));

  const hasErrors = results.some((r) => r.error);

  const pad = (str: string, width: number) => str.padEnd(width);

  const headerParts = [
    pad('Variant', nameWidth),
    pad('Provider', providerWidth),
    pad('Status', statusWidth),
    pad('Latency', latencyWidth),
  ];
  if (hasErrors) {
    headerParts.push(pad('Error', errorWidth));
  }
  const header = headerParts.join('  ');
  const separator = '-'.repeat(header.length);

  console.log('');
  console.log(header);
  console.log(separator);

  for (const result of results) {
    const statusIcon = result.status === 'ok' ? 'ok' : 'FAIL';
    const rowParts = [
      pad(result.name, nameWidth),
      pad(result.provider, providerWidth),
      pad(statusIcon, statusWidth),
      pad(formatLatency(result.latencyMs), latencyWidth),
    ];
    if (hasErrors) {
      rowParts.push(result.error ?? '');
    }
    console.log(rowParts.join('  '));
  }

  console.log('');

  const okCount = results.filter((r) => r.status === 'ok').length;
  const failCount = results.filter((r) => r.status === 'fail').length;
  console.log(`${okCount} passed, ${failCount} failed, ${results.length} total`);
};

export async function runBenchmarkCommand({ opts }: BenchmarkCommandOptions): Promise<void> {
  const rootDir = (opts.root as string) || core.DEFAULT_ROOT;

  console.log('Benchmarking API connectivity for all variants...');
  console.log('');

  const results = await benchmarkVariants(rootDir);
  printBenchmarkTable(results);
}
