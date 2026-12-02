import copy from './concert-page-copy.json';
import details from './concert-details.json';
import { textOverride } from '../lib/cms';
import type { Locale } from './translations';

export const concertPageHref = (lang: Locale) => `/${lang}/${details.path}`;
export function concertPageCopy(lang: Locale) {
 return Object.fromEntries(Object.entries(copy[lang]).map(([key, value]) => [key, textOverride(`concertPage:${key}`, lang) ?? value])) as Record<keyof typeof copy.es, string>;
}
