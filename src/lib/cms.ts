import type { ImageMetadata } from 'astro';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mirrorImageVariants } from './cms-images.mjs';
import { assertTranslationsReady } from '../../cms/studio/translations.mjs';
import {videoSourceType,VIDEO_LIMIT} from '../../cms/studio/public/video-data.js';
import {biographyCopy} from '../data/biography-copy.mjs';

export type CmsImage = { src: string; srcset: string; width: number; height: number; cms: true };
export type ContentImage = ImageMetadata | CmsImage;

export function heroImageSizes(image: ContentImage): string {
 // Match the object-fit:cover crop in art-direction-v4.css: 610px tall on
 // mobile; at least 1120px minus the 104px/80px insets on larger screens.
 const ratio = image.width / image.height;
 const mobileWidth = Math.ceil(610 * ratio);
 const desktopWidth = `${Math.ceil(936 * ratio)}px, calc(${ratio.toFixed(6)} * (100svh - 184px))`;
 return `(max-width: 780px) max(100vw, ${mobileWidth}px), (max-width: 1250px) max(78vw, ${desktopWidth}), max(75vw, ${desktopWidth})`;
}

type File = { id: string; width: number | null; height: number | null; type: string; filesize?: string | number };
export type CmsRecord = {
 id: string; status: string; sort: number; title: string; detail?: string;
 image?: File; credit?: string; url?: string; youtube_id?: string; category?: string;
 source_type?: 'youtube'|'upload'; video_file?: File;
 date?: string; end_date?: string | null; ensemble?: string; venue?: string; city?: string; ticket_status?: string;
 key?: string; locale?: string; value?: string;
 source_hash?: string; auto_translated?: boolean; translated_at?: string;
};

const url = (import.meta.env.DIRECTUS_URL || process.env.DIRECTUS_URL || '').replace(/\/$/, '');
const token = import.meta.env.DIRECTUS_READ_TOKEN || process.env.DIRECTUS_READ_TOKEN;
const requests = new Map<string, Promise<CmsRecord[] | null>>();
const assets = new Map<string, Promise<CmsImage>>();
let imageQueue: Promise<unknown> = Promise.resolve();
const assetDirectory = resolve('public/_cms');
const cleanAssets = rm(assetDirectory, { recursive: true, force: true });

export function readContent(collection: string): Promise<CmsRecord[] | null> {
 if (!url) return Promise.resolve(null);
 if (!requests.has(collection)) requests.set(collection, fetchContent(collection));
 return requests.get(collection)!;
}

async function fetchContent(collection: string): Promise<CmsRecord[]> {
 if (!token) throw new Error('DIRECTUS_READ_TOKEN is required when DIRECTUS_URL is configured.');
 const endpoint = new URL(`${url}/items/${collection}`);
 endpoint.search = new URLSearchParams({ filter: JSON.stringify({ status: { _eq: 'published' } }), fields: '*,image.id,image.width,image.height,image.type', sort: 'sort,id', limit: '-1' }).toString();
 // Text and event collections do not have an image relationship.
 if (collection === 'site_texts' || collection === 'concerts') endpoint.searchParams.set('fields', '*');
 if(collection==='videos')endpoint.searchParams.set('fields','*,image.id,image.width,image.height,image.type,video_file.id,video_file.type,video_file.filesize');
 const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
 if (!response.ok) throw new Error(`Directus ${collection}: HTTP ${response.status}. Build stopped; keep the previous deployment.`);
 const result = await response.json();
 if (!Array.isArray(result.data)) throw new Error(`Invalid Directus response for ${collection}.`);
 await Promise.all(result.data.filter((row: CmsRecord) => row.image).map((row: CmsRecord) => mirrorImage(row.image!)));
 return result.data;
}

