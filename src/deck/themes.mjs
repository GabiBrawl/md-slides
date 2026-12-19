export const themes = {
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian',
    description: 'Dark studio with warm paper & amber accent',
    bg: '#0a0a0a',
    surface: '#141412',
    ink: '#e8e4d8',
    muted: '#a39f93',
    accent: '#ffab07',
    secondary: '#54d182',
    danger: '#ff7373',
    stroke: 'rgba(232, 228, 216, 0.28)',
    codeBg: '#121210'
  },
  paper: {
    id: 'paper',
    label: 'Paper',
    description: 'Warm Swiss editorial print',
    bg: '#f4f1ea',
    surface: '#e8e2d5',
    ink: '#141412',
    muted: '#5d584e',
    accent: '#c95600',
    secondary: '#176e47',
    danger: '#b92b27',
    stroke: 'rgba(20, 20, 18, 0.24)',
    codeBg: '#e4ddd0'
  },
  blueprint: {
    id: 'blueprint',
    label: 'Blueprint',
    description: 'Engineering schematic navy & cyan',
    bg: '#07131f',
    surface: '#0d1e2f',
    ink: '#e4f1fe',
    muted: '#89acc8',
    accent: '#38bdf8',
    secondary: '#fbbf24',
    danger: '#fb7185',
    stroke: 'rgba(137, 172, 200, 0.3)',
    codeBg: '#091826'
  },
  phosphor: {
    id: 'phosphor',
    label: 'Phosphor',
    description: 'High-contrast terminal green',
    bg: '#050b07',
    surface: '#0b160f',
    ink: '#daf6e1',
    muted: '#74b285',
    accent: '#54d182',
    secondary: '#ffab07',
    danger: '#ff7373',
    stroke: 'rgba(84, 209, 130, 0.3)',
    codeBg: '#08120c'
  },
  crimson: {
    id: 'crimson',
    label: 'Crimson',
    description: 'Keynote dark with vermilion accent',
    bg: '#11080a',
    surface: '#1d0f13',
    ink: '#f4ebe8',
    muted: '#b3999f',
    accent: '#ff5c6c',
    secondary: '#ffab07',
    danger: '#ff7373',
    stroke: 'rgba(244, 235, 232, 0.26)',
    codeBg: '#180c0f'
  }
};

export const ratios = {
  '16:9': { id: '16:9', label: '16:9 Widescreen', width: 1280, height: 720, css: '16 / 9' },
  '16:10': { id: '16:10', label: '16:10 Laptop', width: 1280, height: 800, css: '16 / 10' },
  '4:3': { id: '4:3', label: '4:3 Classic', width: 1024, height: 768, css: '4 / 3' }
};

export const transitions = {
  none: { id: 'none', label: 'None' },
  cut: { id: 'cut', label: 'Hard cut' },
  fade: { id: 'fade', label: 'Fade' },
  slide: { id: 'slide', label: 'Slide' }
};

export const layouts = [
  'default',
  'title',
  'center',
  'split',
  'cols-2',
  'cols-3',
  'quote',
  'code',
  'blank'
];

export function resolveTheme(id) {
  const key = String(id || '').trim().toLowerCase();
  return themes[key] || themes.obsidian;
}

export function resolveRatio(id) {
  const key = String(id || '').trim();
  return ratios[key] || ratios['16:9'];
}

export function resolveTransition(id) {
  const key = String(id || '').trim().toLowerCase();
  return transitions[key] || transitions.cut;
}

export function themeStyleVars(themeId) {
  const t = resolveTheme(themeId);
  return [
    `--slide-bg:${t.bg}`,
    `--slide-surface:${t.surface}`,
    `--slide-ink:${t.ink}`,
    `--slide-muted:${t.muted}`,
    `--slide-accent:${t.accent}`,
    `--slide-secondary:${t.secondary}`,
    `--slide-danger:${t.danger}`,
    `--slide-stroke:${t.stroke}`,
    `--slide-code-bg:${t.codeBg}`
  ].join(';');
}
