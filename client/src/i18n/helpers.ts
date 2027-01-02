import type { TFunction } from 'i18next';

const ALLERGEN_SYNONYMS: Record<string, string> = {
  sulphites: 'sulfites',
  sulfite: 'sulfites',
  sulphite: 'sulfites',
  'sulfur dioxide': 'sulfites',
  'so2': 'sulfites',
  egg: 'eggs',
  nut: 'nuts',
  'tree nuts': 'nuts',
  soybeans: 'soy',
  soya: 'soy',
  crustaceans: 'shellfish',
};

/**
 * Translates an allergen string (matching canonical keys and common English variants)
 * into the active locale while preserving any unrecognized custom allergen verbatim.
 */
export function translateAllergen(t: TFunction, allergen: string): string {
  const normalized = allergen.trim().toLowerCase();
  const key = ALLERGEN_SYNONYMS[normalized] ?? normalized;
  return t(`allergens.${key}`, { defaultValue: allergen });
}

/**
 * Translates fixed enum options (wineTypes, categories, operatorTypes, packagingGases)
 * into the active locale while preserving any custom database values unchanged.
 */
export function translateOption(
  t: TFunction,
  group: 'wineTypes' | 'categories' | 'operatorTypes' | 'packagingGases',
  value?: string | null,
): string {
  if (!value) return '';
  return t(`${group}.${value}`, { defaultValue: value });
}
