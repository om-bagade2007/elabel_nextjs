export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
}

/**
 * Active UI & e-label languages currently bundled in the app.
 * Adding another EU language is as simple as adding its locale JSON file
 * under `client/src/i18n/locales/` and registering it below.
 */
export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
] as const;

/**
 * Full 24 official European Union languages reference list for EU e-label expansion.
 */
export const EU_24_LANGUAGE_CODES = [
  'bg',
  'cs',
  'da',
  'de',
  'el',
  'en',
  'es',
  'et',
  'fi',
  'fr',
  'ga',
  'hr',
  'hu',
  'it',
  'lt',
  'lv',
  'mt',
  'nl',
  'pl',
  'pt',
  'ro',
  'sk',
  'sl',
  'sv',
] as const;

export const DEFAULT_LANGUAGE = 'en';

export function normalizeLanguageCode(code?: string | null): string {
  if (!code) return DEFAULT_LANGUAGE;
  const base = code.toLowerCase().split('-')[0];
  return SUPPORTED_LANGUAGES.some((l) => l.code === base) ? base : DEFAULT_LANGUAGE;
}
