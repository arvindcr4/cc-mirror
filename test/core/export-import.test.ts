/**
 * Tests for core export-import module
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  exportVariant,
  exportVariantToFile,
  readExportFile,
  detectRedactedKeys,
  applyApiKeys,
} from '../../src/core/export-import.js';
import type { VariantExport } from '../../src/core/export-import.js';
import { makeTempDir, cleanup } from '../helpers/index.js';

/**
 * Create a minimal variant directory structure for testing
 */
const createTestVariant = (
  rootDir: string,
  name: string,
  opts?: {
    env?: Record<string, string | number>;
    claudeConfig?: Record<string, unknown>;
  }
) => {
  const variantDir = path.join(rootDir, name);
  const configDir = path.join(variantDir, 'config');
  const tweakDir = path.join(variantDir, 'tweakcc');
  fs.mkdirSync(configDir, { recursive: true });
  fs.mkdirSync(tweakDir, { recursive: true });

  const meta = {
    name,
    provider: 'zai',
    baseUrl: 'https://api.z.ai/api/anthropic',
    createdAt: '2025-01-01T00:00:00.000Z',
    claudeOrig: '/tmp/claude',
    binaryPath: '/tmp/claude/bin/cli.js',
    configDir,
    tweakDir,
    brand: 'zai',
    promptPack: true,
    skillInstall: true,
  };
  fs.writeFileSync(path.join(variantDir, 'variant.json'), JSON.stringify(meta, null, 2));

  const settings = {
    env: {
      ANTHROPIC_API_KEY: 'sk-secret-key-12345',
      ANTHROPIC_BASE_URL: 'https://api.z.ai/api/anthropic',
      ANTHROPIC_MODEL: 'glm-4.7',
      Z_AI_API_KEY: 'sk-secret-key-12345',
      CC_MIRROR_SPLASH: 1,
      ...(opts?.env ?? {}),
    },
  };
  fs.writeFileSync(path.join(configDir, 'settings.json'), JSON.stringify(settings, null, 2));

  const claudeConfig = {
    customApiKeyResponses: {
      approved: ['et-key-12345'],
      rejected: [],
    },
    theme: 'zai-carbon',
    hasCompletedOnboarding: true,
    mcpServers: {
      MiniMax: {
        command: 'uvx',
        args: ['minimax-coding-plan-mcp', '-y'],
        env: {
          MINIMAX_API_KEY: 'minimax-secret-key-999',
          MINIMAX_API_HOST: 'https://api.minimax.io',
        },
      },
    },
    ...(opts?.claudeConfig ?? {}),
  };
  fs.writeFileSync(path.join(configDir, '.claude.json'), JSON.stringify(claudeConfig, null, 2));

  return { variantDir, configDir, tweakDir };
};

// ---------------------------------------------------------------------------
// Export tests
// ---------------------------------------------------------------------------

test('exportVariant returns a valid snapshot with redacted API keys', () => {
  const root = makeTempDir();
  try {
    createTestVariant(root, 'test-variant');
    const snapshot = exportVariant(root, 'test-variant');

    assert.equal(snapshot.version, 1);
    assert.ok(snapshot.exportedAt);
    assert.equal(snapshot.variant.name, 'test-variant');
    assert.equal(snapshot.variant.provider, 'zai');

    // API keys should be redacted
    assert.equal(snapshot.settings.env?.ANTHROPIC_API_KEY, '<REDACTED>');
    assert.equal(snapshot.settings.env?.Z_AI_API_KEY, '<REDACTED>');

    // Non-sensitive env should be preserved
    assert.equal(snapshot.settings.env?.ANTHROPIC_MODEL, 'glm-4.7');
    assert.equal(snapshot.settings.env?.ANTHROPIC_BASE_URL, 'https://api.z.ai/api/anthropic');

    // Approved key tokens should be cleared
    assert.deepEqual(snapshot.claudeConfig.customApiKeyResponses?.approved, []);

    // Theme should be preserved
    assert.equal(snapshot.claudeConfig.theme, 'zai-carbon');

    // MCP server API keys should be redacted
    const mcpEnv = (snapshot.claudeConfig.mcpServers?.MiniMax as Record<string, unknown>)?.env as Record<
      string,
      string
    >;
    assert.equal(mcpEnv?.MINIMAX_API_KEY, '<REDACTED>');
    assert.equal(mcpEnv?.MINIMAX_API_HOST, 'https://api.minimax.io');
  } finally {
    cleanup(root);
  }
});

