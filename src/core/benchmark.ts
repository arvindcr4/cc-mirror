/**
 * Benchmark - tests API connectivity and response time for all configured variants
 */

import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './fs.js';
import { listVariants } from './variants.js';
import type { VariantMeta } from './types.js';

type SettingsFile = {
  env?: Record<string, string | number | undefined>;
};

export interface BenchmarkResult {
  name: string;
  provider: string;
  status: 'ok' | 'fail';
  latencyMs: number;
  error?: string;
}

interface VariantApiConfig {
  baseUrl: string;
  apiKey: string | null;
  authToken: string | null;
  model: string;
}

const DEFAULT_ANTHROPIC_URL = 'https://api.anthropic.com';
const BENCHMARK_TIMEOUT_MS = 30_000;
const TEST_PROMPT = 'Say "ok" and nothing else.';

const readVariantEnv = (configDir: string): Record<string, string> => {
  const settingsPath = path.join(configDir, 'settings.json');
  if (!fs.existsSync(settingsPath)) return {};
  const settings = readJson<SettingsFile>(settingsPath);
  if (!settings?.env) return {};
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(settings.env)) {
    if (value !== undefined) {
      result[key] = String(value);
    }
  }
  return result;
};

const resolveApiConfig = (meta: VariantMeta): VariantApiConfig => {
  const env = readVariantEnv(meta.configDir);
  const baseUrl = env.ANTHROPIC_BASE_URL || meta.baseUrl || DEFAULT_ANTHROPIC_URL;
  const apiKey = env.ANTHROPIC_API_KEY || null;
  const authToken = env.ANTHROPIC_AUTH_TOKEN || null;
  const model = env.ANTHROPIC_MODEL || env.ANTHROPIC_DEFAULT_SONNET_MODEL || 'claude-sonnet-4-20250514';
  return { baseUrl, apiKey, authToken, model };
};

const buildRequestUrl = (baseUrl: string): string => {
  const trimmed = baseUrl.replace(/\/+$/, '');
  return `${trimmed}/v1/messages`;
};

const buildHeaders = (config: VariantApiConfig): Record<string, string> => {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'anthropic-version': '2023-06-01',
  };
  if (config.authToken) {
    headers['authorization'] = `Bearer ${config.authToken}`;
  } else if (config.apiKey) {
    headers['x-api-key'] = config.apiKey;
  }
  return headers;
};

const buildRequestBody = (model: string): string => {
  return JSON.stringify({
    model,
    max_tokens: 16,
    messages: [{ role: 'user', content: TEST_PROMPT }],
  });
};

const probeVariant = async (meta: VariantMeta): Promise<BenchmarkResult> => {
  const config = resolveApiConfig(meta);
  const hasCredential = Boolean(config.apiKey || config.authToken);

  if (!hasCredential && meta.provider === 'mirror') {
    return {
      name: meta.name,
      provider: meta.provider,
      status: 'fail',
      latencyMs: 0,
      error: 'no credentials configured (mirror uses interactive login)',
    };
  }

  if (!hasCredential) {
    return {
      name: meta.name,
      provider: meta.provider,
      status: 'fail',
      latencyMs: 0,
      error: 'no API key or auth token configured',
    };
  }

  const url = buildRequestUrl(config.baseUrl);
  const headers = buildHeaders(config);
  const body = buildRequestBody(config.model);

  const start = performance.now();
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(BENCHMARK_TIMEOUT_MS),
    });
    const elapsed = Math.round(performance.now() - start);

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      const detail = text.length > 120 ? text.slice(0, 120) + '...' : text;
      return {
        name: meta.name,
        provider: meta.provider,
        status: 'fail',
        latencyMs: elapsed,
        error: `HTTP ${response.status}${detail ? `: ${detail}` : ''}`,
      };
    }

    return {
      name: meta.name,
      provider: meta.provider,
      status: 'ok',
      latencyMs: elapsed,
    };
  } catch (err: unknown) {
    const elapsed = Math.round(performance.now() - start);
    const message = err instanceof Error ? err.message : String(err);
    return {
      name: meta.name,
      provider: meta.provider,
      status: 'fail',
      latencyMs: elapsed,
      error: message,
    };
  }
};

export const benchmarkVariants = async (rootDir: string): Promise<BenchmarkResult[]> => {
  const variants = listVariants(rootDir);
  const results: BenchmarkResult[] = [];

  for (const entry of variants) {
    if (!entry.meta) {
      results.push({
        name: entry.name,
        provider: 'unknown',
        status: 'fail',
        latencyMs: 0,
        error: 'missing variant.json metadata',
      });
      continue;
    }
    const result = await probeVariant(entry.meta);
    results.push(result);
  }

  return results;
};

export { resolveApiConfig, buildRequestUrl, buildHeaders, buildRequestBody, readVariantEnv };
