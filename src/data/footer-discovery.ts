import copy from './footer-discovery-copy.json';
import { textOverride } from '../lib/cms';
import type { Locale } from './translations';

export function footerDiscoveryCopy(lang: Locale) {
 return Object.fromEntries(Object.entries(copy[lang]).map(([key, value]) => [key, textOverride(`footer:${key}`, lang) ?? value])) as Record<keyof typeof copy.es, string>;
}

// Specific work, event and repertoire queries from the agreed 100-expression list.
// Selection reflects relevance, not measured keyword difficulty or rankings.
export const footerDiscoveryGroups = [
 ['live', 'santoDomingo', 'date', 'venue', 'tickets'],
 ['sombras', 'esclavo', 'besame', 'luna', 'secreto'],
 ['soprano', 'opera', 'sacred', 'souvenir', 'chamber'],
] as const;