test('exportVariant throws for non-existent variant', () => {
  const root = makeTempDir();
  try {
    assert.throws(() => exportVariant(root, 'does-not-exist'), /Variant not found/);
  } finally {
    cleanup(root);
  }
});

test('exportVariantToFile writes valid JSON to disk', () => {
  const root = makeTempDir();
  const outDir = makeTempDir();
  try {
    createTestVariant(root, 'file-export');
    const outPath = path.join(outDir, 'export.json');
    const resolved = exportVariantToFile(root, 'file-export', outPath);

    assert.ok(fs.existsSync(resolved));
    const data = JSON.parse(fs.readFileSync(resolved, 'utf8')) as VariantExport;
    assert.equal(data.version, 1);
    assert.equal(data.variant.name, 'file-export');
    assert.equal(data.settings.env?.ANTHROPIC_API_KEY, '<REDACTED>');
  } finally {
    cleanup(root);
    cleanup(outDir);
  }
});

// ---------------------------------------------------------------------------
// Import / read tests
// ---------------------------------------------------------------------------

test('readExportFile reads and validates a snapshot', () => {
  const tmpDir = makeTempDir();
  try {
    const snapshot: VariantExport = {
      version: 1,
      exportedAt: new Date().toISOString(),
      variant: {
        name: 'imported',
        provider: 'zai',
        createdAt: '2025-01-01T00:00:00.000Z',
        claudeOrig: '/tmp/claude',
        binaryPath: '/tmp/claude/bin/cli.js',
        configDir: '/tmp/config',
        tweakDir: '/tmp/tweak',
      },
      settings: {
        env: { ANTHROPIC_API_KEY: '<REDACTED>', ANTHROPIC_MODEL: 'glm-4.7' },
      },
      claudeConfig: { theme: 'zai-carbon' },
    };
    const filePath = path.join(tmpDir, 'snapshot.json');
    fs.writeFileSync(filePath, JSON.stringify(snapshot, null, 2));

    const result = readExportFile(filePath);
    assert.equal(result.version, 1);
    assert.equal(result.variant.name, 'imported');
    assert.equal(result.variant.provider, 'zai');
  } finally {
    cleanup(tmpDir);
  }
});

test('readExportFile throws for missing file', () => {
  assert.throws(() => readExportFile('/tmp/nonexistent-file-99999.json'), /File not found/);
});

test('readExportFile throws for unsupported version', () => {
  const tmpDir = makeTempDir();
  try {
    const filePath = path.join(tmpDir, 'bad-version.json');
    fs.writeFileSync(filePath, JSON.stringify({ version: 99 }));
    assert.throws(() => readExportFile(filePath), /Unsupported export version/);
  } finally {
    cleanup(tmpDir);
  }
});

test('readExportFile throws for missing variant metadata', () => {
  const tmpDir = makeTempDir();
  try {
    const filePath = path.join(tmpDir, 'no-meta.json');
    fs.writeFileSync(filePath, JSON.stringify({ version: 1, variant: {} }));
    assert.throws(() => readExportFile(filePath), /missing required variant metadata/);
  } finally {
    cleanup(tmpDir);
  }
});

// ---------------------------------------------------------------------------
// detectRedactedKeys / applyApiKeys tests
// ---------------------------------------------------------------------------

