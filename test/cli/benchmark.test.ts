import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  resolveApiConfig,
  buildRequestUrl,
  buildHeaders,
  buildRequestBody,
  readVariantEnv,
  benchmarkVariants,
} from '../../src/core/benchmark.js';
import type { VariantMeta } from '../../src/core/types.js';
import { makeTempDir, cleanup } from '../helpers/fs-helpers.js';

const makeMeta = (overrides: Partial<VariantMeta> = {}): VariantMeta => ({
  name: 'test-variant',
  provider: 'zai',
  createdAt: new Date().toISOString(),
  claudeOrig: '/tmp/claude',
  binaryPath: '/tmp/claude/bin/cli.js',
  configDir: '/tmp/nonexistent-config',
  tweakDir: '/tmp/nonexistent-tweak',
  ...overrides,
});

test('readVariantEnv returns empty record when settings.json is missing', () => {
  const result = readVariantEnv('/tmp/nonexistent-dir');
  assert.deepEqual(result, {});
});

test('readVariantEnv reads env from settings.json', () => {
  const dir = makeTempDir();
  try {
    const settings = { env: { ANTHROPIC_API_KEY: 'sk-test-123', SOME_VAR: 42 } };
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(settings));
    const result = readVariantEnv(dir);
    assert.equal(result.ANTHROPIC_API_KEY, 'sk-test-123');
    assert.equal(result.SOME_VAR, '42');
  } finally {
    cleanup(dir);
  }
});

test('resolveApiConfig uses settings env for API key and base URL', () => {
  const dir = makeTempDir();
  try {
    const settings = {
      env: {
        ANTHROPIC_API_KEY: 'sk-from-settings',
        ANTHROPIC_BASE_URL: 'https://custom.api.com',
        ANTHROPIC_MODEL: 'custom-model',
      },
    };
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(settings));
    const meta = makeMeta({ configDir: dir, baseUrl: 'https://fallback.api.com' });
    const config = resolveApiConfig(meta);
    assert.equal(config.baseUrl, 'https://custom.api.com');
    assert.equal(config.apiKey, 'sk-from-settings');
    assert.equal(config.model, 'custom-model');
  } finally {
    cleanup(dir);
  }
});

test('resolveApiConfig falls back to meta.baseUrl', () => {
  const dir = makeTempDir();
  try {
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ env: {} }));
    const meta = makeMeta({ configDir: dir, baseUrl: 'https://api.z.ai/api/anthropic' });
    const config = resolveApiConfig(meta);
    assert.equal(config.baseUrl, 'https://api.z.ai/api/anthropic');
  } finally {
    cleanup(dir);
  }
});

test('resolveApiConfig falls back to default Anthropic URL', () => {
  const dir = makeTempDir();
  try {
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ env: {} }));
    const meta = makeMeta({ configDir: dir, baseUrl: undefined });
    const config = resolveApiConfig(meta);
    assert.equal(config.baseUrl, 'https://api.anthropic.com');
  } finally {
    cleanup(dir);
  }
});

test('resolveApiConfig reads ANTHROPIC_AUTH_TOKEN', () => {
  const dir = makeTempDir();
  try {
    const settings = { env: { ANTHROPIC_AUTH_TOKEN: 'token-abc' } };
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(settings));
    const meta = makeMeta({ configDir: dir });
    const config = resolveApiConfig(meta);
    assert.equal(config.authToken, 'token-abc');
    assert.equal(config.apiKey, null);
  } finally {
    cleanup(dir);
  }
});

test('buildRequestUrl appends /v1/messages', () => {
  assert.equal(buildRequestUrl('https://api.example.com'), 'https://api.example.com/v1/messages');
  assert.equal(buildRequestUrl('https://api.example.com/'), 'https://api.example.com/v1/messages');
  assert.equal(buildRequestUrl('https://api.example.com///'), 'https://api.example.com/v1/messages');
});

test('buildHeaders uses x-api-key for API key auth', () => {
  const headers = buildHeaders({
    baseUrl: 'https://api.example.com',
    apiKey: 'sk-test',
    authToken: null,
    model: 'test',
  });
  assert.equal(headers['x-api-key'], 'sk-test');
  assert.equal(headers['authorization'], undefined);
  assert.equal(headers['anthropic-version'], '2023-06-01');
});

