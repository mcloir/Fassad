import { create } from 'zustand';
import { readPreferences, savePreferences } from '../storage/local-store';
import {
  DEFAULT_MODE,
  DEFAULT_THEME,
  isThemeId,
  themeColors,
  themeVars,
  type ThemeId,
  type ThemeMode,
} from '../ui/theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

const systemDark = () => typeof window !== 'undefined' && !!window.matchMedia?.(DARK_QUERY).matches;

interface ThemeState {
  theme: ThemeId;
  mode: ThemeMode;
  /** Modo em uso depois de resolver o "automático" pelo sistema. */
  dark: boolean;
  /** Troca tema e/ou modo, redesenha o app e grava a escolha no armazenamento local. */
  set: (p: { theme?: ThemeId; mode?: ThemeMode }) => void;
}

/** Aplica o tema ao documento: atributos para o CSS e as variáveis de cor. */
function paint(theme: ThemeId, dark: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.mode = dark ? 'dark' : 'light';
  for (const [name, value] of Object.entries(themeVars(theme, dark))) {
    root.style.setProperty(name, value);
  }
  const colors = themeColors(theme, dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.canvas);
}

const resolve = (mode: ThemeMode) => (mode === 'auto' ? systemDark() : mode === 'dark');

export const useTheme = create<ThemeState>((set, get) => ({
  theme: DEFAULT_THEME,
  mode: DEFAULT_MODE,
  dark: resolve(DEFAULT_MODE),
  set: (p) => {
    const theme = p.theme ?? get().theme;
    const mode = p.mode ?? get().mode;
    const dark = resolve(mode);
    paint(theme, dark);
    set({ theme, mode, dark });
    if (p.theme || p.mode) void savePreferences({ tema: theme, modo: mode }).catch(() => {});
  },
}));

const MODES: readonly ThemeMode[] = ['auto', 'light', 'dark'];
const isMode = (v: unknown): v is ThemeMode => MODES.includes(v as ThemeMode);

/**
 * Liga o tema antes de a primeira tela ser desenhada, aplica a escolha gravada no armazenamento
 * local (ADR 0003: preferências no IndexedDB, fora do arquivo de projeto) e acompanha o sistema.
 */
export function startTheme() {
  useTheme.getState().set({});
  void readPreferences()
    .then((prefs) => {
      if (!prefs) return;
      const theme = isThemeId(prefs.tema) ? prefs.tema : DEFAULT_THEME;
      const mode = isMode(prefs.modo) ? prefs.modo : DEFAULT_MODE;
      const dark = resolve(mode);
      paint(theme, dark);
      useTheme.setState({ theme, mode, dark });
    })
    .catch(() => {});
  window.matchMedia?.(DARK_QUERY).addEventListener('change', () => {
    if (useTheme.getState().mode === 'auto') useTheme.getState().set({});
  });
}
