/**
 * Import command - restores a variant configuration from a JSON file
 */

import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_ROOT } from '../../core/constants.js';
import { readExportFile, detectRedactedKeys, applyApiKeys } from '../../core/export-import.js';
import { writeJson, ensureDir } from '../../core/fs.js';
import { expandTilde } from '../../core/paths.js';
import type { ParsedArgs } from '../args.js';
import { prompt } from '../prompt.js';

export interface ImportCommandOptions {
  opts: ParsedArgs;
}

/**
 * Execute the import command
 */
export async function runImportCommand({ opts }: ImportCommandOptions): Promise<void> {
  const filePath = opts._ && opts._[0];
  if (!filePath) {
    console.error('import requires a path to a JSON export file');
    process.exit(1);
  }

  const snapshot = readExportFile(filePath);
  const rootDir = (opts.root as string) || DEFAULT_ROOT;
  const resolvedRoot = expandTilde(rootDir) ?? rootDir;
  const variantName = (opts.name as string) || snapshot.variant.name;
  const variantDir = path.join(resolvedRoot, variantName);

  if (fs.existsSync(variantDir) && !opts.yes) {
    const answer = await prompt(`Variant '${variantName}' already exists. Overwrite? (yes/no)`, 'no');
    if (!answer.trim().toLowerCase().startsWith('y')) {
      console.log('Import cancelled.');
      return;
    }
  }

  // Prompt for redacted API keys unless --yes is set
  const redactedKeys = detectRedactedKeys(snapshot);
  const apiKeys: Record<string, string> = {};

  if (redactedKeys.length > 0 && !opts.yes) {
    console.log('');
    console.log('The following API keys were redacted during export.');
    console.log('Please provide values (press Enter to skip):');
    console.log('');
    for (const key of redactedKeys) {
      const value = await prompt(`  ${key}`, '');
      if (value.trim()) {
        apiKeys[key] = value.trim();
      }
    }
  }

  // Merge API keys into settings
  const settings = applyApiKeys(snapshot, apiKeys);

  // Recreate variant directory structure
  const configDir = path.join(variantDir, 'config');
  ensureDir(configDir);

  // Write settings.json
  writeJson(path.join(configDir, 'settings.json'), settings);

  // Write .claude.json
  if (snapshot.claudeConfig) {
    writeJson(path.join(configDir, '.claude.json'), snapshot.claudeConfig);
  }

  // Write variant.json with updated paths
  const meta = {
    ...snapshot.variant,
    name: variantName,
    configDir,
    updatedAt: new Date().toISOString(),
  };
  writeJson(path.join(variantDir, 'variant.json'), meta);

  console.log('');
  console.log(`Imported ${variantName} from ${path.resolve(filePath)}`);
  console.log(`  Config: ${configDir}`);
  if (redactedKeys.length > 0) {
    const supplied = Object.keys(apiKeys).length;
    const skipped = redactedKeys.length - supplied;
    if (supplied > 0) {
      console.log(`  API keys restored: ${supplied}`);
    }
    if (skipped > 0) {
      console.log(`  API keys skipped: ${skipped} (edit settings.json to add them later)`);
    }
  }
  console.log('');
  console.log('Note: Run `cc-mirror update ' + variantName + '` to install binaries and apply tweaks.');
  console.log('');
}