test('buildHeaders uses Bearer token for auth token', () => {
  const headers = buildHeaders({
    baseUrl: 'https://api.example.com',
    apiKey: null,
    authToken: 'token-123',
    model: 'test',
  });
  assert.equal(headers['authorization'], 'Bearer token-123');
  assert.equal(headers['x-api-key'], undefined);
});

test('buildHeaders prefers auth token over API key', () => {
  const headers = buildHeaders({
    baseUrl: 'https://api.example.com',
    apiKey: 'sk-test',
    authToken: 'token-123',
    model: 'test',
  });
  assert.equal(headers['authorization'], 'Bearer token-123');
  assert.equal(headers['x-api-key'], undefined);
});

test('buildRequestBody includes model and test prompt', () => {
  const body = JSON.parse(buildRequestBody('my-model'));
  assert.equal(body.model, 'my-model');
  assert.equal(body.max_tokens, 16);
  assert.equal(body.messages.length, 1);
  assert.equal(body.messages[0].role, 'user');
  assert.equal(typeof body.messages[0].content, 'string');
});

test('benchmarkVariants returns empty array for empty root', async () => {
  const root = makeTempDir();
  try {
    const results = await benchmarkVariants(root);
    assert.deepEqual(results, []);
  } finally {
    cleanup(root);
  }
});

test('benchmarkVariants reports missing metadata', async () => {
  const root = makeTempDir();
  try {
    const variantDir = path.join(root, 'broken');
    fs.mkdirSync(variantDir, { recursive: true });
    fs.writeFileSync(path.join(variantDir, 'variant.json'), 'invalid json');
    const results = await benchmarkVariants(root);
    assert.equal(results.length, 1);
    assert.equal(results[0].name, 'broken');
    assert.equal(results[0].status, 'fail');
    assert.match(results[0].error ?? '', /missing variant.json metadata/);
  } finally {
    cleanup(root);
  }
});

test('benchmarkVariants reports missing credentials for mirror', async () => {
  const root = makeTempDir();
  const configDir = makeTempDir();
  try {
    const variantDir = path.join(root, 'my-mirror');
    fs.mkdirSync(variantDir, { recursive: true });
    fs.writeFileSync(path.join(configDir, 'settings.json'), JSON.stringify({ env: {} }));
    const meta = {
      name: 'my-mirror',
      provider: 'mirror',
      createdAt: new Date().toISOString(),
      claudeOrig: '/tmp/claude',
      binaryPath: '/tmp/claude/bin/cli.js',
      configDir,
      tweakDir: '/tmp/tweak',
    };
    fs.writeFileSync(path.join(variantDir, 'variant.json'), JSON.stringify(meta));
    const results = await benchmarkVariants(root);
    assert.equal(results.length, 1);
    assert.equal(results[0].status, 'fail');
    assert.match(results[0].error ?? '', /no credentials configured/);
  } finally {
    cleanup(root);
    cleanup(configDir);
  }
});

test('benchmarkVariants reports missing credentials for non-mirror', async () => {
  const root = makeTempDir();
  const configDir = makeTempDir();
  try {
    const variantDir = path.join(root, 'my-zai');
    fs.mkdirSync(variantDir, { recursive: true });
    fs.writeFileSync(path.join(configDir, 'settings.json'), JSON.stringify({ env: {} }));
    const meta = {
      name: 'my-zai',
      provider: 'zai',
      createdAt: new Date().toISOString(),
      claudeOrig: '/tmp/claude',
      binaryPath: '/tmp/claude/bin/cli.js',
      configDir,
      tweakDir: '/tmp/tweak',
    };
    fs.writeFileSync(path.join(variantDir, 'variant.json'), JSON.stringify(meta));
    const results = await benchmarkVariants(root);
    assert.equal(results.length, 1);
    assert.equal(results[0].status, 'fail');
    assert.match(results[0].error ?? '', /no API key or auth token configured/);
  } finally {
    cleanup(root);
    cleanup(configDir);
  }
});
