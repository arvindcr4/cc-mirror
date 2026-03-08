/**
 * Export / Import — backup and restore variant configurations as JSON files.
 *
 * Export captures all variant settings (provider, models, theme, env vars)
 * but redacts API keys and auth tokens.
 *
 * Import restores from a JSON file; callers supply API keys separately.
 */

import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './fs.js';
import { loadVariantMeta } from './variants.js';
import { expandTilde } from './paths.js';
import { DEFAULT_ROOT } from './constants.js';
import type { VariantMeta } from './types.js';

/** Keys whose values are sensitive and must be redacted on export. */
const SENSITIVE_ENV_KEYS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'Z_AI_API_KEY', 'MINIMAX_API_KEY'];

const REDACTED = '<REDACTED>';

/** Shape of settings.json stored inside a variant config dir. */
interface SettingsFile {
  env?: Record<string, string | number | undefined>;
  permissions?: {
    allow?: string[];
    ask?: string[];
    deny?: string[];
  };
}

/** Shape of .claude.json stored inside a variant config dir. */
interface ClaudeConfigFile {
  customApiKeyResponses?: {
    approved?: string[];
    rejected?: string[];
  };
  mcpServers?: Record<string, unknown>;
  theme?: string;
  hasCompletedOnboarding?: boolean;
  lastOnboardingVersion?: string;
}

/** The portable snapshot written to / read from disk. */
export interface VariantExport {
  version: 1;
  exportedAt: string;
  variant: VariantMeta;
  settings: SettingsFile;
  claudeConfig: ClaudeConfigFile;
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

const redactEnv = (env: Record<string, string | number | undefined>): Record<string, string | number | undefined> => {
  const redacted: Record<string, string | number | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    redacted[key] = SENSITIVE_ENV_KEYS.includes(key) ? REDACTED : value;
  }
  return redacted;
};

const redactClaudeConfig = (config: ClaudeConfigFile): ClaudeConfigFile => {
  const redacted: ClaudeConfigFile = { ...config };
  // Remove approved key tokens — they are derived from the API key.
  if (redacted.customApiKeyResponses) {
    redacted.customApiKeyResponses = {
      ...redacted.customApiKeyResponses,
      approved: [],
    };
  }
  // Redact API keys inside MCP server env blocks.
  if (redacted.mcpServers) {
    const servers: Record<string, unknown> = {};
    for (const [name, server] of Object.entries(redacted.mcpServers)) {
      if (server && typeof server === 'object' && 'env' in server) {
        const srv = server as Record<string, unknown>;
        const env = srv.env as Record<string, string> | undefined;
        if (env) {
          const cleanEnv: Record<string, string> = {};
          for (const [k, v] of Object.entries(env)) {
            cleanEnv[k] = SENSITIVE_ENV_KEYS.includes(k) ? REDACTED : v;
          }
          servers[name] = { ...srv, env: cleanEnv };
        } else {
          servers[name] = server;
        }
      } else {
        servers[name] = server;
      }
    }
    redacted.mcpServers = servers;
  }
  return redacted;
};

/**
 * Build a portable JSON snapshot of a variant, with secrets redacted.
 */
export const exportVariant = (rootDir: string, name: string): VariantExport => {
  const resolvedRoot = expandTilde(rootDir || DEFAULT_ROOT) ?? rootDir;
  const variantDir = path.join(resolvedRoot, name);
  const meta = loadVariantMeta(variantDir);
  if (!meta) {
    throw new Error(`Variant not found: ${name}`);
  }

  const settingsPath = path.join(meta.configDir, 'settings.json');
  const settings: SettingsFile = readJson<SettingsFile>(settingsPath) ?? {};

  const claudeConfigPath = path.join(meta.configDir, '.claude.json');
  const claudeConfig: ClaudeConfigFile = readJson<ClaudeConfigFile>(claudeConfigPath) ?? {};

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    variant: meta,
    settings: {
      ...settings,
      env: settings.env ? redactEnv(settings.env) : undefined,
    },
    claudeConfig: redactClaudeConfig(claudeConfig),
  };
};

/**
 * Write a variant export to a JSON file.
 */
export const exportVariantToFile = (rootDir: string, name: string, outputPath: string): string => {
  const snapshot = exportVariant(rootDir, name);
  const resolved = path.resolve(outputPath);
  fs.writeFileSync(resolved, JSON.stringify(snapshot, null, 2));
  return resolved;
};

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

/**
 * Read and validate a variant export file.
 */
export const readExportFile = (filePath: string): VariantExport => {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }
  const data = readJson<VariantExport>(resolved);
  if (!data) {
    throw new Error(`Failed to parse export file: ${resolved}`);
  }
  if (data.version !== 1) {
    throw new Error(`Unsupported export version: ${data.version}`);
  }
  if (!data.variant?.name || !data.variant?.provider) {
    throw new Error('Export file is missing required variant metadata (name, provider)');
  }
  return data;
};

/**
 * Detect which sensitive env keys in the export still need real values.
 * Returns a list of env key names that are currently set to REDACTED.
 */
export const detectRedactedKeys = (snapshot: VariantExport): string[] => {
  const keys: string[] = [];
  const env = snapshot.settings?.env;
  if (env) {
    for (const key of SENSITIVE_ENV_KEYS) {
      if (env[key] === REDACTED) {
        keys.push(key);
      }
    }
  }
  return keys;
};

/**
 * Merge user-supplied API keys into a snapshot's settings, returning a new
 * settings object (immutable — does not modify the original).
 */
export const applyApiKeys = (snapshot: VariantExport, apiKeys: Record<string, string>): SettingsFile => {
  const env: Record<string, string | number | undefined> = {
    ...(snapshot.settings?.env ?? {}),
  };
  for (const [key, value] of Object.entries(apiKeys)) {
    if (value.trim()) {
      env[key] = value.trim();
    }
  }
  return { ...snapshot.settings, env };
};
