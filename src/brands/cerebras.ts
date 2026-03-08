import type { TweakccConfig, Theme } from './types.js';
import { DEFAULT_THEMES } from './defaultThemes.js';
import { formatUserMessage, getUserLabel } from './userLabel.js';

type Rgb = { r: number; g: number; b: number };

const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

const hexToRgb = (hex: string): Rgb => {
  const normalized = hex.replace('#', '').trim();
  if (normalized.length === 3) {
    const [r, g, b] = normalized.split('');
    return {
      r: clamp(parseInt(r + r, 16)),
      g: clamp(parseInt(g + g, 16)),
      b: clamp(parseInt(b + b, 16)),
    };
  }
  if (normalized.length !== 6) {
    throw new Error(`Unsupported hex color: ${hex}`);
  }
  return {
    r: clamp(parseInt(normalized.slice(0, 2), 16)),
    g: clamp(parseInt(normalized.slice(2, 4), 16)),
    b: clamp(parseInt(normalized.slice(4, 6), 16)),
  };
};

const rgb = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${r},${g},${b})`;
};

const mix = (hexA: string, hexB: string, weight: number) => {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weight));
  return `rgb(${clamp(a.r + (b.r - a.r) * w)},${clamp(a.g + (b.g - a.g) * w)},${clamp(a.b + (b.b - a.b) * w)})`;
};

const lighten = (hex: string, weight: number) => mix(hex, '#ffffff', weight);

const palette = {
  base: '#0e0a1a',
  surface: '#16112a',
  panel: '#1c1632',
  border: '#2e2650',
  borderStrong: '#3f356b',
  text: '#f0edf8',
  textMuted: '#c8c0e0',
  textDim: '#8a80a8',
  purple: '#8b5cf6',
  purpleBright: '#a78bfa',
  violet: '#7c3aed',
  violetDeep: '#6d28d9',
  indigo: '#6366f1',
  fuchsia: '#d946ef',
  blue: '#3b82f6',
  green: '#34d399',
  red: '#f87171',
  orange: '#fb923c',
  yellow: '#fbbf24',
};

const makeTheme = (): Theme => {
  const tint = (hex: string, weight: number) => mix(palette.base, hex, weight);
  return {
    name: 'Cerebras Violet',
    id: 'cerebras-violet',
    colors: {
      autoAccept: rgb(palette.green),
      bashBorder: rgb(palette.purple),
      claude: rgb(palette.purple),
      claudeShimmer: lighten(palette.purple, 0.28),
      claudeBlue_FOR_SYSTEM_SPINNER: rgb(palette.indigo),
      claudeBlueShimmer_FOR_SYSTEM_SPINNER: lighten(palette.indigo, 0.3),
      permission: rgb(palette.violet),
      permissionShimmer: lighten(palette.violet, 0.25),
      planMode: rgb(palette.purpleBright),
      ide: rgb(palette.indigo),
      promptBorder: rgb(palette.border),
      promptBorderShimmer: rgb(palette.borderStrong),
      text: rgb(palette.text),
      inverseText: rgb(palette.base),
      inactive: rgb(palette.textDim),
      subtle: tint(palette.purple, 0.18),
      suggestion: rgb(palette.purpleBright),
      remember: rgb(palette.purple),
      background: rgb(palette.base),
      success: rgb(palette.green),
      error: rgb(palette.red),
      warning: rgb(palette.orange),
      warningShimmer: lighten(palette.orange, 0.25),
      diffAdded: mix(palette.base, palette.green, 0.18),
      diffRemoved: mix(palette.base, palette.red, 0.18),
      diffAddedDimmed: mix(palette.base, palette.green, 0.1),
      diffRemovedDimmed: mix(palette.base, palette.red, 0.1),
      diffAddedWord: mix(palette.base, palette.green, 0.45),
      diffRemovedWord: mix(palette.base, palette.red, 0.45),
      diffAddedWordDimmed: mix(palette.base, palette.green, 0.3),
      diffRemovedWordDimmed: mix(palette.base, palette.red, 0.3),
      red_FOR_SUBAGENTS_ONLY: rgb(palette.red),
      blue_FOR_SUBAGENTS_ONLY: rgb(palette.blue),
      green_FOR_SUBAGENTS_ONLY: rgb(palette.green),
      yellow_FOR_SUBAGENTS_ONLY: rgb(palette.yellow),
      purple_FOR_SUBAGENTS_ONLY: rgb(palette.violetDeep),
      orange_FOR_SUBAGENTS_ONLY: rgb(palette.orange),
      pink_FOR_SUBAGENTS_ONLY: rgb(palette.fuchsia),
      cyan_FOR_SUBAGENTS_ONLY: lighten(palette.indigo, 0.3),
      professionalBlue: rgb(palette.indigo),
      rainbow_red: rgb(palette.red),
      rainbow_orange: rgb(palette.orange),
      rainbow_yellow: rgb(palette.yellow),
      rainbow_green: rgb(palette.green),
      rainbow_blue: rgb(palette.blue),
      rainbow_indigo: rgb(palette.indigo),
      rainbow_violet: rgb(palette.purple),
      rainbow_red_shimmer: lighten(palette.red, 0.35),
      rainbow_orange_shimmer: lighten(palette.orange, 0.35),
      rainbow_yellow_shimmer: lighten(palette.yellow, 0.25),
      rainbow_green_shimmer: lighten(palette.green, 0.35),
      rainbow_blue_shimmer: lighten(palette.blue, 0.35),
      rainbow_indigo_shimmer: lighten(palette.indigo, 0.35),
      rainbow_violet_shimmer: lighten(palette.purple, 0.35),
      clawd_body: rgb(palette.purple),
      clawd_background: rgb(palette.base),
      userMessageBackground: rgb(palette.panel),
      bashMessageBackgroundColor: rgb(palette.surface),
      memoryBackgroundColor: tint(palette.panel, 0.2),
      rate_limit_fill: rgb(palette.purple),
      rate_limit_empty: rgb(palette.borderStrong),
    },
  };
};

const cerebrasTheme = makeTheme();

export const buildCerebrasTweakccConfig = (): TweakccConfig => ({
  ccVersion: '',
  ccInstallationPath: null,
  lastModified: new Date().toISOString(),
  changesApplied: false,
  hidePiebaldAnnouncement: true,
  settings: {
    themes: [cerebrasTheme, ...DEFAULT_THEMES],
    thinkingVerbs: {
      format: '{}... ',
      verbs: [
        'Inferencing',
        'Accelerating',
        'Pipelining',
        'Dispatching',
        'Streaming',
        'Vectorizing',
        'Computing',
        'Optimizing',
        'Processing',
        'Synthesizing',
        'Resolving',
        'Compiling',
        'Executing',
        'Delivering',
      ],
    },
    thinkingStyle: {
      updateInterval: 80,
      phases: ['·', '•', '◦', '•'],
      reverseMirror: false,
    },
    userMessageDisplay: {
      format: formatUserMessage(getUserLabel()),
      styling: ['bold'],
      foregroundColor: 'default',
      backgroundColor: 'default',
      borderStyle: 'topBottomDouble',
      borderColor: rgb(palette.purple),
      paddingX: 1,
      paddingY: 0,
      fitBoxToContent: true,
    },
    inputBox: {
      removeBorder: true,
    },
    misc: {
      showTweakccVersion: false,
      showPatchesApplied: false,
      expandThinkingBlocks: true,
      enableConversationTitle: true,
      hideStartupBanner: true,
      hideCtrlGToEditPrompt: true,
      hideStartupClawd: true,
      increaseFileReadLimit: true,
    },
    toolsets: [
      {
        name: 'cerebras',
        allowedTools: '*',
      },
    ],
    defaultToolset: 'cerebras',
    planModeToolset: 'cerebras',
  },
});
