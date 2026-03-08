import fs from 'node:fs';
import path from 'node:path';
import { readJson } from '../core/fs.js';
import { getWrapperPath } from '../core/paths.js';
import { getProvider } from '../providers/index.js';
import type { VariantEntry, VariantConfig } from '../core/types.js';

export interface CompareRow {
  name: string;
  provider: string;
  model: string;
  baseUrl: string;
  status: string;
}

const resolveModel = (entry: VariantEntry): string => {
  const meta = entry.meta;
  if (!meta) return '-';
  const settingsPath = path.join(meta.configDir, 'settings.json');
  const config = readJson<VariantConfig>(settingsPath);
  if (!config?.env) return '-';
  const model = config.env.ANTHROPIC_MODEL ?? config.env.ANTHROPIC_DEFAULT_SONNET_MODEL;
  return model ? String(model) : '-';
};

const resolveBaseUrl = (entry: VariantEntry): string => {
  if (!entry.meta) return '-';
  if (entry.meta.baseUrl) return entry.meta.baseUrl;
  const provider = getProvider(entry.meta.provider);
  if (provider?.baseUrl) return provider.baseUrl;
  return '(default)';
};

const resolveStatus = (entry: VariantEntry, binDir: string): string => {
  if (!entry.meta) return 'missing meta';
  if (!fs.existsSync(entry.meta.binaryPath)) return 'binary missing';
  const wrapperPath = getWrapperPath(binDir, entry.name);
  if (!fs.existsSync(wrapperPath)) return 'wrapper missing';
  return 'ok';
};

export const buildCompareRows = (variants: VariantEntry[], binDir: string): CompareRow[] =>
  variants.map((entry) => ({
    name: entry.name,
    provider: entry.meta?.provider ?? '-',
    model: resolveModel(entry),
    baseUrl: resolveBaseUrl(entry),
    status: resolveStatus(entry, binDir),
  }));

const pad = (text: string, width: number): string => text + ' '.repeat(Math.max(0, width - text.length));

export const formatCompareTable = (rows: CompareRow[]): string[] => {
  const headers = {
    name: 'NAME',
    provider: 'PROVIDER',
    model: 'MODEL',
    baseUrl: 'BASE URL',
    status: 'STATUS',
  };

  const colWidths = {
    name: Math.max(headers.name.length, ...rows.map((r) => r.name.length)),
    provider: Math.max(headers.provider.length, ...rows.map((r) => r.provider.length)),
    model: Math.max(headers.model.length, ...rows.map((r) => r.model.length)),
    baseUrl: Math.max(headers.baseUrl.length, ...rows.map((r) => r.baseUrl.length)),
    status: Math.max(headers.status.length, ...rows.map((r) => r.status.length)),
  };

  const formatRow = (name: string, provider: string, model: string, baseUrl: string, status: string): string =>
    [
      pad(name, colWidths.name),
      pad(provider, colWidths.provider),
      pad(model, colWidths.model),
      pad(baseUrl, colWidths.baseUrl),
      status,
    ].join('  ');

  const lines: string[] = [];
  lines.push(formatRow(headers.name, headers.provider, headers.model, headers.baseUrl, headers.status));
  lines.push(
    formatRow(
      '-'.repeat(colWidths.name),
      '-'.repeat(colWidths.provider),
      '-'.repeat(colWidths.model),
      '-'.repeat(colWidths.baseUrl),
      '-'.repeat(colWidths.status)
    )
  );
  for (const row of rows) {
    lines.push(formatRow(row.name, row.provider, row.model, row.baseUrl, row.status));
  }
  return lines;
};

export const printCompare = (rows: CompareRow[]): void => {
  if (rows.length === 0) {
    console.log('No variants found.');
    return;
  }
  const lines = formatCompareTable(rows);
  for (const line of lines) {
    console.log(line);
  }
};
