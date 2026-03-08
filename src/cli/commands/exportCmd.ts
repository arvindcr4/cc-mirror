/**
 * Export command - exports a variant configuration to a JSON file
 */

import { exportVariantToFile } from '../../core/export-import.js';
import { DEFAULT_ROOT } from '../../core/constants.js';
import type { ParsedArgs } from '../args.js';

export interface ExportCommandOptions {
  opts: ParsedArgs;
}

/**
 * Execute the export command
 */
export function runExportCommand({ opts }: ExportCommandOptions): void {
  const target = opts._ && opts._[0];
  if (!target) {
    console.error('export requires a variant name');
    process.exit(1);
  }
  const rootDir = (opts.root as string) || DEFAULT_ROOT;
  const outputPath = (opts.output as string) || (opts._ && opts._[1]) || `${target}.json`;

  const resolvedPath = exportVariantToFile(rootDir, target, outputPath);
  console.log(`Exported ${target} to ${resolvedPath}`);
  console.log('API keys have been redacted. You will be prompted for them during import.');
}
