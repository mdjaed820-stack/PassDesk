import { themeV1, type ThemeDefinition } from './1';

export type { ThemeDefinition };

function resolveThemeVersion(): string {
  const fromProcess =
    typeof process !== 'undefined' && process?.env?.NEXT_PUBLIC_THEME_VERSION
      ? process.env.NEXT_PUBLIC_THEME_VERSION
      : undefined;

  const fromVite =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_THEME_VERSION
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_THEME_VERSION
      : undefined;

  const raw = (fromProcess || fromVite || '1').trim();
  return raw || '1';
}

export const ACTIVE_THEME_VERSION: string = resolveThemeVersion();

export const THEMES: Record<string, ThemeDefinition> = {
  '1': themeV1,
};

export function getActiveTheme(version: string = ACTIVE_THEME_VERSION): ThemeDefinition {
  return THEMES[version] || themeV1;
}

export const activeTheme: ThemeDefinition = getActiveTheme(ACTIVE_THEME_VERSION);