test('detectRedactedKeys identifies redacted keys', () => {
  const snapshot: VariantExport = {
    version: 1,
    exportedAt: '',
    variant: {
      name: 'x',
      provider: 'zai',
      createdAt: '',
      claudeOrig: '',
      binaryPath: '',
      configDir: '',
      tweakDir: '',
    },
    settings: {
      env: {
        ANTHROPIC_API_KEY: '<REDACTED>',
        Z_AI_API_KEY: '<REDACTED>',
        ANTHROPIC_MODEL: 'glm-4.7',
      },
    },
    claudeConfig: {},
  };

  const keys = detectRedactedKeys(snapshot);
  assert.deepEqual(keys.sort(), ['ANTHROPIC_API_KEY', 'Z_AI_API_KEY']);
});

test('detectRedactedKeys returns empty for no redacted values', () => {
  const snapshot: VariantExport = {
    version: 1,
    exportedAt: '',
    variant: {
      name: 'x',
      provider: 'mirror',
      createdAt: '',
      claudeOrig: '',
      binaryPath: '',
      configDir: '',
      tweakDir: '',
    },
    settings: { env: { CC_MIRROR_SPLASH: 1 } },
    claudeConfig: {},
  };

  const keys = detectRedactedKeys(snapshot);
  assert.deepEqual(keys, []);
});

test('applyApiKeys merges keys into settings immutably', () => {
  const snapshot: VariantExport = {
    version: 1,
    exportedAt: '',
    variant: {
      name: 'x',
      provider: 'zai',
      createdAt: '',
      claudeOrig: '',
      binaryPath: '',
      configDir: '',
      tweakDir: '',
    },
    settings: {
      env: {
        ANTHROPIC_API_KEY: '<REDACTED>',
        ANTHROPIC_MODEL: 'glm-4.7',
      },
    },
    claudeConfig: {},
  };

  const result = applyApiKeys(snapshot, {
    ANTHROPIC_API_KEY: 'sk-new-key-123',
  });

  // Original should not be modified
  assert.equal(snapshot.settings.env?.ANTHROPIC_API_KEY, '<REDACTED>');

  // Result should have the new key
  assert.equal(result.env?.ANTHROPIC_API_KEY, 'sk-new-key-123');
  assert.equal(result.env?.ANTHROPIC_MODEL, 'glm-4.7');
});

test('applyApiKeys ignores blank values', () => {
  const snapshot: VariantExport = {
    version: 1,
    exportedAt: '',
    variant: {
      name: 'x',
      provider: 'zai',
      createdAt: '',
      claudeOrig: '',
      binaryPath: '',
      configDir: '',
      tweakDir: '',
    },
    settings: { env: { ANTHROPIC_API_KEY: '<REDACTED>' } },
    claudeConfig: {},
  };

  const result = applyApiKeys(snapshot, { ANTHROPIC_API_KEY: '  ' });
  assert.equal(result.env?.ANTHROPIC_API_KEY, '<REDACTED>');
});

// ---------------------------------------------------------------------------
// Round-trip: export -> read -> apply keys
// ---------------------------------------------------------------------------

test('round-trip export and import produces valid settings', () => {
  const root = makeTempDir();
  const outDir = makeTempDir();
  try {
    createTestVariant(root, 'roundtrip');
    const outPath = path.join(outDir, 'roundtrip.json');
    exportVariantToFile(root, 'roundtrip', outPath);

    const snapshot = readExportFile(outPath);
    const redacted = detectRedactedKeys(snapshot);
    assert.ok(redacted.includes('ANTHROPIC_API_KEY'));
    assert.ok(redacted.includes('Z_AI_API_KEY'));

    const settings = applyApiKeys(snapshot, {
      ANTHROPIC_API_KEY: 'sk-restored-key',
      Z_AI_API_KEY: 'sk-restored-key',
    });
    assert.equal(settings.env?.ANTHROPIC_API_KEY, 'sk-restored-key');
    assert.equal(settings.env?.Z_AI_API_KEY, 'sk-restored-key');
    assert.equal(settings.env?.ANTHROPIC_MODEL, 'glm-4.7');
  } finally {
    cleanup(root);
    cleanup(outDir);
  }
});
