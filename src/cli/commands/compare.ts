/**
 * Compare command - shows a side-by-side comparison table of all variants
 */

import * as core from '../../core/index.js';
import { buildCompareRows, printCompare } from '../compare.js';
import type { ParsedArgs } from '../args.js';

export interface CompareCommandOptions {
  opts: ParsedArgs;
}

/**
 * Execute the compare command
 */
export function runCompareCommand({ opts }: CompareCommandOptions): void {
  const rootDir = (opts.root as string) || core.DEFAULT_ROOT;
  const binDir = (opts['bin-dir'] as string) || core.DEFAULT_BIN_DIR;
  const variants = core.listVariants(rootDir);
  const rows = buildCompareRows(variants, binDir);
  printCompare(rows);
}
