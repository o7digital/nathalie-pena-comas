export {};
type Consent = { analytics: boolean; marketing: boolean; time: number };
type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; fbq?: ((...args: unknown[]) => void) & { queue?: unknown[][]; loaded?: boolean; version?: string; push?: unknown; callMethod?: (...args: unknown[]) => void } };
const win = window as AnalyticsWindow;
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector);
const header = $('.nav');
const menu = $('#menu-btn');
const links = $('#navlinks');
function closeMenu() { links?.classList.remove('open'); menu?.setAttribute('aria-expanded', 'false'); if (menu) menu.textContent = '☰'; }
menu?.addEventListener('click', () => { const open = links?.classList.toggle('open'); menu.setAttribute('aria-expanded', String(open)); menu.textContent = open ? '✕' : '☰'; });
links?.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
const languageMenu = document.querySelector<HTMLDetailsElement>('details.language-switch');
document.addEventListener('click', event => {
 if (languageMenu?.open && !languageMenu.contains(event.target as Node)) languageMenu.open = false;
});
document.addEventListener('keydown', event => {
 if (event.key === 'Escape' && languageMenu?.open) {
  languageMenu.open = false;
  languageMenu.querySelector<HTMLElement>('summary')?.focus();
 }
});
const onScroll = () => header?.classList.toggle('scrolled', window.scrollY > 24);
onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
if (!motion.matches && 'IntersectionObserver' in window) {
 const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); } }), { threshold: .08 });
 document.querySelectorAll('.section-top, .honor, .album, .release-feature, .story-copy, .video, .listen-inner, .contact h2, .ensemble-copy, .concert, .press-feature, .news-list, .newsletter').forEach(el => { el.classList.add('reveal'); observer.observe(el); });
 motion.addEventListener('change', () => { if (motion.matches) { document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible')); observer.disconnect(); } });
}
const video = $<HTMLDialogElement>('#video-modal');
const container = $('#video-container');
let currentVideo = ''; let currentNative = ''; let videoTrigger: HTMLElement | null = null;
const validVideo = (id: string) => /^[A-Za-z0-9_-]{11}$/.test(id);
function nativeVideoUrl(value:string){try{const url=new URL(value,location.origin);return !url.username&&!url.password&&(url.origin===location.origin||url.origin===video?.dataset.studioOrigin)&&/^\/site-videos\/[a-zA-Z\d_-]{1,200}\/[a-f\d-]{36}$/i.test(url.pathname)&&!url.search&&!url.hash?url.href:'';}catch{return '';}}
document.querySelectorAll<HTMLElement>('[data-video],[data-native-video]').forEach(button => button.addEventListener('click', () => {
 const id = button.dataset.video ?? '',native=button.dataset.nativeVideo?nativeVideoUrl(button.dataset.nativeVideo):''; if ((!native&&!validVideo(id)) || !video) return;
 currentVideo = native?'':id;currentNative=native; videoTrigger = button;
 const title = button.dataset.title ?? (id === 'HbRmwVkSP8Q' ? 'Sombras Nada Más' : 'Esclavo y Amo');
 const heading = $('#video-title'); if (heading) heading.textContent = title;
 const fallback = $<HTMLAnchorElement>('#video-fallback'),labels=$('#video-labels'); if (fallback){fallback.href=native||`https://www.youtube.com/watch?v=${id}`;fallback.textContent=(native?labels?.dataset.nativeFallback:labels?.dataset.youtubeFallback)+' ↗';}
 const notice=$('#video-external-notice');if(notice)notice.hidden=Boolean(native);
 $('.video-consent')?.removeAttribute('hidden');
 video.showModal(); document.body.style.overflow = 'hidden';
}));
$('#load-video')?.addEventListener('click', () => {
 if(!container)return;
 if(currentNative){
  const player=document.createElement('video');player.controls=true;player.playsInline=true;player.autoplay=true;player.preload='metadata';player.src=currentNative;player.setAttribute('aria-label',$('#video-title')?.textContent||'Nathalie Peña-Comas');
  container.replaceChildren(player);$('.video-consent')?.setAttribute('hidden','');void player.play().catch(()=>{});return;
 }
 if (!validVideo(currentVideo)) return;
 const iframe = document.createElement('iframe'); iframe.title = $('#video-title')?.textContent ?? 'Nathalie Peña-Comas';
 iframe.src = `https://www.youtube-nocookie.com/embed/${currentVideo}?autoplay=1&rel=0`;
 iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; iframe.allowFullscreen = true; iframe.referrerPolicy = 'strict-origin-when-cross-origin';
 container.replaceChildren(iframe); $('.video-consent')?.setAttribute('hidden', '');
} );
video?.addEventListener('close', () => {container?.querySelectorAll('video').forEach(player=>{player.pause();player.removeAttribute('src');player.load();});container?.replaceChildren(); document.body.style.overflow = ''; videoTrigger?.focus(); });
$('[data-close-video]')?.addEventListener('click', () => video?.close());
video?.addEventListener('click', e => { if (e.target === video) video.close(); });
const consentDialog = $<HTMLDialogElement>('#consent-modal');
const analyticsBox = $<HTMLInputElement>('#consent-analytics'); const marketingBox = $<HTMLInputElement>('#consent-marketing');
const consentKey = 'npc-consent-v1'; const maxAge = 180 * 86400000;
function readConsent(): Consent | null { try { const value = JSON.parse(localStorage.getItem(consentKey) ?? 'null'); return value && typeof value.analytics === 'boolean' && typeof value.marketing === 'boolean' && typeof value.time === 'number' && Date.now() - value.time < maxAge ? value : null; } catch { return null; } }
let consent = readConsent();
const gtm = document.body.dataset.gtm ?? '',hasGtm=/^GTM-[A-Z0-9]+$/.test(gtm);
const ga = document.body.dataset.ga ?? ''; const pixel = document.body.dataset.pixel ?? '';
const hasGa=/^G-[A-Z0-9]+$/.test(ga),configured = hasGtm || hasGa || /^\d+$/.test(pixel);
let googleLoaded=false,lastGoogleConsent='';
function googleConsent(){return {analytics_storage:consent?.analytics?'granted':'denied',ad_storage:consent?.marketing?'granted':'denied',ad_user_data:consent?.marketing?'granted':'denied',ad_personalization:consent?.marketing?'granted':'denied'};}
if(hasGtm||hasGa){
 win.dataLayer ||= [];
 win.gtag ||= function(){win.dataLayer!.push(arguments);};
 win.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
 win.gtag('js',new Date());
}
function updateGoogleConsent(){
 const state=googleConsent(),serialized=JSON.stringify(state);
 if(win.gtag&&serialized!==lastGoogleConsent){win.gtag('consent','update',state);win.dataLayer!.push({event:'site_consent_update',...state});lastGoogleConsent=serialized;}
}
function addScript(src: string) { const script = document.createElement('script'); script.src = src; script.async = true; document.head.append(script); }
function activate() {
 updateGoogleConsent();
 if(consent?.analytics&&!googleLoaded&&(hasGtm||hasGa)){
  googleLoaded=true;
  if(hasGtm){win.dataLayer!.push({'gtm.start':Date.now(),event:'gtm.js'});addScript(`https://www.googletagmanager.com/gtm.js?id=${gtm}`);}
  else{win.gtag!('config',ga,{send_page_view:true});addScript(`https://www.googletagmanager.com/gtag/js?id=${ga}`);}
 }
 if (consent?.marketing && /^\d+$/.test(pixel) && !win.fbq) {
  const fbq: NonNullable<AnalyticsWindow['fbq']> = (...args) => { if (fbq.callMethod) fbq.callMethod(...args); else fbq.queue!.push(args); };
  fbq.queue = []; fbq.push = fbq; fbq.loaded = true; fbq.version = '2.0'; win.fbq = fbq;
  fbq('consent', 'grant'); fbq('init', pixel); fbq('track', 'PageView'); addScript('https://connect.facebook.net/en_US/fbevents.js');
 }
}
activate();
function showPreferences() { if (analyticsBox) analyticsBox.checked = consent?.analytics ?? false; if (marketingBox) marketingBox.checked = consent?.marketing ?? false; consentDialog?.showModal(); }
document.querySelectorAll('[data-preferences]').forEach(button => button.addEventListener('click', showPreferences));
$('[data-close-consent]')?.addEventListener('click', () => consentDialog?.close());
if (configured && !consent) showPreferences();
document.querySelectorAll<HTMLElement>('[data-consent]').forEach(button => button.addEventListener('click', () => {
 const mode = button.dataset.consent;
 const previous = consent;
 consent = { analytics: mode === 'accept' || (mode === 'save' && !!analyticsBox?.checked), marketing: mode === 'accept' || (mode === 'save' && !!marketingBox?.checked), time: Date.now() };
 try { localStorage.setItem(consentKey, JSON.stringify(consent)); } catch { /* Storage may be blocked; this session still respects the choice. */ }
 consentDialog?.close();
 if ((previous?.analytics && !consent.analytics) || (previous?.marketing && !consent.marketing)) {
  updateGoogleConsent();if(!consent.marketing)win.fbq?.('consent','revoke');
  // Remove provider scripts and cookies by reloading into the saved denied state.
  for(const cookie of document.cookie.split(';')){
   const name=cookie.split('=')[0].trim();
   const analyticsRevoked=previous?.analytics&&!consent.analytics,marketingRevoked=previous?.marketing&&!consent.marketing;
   if(analyticsRevoked&&/^(_ga(?:_|$)|_gid$|_gat(?:_|$))/.test(name)||marketingRevoked&&/^(_gcl_|_gac_|_fbp$|_fbc$)/.test(name)){
    const domains=[location.hostname,'.'+location.hostname,'.'+location.hostname.split('.').slice(-2).join('.')],paths=new Set(['/']),parts=location.pathname.split('/').filter(Boolean);
    for(let i=1;i<=parts.length;i++){const path='/'+parts.slice(0,i).join('/');paths.add(path);paths.add(path+'/');}
    for(const path of paths){document.cookie=`${name}=; Max-Age=0; path=${path}`;domains.forEach(domain=>{document.cookie=`${name}=; Max-Age=0; path=${path}; domain=${domain}`;});}
   }
  }
  location.reload(); return;
 }
 activate();
}));
document.addEventListener('click', e => {
 const anchor = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]'); if (!anchor) return;
 if(anchor.hasAttribute('data-listen'))return;
 const url = new URL(anchor.href);
 const providers: Record<string, string> = { 'open.spotify.com': 'Spotify', 'www.youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'music.apple.com': 'Apple Music', 'geo.music.apple.com':'Apple Music', 'www.deezer.com':'Deezer', 'deezer.com':'Deezer', 'music.amazon.com':'Amazon Music', 'tidal.com':'TIDAL', 'geo.itunes.apple.com':'iTunes' };
 const platform = providers[url.hostname]; if (!platform) return;
 const section=anchor.closest<HTMLElement>('#music-modal')?.dataset.sourceSection||anchor.closest('section')?.id||'footer';
 const event = { platform, destination: url.href, language: document.body.dataset.lang, section };
 if(consent?.analytics){if(hasGtm)win.dataLayer?.push({event:'music_platform_click',...event});else win.gtag?.('event','music_platform_click',event);}
 if (consent?.marketing) win.fbq?.('trackCustom', 'MusicPlatformClick', event);
});
// Keep keyboard navigation inside the active dialogue, including reverse Tab.
document.addEventListener('keydown', event => {
 if (event.key !== 'Tab') return;
 const dialog = document.querySelector<HTMLDialogElement>('dialog[open]'); if (!dialog) return;
 const focusable = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), iframe, video, [tabindex="0"]')].filter(el => el.getClientRects().length > 0);
 const first = focusable[0], last = focusable.at(-1); if (!first || !last) return;
 if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
 else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
});

// Small compositor-only drift, active solely while the hero is in view.
const heroPhoto = document.querySelector<HTMLElement>('.hero-photo');
let heroInView = true, framePending = false;
if (heroPhoto && !document.querySelector('.signature-hero') && 'IntersectionObserver' in window) {
 const heroObserver = new IntersectionObserver(entries => { heroInView = entries[0].isIntersecting; });
 heroObserver.observe(heroPhoto);
 window.addEventListener('scroll', () => {
  if (motion.matches || !heroInView || framePending) return;
  framePending = true; requestAnimationFrame(() => { heroPhoto.style.transform = `translateY(${Math.min(window.scrollY * .07, 55)}px) scale(1.02)`; framePending = false; });
 }, { passive: true });
 motion.addEventListener('change', () => { if (motion.matches) heroPhoto.style.transform = ''; });
}

// Keep each language link on the section the visitor is currently reading.
if (document.getElementById('home')) {
 const destinations = [...document.querySelectorAll<HTMLElement>('main section[id], main #press, main #music-films, footer #contact')];
 const languageLinks = [...document.querySelectorAll<HTMLAnchorElement>('.language-switch a[lang]')];
 function currentSection() {
  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) return 'contact';
  const edge = (header?.getBoundingClientRect().height ?? 104) + 48;
  return destinations.filter(el => el.getBoundingClientRect().top <= edge).sort((a,b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).at(-1)?.id ?? 'home';
 }
 function updateSectionLinks() {
  const id = currentSection();
  const navId = ({voice:'about',music:'media',collection:'media',contemporain:'repertorio','music-films':'media',newsletter:'contact'} as Record<string,string>)[id] ?? id;
  languageLinks.forEach(link => { link.href = `/${link.lang}/#${id}`; });
  links?.querySelectorAll<HTMLAnchorElement>('a').forEach(link => {
   if (link.hash === `#${navId}`) link.setAttribute('aria-current','location');
   else link.removeAttribute('aria-current');
  });
 }
 let sectionFrame = false;
 window.addEventListener('scroll', () => {
  if (sectionFrame) return;
  sectionFrame = true;
  requestAnimationFrame(() => { updateSectionLinks(); sectionFrame = false; });
 }, {passive:true});
 window.addEventListener('hashchange', updateSectionLinks);
 window.addEventListener('resize', updateSectionLinks);
 languageLinks.forEach(link => link.addEventListener('click', updateSectionLinks));
 updateSectionLinks();
 // Keep a direct biography/section link in place after fonts and panels settle.
 const initialHash = location.hash;
 const navigationType = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
 if (initialHash && navigationType !== 'back_forward') {
  let userInteracted = false;
  const cancelInitialScroll = () => { userInteracted = true; };
  const inputEvents = ['pointerdown', 'wheel', 'keydown'] as const;
  inputEvents.forEach(event => window.addEventListener(event, cancelInitialScroll, { once:true, passive:true }));
  const restoreInitialSection = async () => {
   await document.fonts.ready;
   if (!userInteracted && location.hash === initialHash) {
    document.getElementById(initialHash.slice(1))?.scrollIntoView({ block:'start', behavior:'instant' });
    updateSectionLinks();
   }
   inputEvents.forEach(event => window.removeEventListener(event, cancelInitialScroll));
  };
  if (document.readyState === 'complete') void restoreInitialSection();
  else window.addEventListener('load', restoreInitialSection, { once:true });
 }
}
