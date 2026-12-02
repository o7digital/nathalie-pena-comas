import { locales } from '../data/locales';
import type { APIRoute } from 'astro';
import concertDetails from '../data/concert-details.json';
export const GET: APIRoute = ({ site }) => {
 const origin = site?.href.replace(/\/$/, '') ?? 'https://www.nathaliepenacomas.net';
 const urls = ['', 'privacy/', concertDetails.path].flatMap(path => locales.map(({code:lang}) => `<url><loc>${origin}/${lang}/${path}</loc>${locales.map(({code}) => `<xhtml:link rel="alternate" hreflang="${code}" href="${origin}/${code}/${path}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${origin}/es/${path}"/></url>`)).join('');
 return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
};
