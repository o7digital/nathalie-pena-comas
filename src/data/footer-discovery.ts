import copy from './footer-discovery-copy.json';
import { textOverride } from '../lib/cms';
import type { Locale } from './translations';

export function footerDiscoveryCopy(lang: Locale) {
 return Object.fromEntries(Object.entries(copy[lang]).map(([key, value]) => [key, textOverride(`footer:${key}`, lang) ?? value])) as Record<keyof typeof copy.es, string>;
}

// Specific brand, work and event queries from the agreed 100-expression list.
// Selection reflects relevance, not measured keyword difficulty or rankings.
export const footerDiscoveryGroups = [
 { key: 'profile', topics: [
  { key: 'soprano', section: 'about' },
  { key: 'biography', section: 'about' },
  { key: 'repertoire', section: 'repertorio' },
  { key: 'discography', section: 'collection' },
  { key: 'opera', section: 'media' },
 ] },
 { key: 'concert', topics: [
  { key: 'album', section: 'music' },
  { key: 'santoDomingo', section: 'schedule' },
  { key: 'date', section: 'schedule' },
  { key: 'venue', section: 'schedule' },
  { key: 'tickets', section: 'schedule' },
 ] },
 { key: 'recordings', topics: [
  { key: 'sombras', section: 'contemporain' },
  { key: 'esclavo', section: 'contemporain' },
  { key: 'besame', section: 'contemporain' },
  { key: 'secreto', section: 'contemporain' },
  { key: 'souvenir', section: 'spirituosi' },
 ] },
] as const;
