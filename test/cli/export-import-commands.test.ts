/**
 * Tests for export and import CLI commands
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { ParsedArgs } from '../../src/cli/args.js';
import { runExportCommand } from '../../src/cli/commands/exportCmd.js';
import { makeTempDir, cleanup } from '../helpers/index.js';

/**
 * Capture console.log and console.error output
 */
const captureConsole = () => {
  const logs: string[] = [];
  const errors: string[] = [];
  const originalLog = console.log;
  const originalError = console.error;

  console.log = (...args: unknown[]) => {
    logs.push(args.join(' '));
  };
  console.error = (...args: unknown[]) => {
    errors.push(args.join(' '));
  };

  return {
    logs,
    errors,
    restore: () => {
      console.log = originalLog;
      console.error = originalError;
    },
  };
};

/**
 * Create a minimal variant directory structure
 */
const writeVariantWithConfig = (rootDir: string, name: string) => {
  const variantDir = path.join(rootDir, name);
  const configDir = path.join(variantDir, 'config');
  fs.mkdirSync(configDir, { recursive: true });

  const meta = {
    name,
    provider: 'zai',
    createdAt: new Date().toISOString(),
    claudeOrig: '/tmp/claude',
    binaryPath: '/tmp/claude/bin/cli.js',
    configDir,
    tweakDir: path.join(variantDir, 'tweakcc'),
    brand: 'zai',
  };
  fs.writeFileSync(path.join(variantDir, 'variant.json'), JSON.stringify(meta, null, 2));

  const settings = {
    env: {
      ANTHROPIC_API_KEY: 'sk-test-key-abc',
      ANTHROPIC_BASE_URL: 'https://api.z.ai/api/anthropic',
      CC_MIRROR_SPLASH: 1,
    },
  };
  fs.writeFileSync(path.join(configDir, 'settings.json'), JSON.stringify(settings, null, 2));

  fs.writeFileSync(
    path.join(configDir, '.claude.json'),
    JSON.stringify({ theme: 'zai-carbon', hasCompletedOnboarding: true }, null, 2)
  );
};

// ---------------------------------------------------------------------------
// Export command tests
// ---------------------------------------------------------------------------

test('runExportCommand exports variant to JSON file', () => {
  const root = makeTempDir();
  const outDir = makeTempDir();
  const consoleCapture = captureConsole();

  try {
    writeVariantWithConfig(root, 'export-test');
    const outPath = path.join(outDir, 'exported.json');

    const opts: ParsedArgs = { _: ['export-test', outPath], env: [], root };
    runExportCommand({ opts });

    assert.ok(fs.existsSync(outPath));
    const data = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    assert.equal(data.version, 1);
    assert.equal(data.variant.name, 'export-test');
    assert.equal(data.settings.env.ANTHROPIC_API_KEY, '<REDACTED>');
    assert.equal(data.settings.env.CC_MIRROR_SPLASH, 1);

    // Should print success message
    assert.ok(consoleCapture.logs.some((l) => l.includes('Exported export-test')));
    assert.ok(consoleCapture.logs.some((l) => l.includes('redacted')));
  } finally {
    consoleCapture.restore();
    cleanup(root);
    cleanup(outDir);
  }
});

test('runExportCommand uses --output flag for file path', () => {
  const root = makeTempDir();
  const outDir = makeTempDir();
  const consoleCapture = captureConsole();

  try {
    writeVariantWithConfig(root, 'output-flag');
    const outPath = path.join(outDir, 'custom-output.json');

    const opts: ParsedArgs = {
      _: ['output-flag'],
      env: [],
      root,
      output: outPath,
    };
    runExportCommand({ opts });

    assert.ok(fs.existsSync(outPath));
    const data = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    assert.equal(data.variant.name, 'output-flag');
  } finally {
    consoleCapture.restore();
    cleanup(root);
    cleanup(outDir);
  }
});
