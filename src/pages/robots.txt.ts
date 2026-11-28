import type { APIRoute } from 'astro';
export const GET: APIRoute = ({ site }) => new Response(`User-agent: *\nAllow: /\nSitemap: ${new URL('/sitemap.xml', site ?? 'https://www.nathaliepenacomas.net')}\n`, { headers: { 'Content-Type': 'text/plain' } });