function mirrorImage(file: File): Promise<CmsImage> {
 if (!/^[a-f\d-]{36}$/i.test(file.id) || !/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw new Error('Only JPEG, PNG, WebP and AVIF content images are supported.');
 if (!assets.has(file.id)) {
 const download = imageQueue.then(async () => {
  await cleanAssets;
  let response: Response | undefined;
  for (let attempt = 0; attempt < 4; attempt++) {
   response = await fetch(`${url}/assets/${file.id}?width=2560&withoutEnlargement=true&format=webp&quality=90`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60000) });
   if (![429,503].includes(response.status) || attempt === 3) break;
   await response.arrayBuffer(); await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  if (!response) throw new Error('CMS image request did not complete.');
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error(`Could not download CMS image ${file.id}: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > 32 * 1024 * 1024) throw new Error('CMS image exceeds the build image limit.');
  const image: CmsImage = { ...await mirrorImageVariants(bytes, file.id, assetDirectory), cms: true };
  mirroredImages.set(file.id, image); return image;
 });
 assets.set(file.id, download); imageQueue = download.catch(() => undefined);
 }
 return assets.get(file.id)!;
}

export function contentImage(file: File | undefined): CmsImage {
 if (!file || !/^[a-f\d-]{36}$/i.test(file.id) || !file.type?.startsWith('image/')) throw new Error('A published item needs an image file.');
 // All published images were downloaded before readContent resolves.
 const image = mirroredImages.get(file.id);
 if (!image) throw new Error('CMS image has not been mirrored.');
 return image;
}

const mirroredImages = new Map<string, CmsImage>();

export function externalLink(value: string | undefined): string {
 if (!value || !/^https:\/\//i.test(value)) throw new Error('Content links must use HTTPS.');
 const parsed = new URL(value);
 if (parsed.username || parsed.password) throw new Error('Content links must not contain credentials.');
 return parsed.href;
}

export function uploadedVideoUrl(row:CmsRecord):string|undefined{
 if(videoSourceType(row)!=='upload')return undefined;
 const file=row.video_file;
 if(!file||!['video/mp4','video/webm'].includes(file.type)||!/^[a-f\d-]{36}$/i.test(file.id)||!/^[a-zA-Z\d_-]{1,200}$/.test(row.id)||!Number(file.filesize)||Number(file.filesize)>VIDEO_LIMIT)throw new Error('Published uploaded videos require a valid MP4 or WebM file.');
 const studio=import.meta.env.PUBLIC_STUDIO_URL||process.env.PUBLIC_STUDIO_URL;
 if(!studio)throw new Error('PUBLIC_STUDIO_URL is required for uploaded website videos.');
 const origin=new URL(studio);if(origin.username||origin.password||(origin.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(origin.hostname)))throw new Error('PUBLIC_STUDIO_URL must be an HTTPS Studio URL without credentials.');
 return new URL(`/site-videos/${encodeURIComponent(row.id)}/${file.id}`,origin).href;
}

export const textOverrides = await readContent('site_texts');
if(textOverrides?.some(row=>row.source_hash)) {
 const content: Record<string,CmsRecord[]>={};
 for(const collection of ['gallery','albums','videos','concerts'])content[collection]=(await readContent(collection))||[];
 assertTranslationsReady(textOverrides,content);
}
export function textOverride(key: string, locale: string): string | undefined {
 return textOverrides?.find(row => row.key === key && row.locale === locale)?.value;
}

export function biographyText(key:string,locale:string):string {
 return textOverride('biography:'+key,locale)??biographyCopy(locale)[key];
}

export function localizedRecord(collection: string,id: string,field: string,locale: string,fallback: string): string {
 if(locale==='es')return fallback;
 return textOverride(`content:${collection}:${id}:${field}`,locale)??fallback;
}

export async function sectionImage(key: string, fallback: ImageMetadata): Promise<ContentImage> {
 const rows = await readContent('site_images');
 const row = rows?.find(row => row.key === key);
 return row ? contentImage(row.image) : fallback;
}

export function inlineHtml(value: string): string {
 return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/&lt;(\/?(?:em|strong)|br\s*\/?)&gt;/gi, '<$1>');
}
