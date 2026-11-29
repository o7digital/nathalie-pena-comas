import copy from './contact-copy.json';
import {textOverride} from '../lib/cms';
import type {Locale} from './translations';
export const contactEndpoint='https://formspree.io/f/xrpqvwpg';
export function contactCopy(lang:Locale){
 return Object.fromEntries(Object.entries(copy[lang]).map(([key,value])=>[key,textOverride(`contact:${key}`,lang)??value])) as Record<keyof typeof copy.es,string>;
}
