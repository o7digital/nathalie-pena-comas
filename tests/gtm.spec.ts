import {test,expect,type Page} from '@playwright/test';
test.use({storageState:{cookies:[],origins:[]}});
async function setup(page:Page){
 const requests:string[]=[];
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('https://www.googletagmanager.com/**',route=>{requests.push(route.request().url());return route.fulfill({contentType:'text/javascript',body:''});});
 return requests;
}
async function choose(page:Page,analytics:boolean,marketing:boolean){
 if(!await page.locator('#consent-modal').isVisible())await page.locator('footer [data-preferences]').click();
 await page.locator('#consent-analytics').setChecked(analytics);await page.locator('#consent-marketing').setChecked(marketing);await page.locator('[data-consent=save]').click();
}
const layer=(page:Page)=>page.evaluate(()=>(window as unknown as {dataLayer:Record<string,unknown>[]}).dataLayer);

test('first visit and refusal make no Google request and preserve an existing data layer',async({page})=>{
 const requests=await setup(page);await page.addInitScript(()=>{(window as unknown as {dataLayer:unknown[]}).dataLayer=[{event:'existing_event'}];});
 await page.goto('/es/');await expect(page.locator('#consent-modal')).toBeVisible();await expect(page.locator('body')).toHaveAttribute('data-gtm','GTM-WDLCXMQF');expect(requests).toEqual([]);
 const data=await layer(page);expect(data.some(e=>e.event==='existing_event')).toBe(true);expect(data.find(e=>e[0]==='consent'&&e[1]==='default')?.[2]).toEqual({analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
 await page.locator('[data-consent=reject]').click();await page.reload();await expect(page.locator('#consent-modal')).not.toBeVisible();expect(requests).toEqual([]);
});
test('analytics consent loads the GTM container once and exposes musical clicks to GTM',async({page})=>{
 const requests=await setup(page);await page.route('https://open.spotify.com/embed/**',r=>r.fulfill({contentType:'text/html',body:'<html>Music player</html>'}));
 await page.goto('/es/');await choose(page,true,false);await expect.poll(()=>requests.length).toBe(1);expect(requests[0]).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-WDLCXMQF');
 await expect(page.locator('script[src*="/gtm.js?"]')).toHaveAttribute('async','');const data=await layer(page),start=data.findIndex(e=>e.event==='gtm.js'),state=data.findIndex(e=>e.event==='site_consent_update'&&e.analytics_storage==='granted');expect(state).toBeLessThan(start);expect(typeof data[start]['gtm.start']).toBe('number');
 expect(data[state]).toMatchObject({analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
 await choose(page,true,false);expect(requests).toHaveLength(1);
 await page.locator('.footer-social .platform').click();await page.locator('#music-modal [data-listening-panel=nathalie] [data-music-service=spotify]').click();
 expect((await layer(page)).filter(e=>e.event==='music_platform_click')).toEqual([expect.objectContaining({platform:'Spotify',language:'es',section:'footer'})]);
});
test('GTM takes precedence over a legacy GA ID and remembered consent loads it on translated privacy pages',async({page})=>{
 const requests=await setup(page);await page.route('**/en/',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace(/data-ga(?:="")?(?=[ >])/,'data-ga="G-TEST123"')});});
 await page.goto('/en/');await choose(page,true,true);await expect.poll(()=>requests.length).toBe(1);expect(requests.every(url=>url.includes('/gtm.js?'))).toBe(true);expect((await layer(page)).some(e=>e[0]==='config'&&e[1]==='G-TEST123')).toBe(false);
 await page.goto('/fr/privacy/');await expect(page.locator('#consent-modal')).not.toBeVisible();await expect.poll(()=>requests.length).toBe(2);await expect(page.locator('body')).toHaveAttribute('data-gtm','GTM-WDLCXMQF');await expect(page.locator('main')).toContainText('Google Tag Manager');
});
test('withdrawing advertising preserves audience consent and clears only advertising cookies',async({page,context})=>{
 const requests=await setup(page);await page.goto('/es/');await choose(page,true,true);await expect.poll(()=>requests.length).toBe(1);
 await context.addCookies([{name:'_ga',value:'keep-audience',url:page.url()},{name:'_gcl_au',value:'remove-ad',url:page.url()},{name:'_fbp',value:'remove-meta',url:page.url()}]);
 const reload=page.waitForEvent('load');await choose(page,true,false);await reload;await expect.poll(()=>requests.length).toBe(2);
 const cookies=await context.cookies();expect(cookies.find(c=>c.name==='_ga')?.value).toBe('keep-audience');expect(cookies.filter(c=>['_gcl_au','_fbp'].includes(c.name))).toEqual([]);
 const state=(await layer(page)).find(e=>e.event==='site_consent_update'&&e.analytics_storage==='granted');expect(state).toMatchObject({analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
});
test('withdrawing audience consent stops GTM after reload and removes analytics cookies',async({page,context})=>{
 const requests=await setup(page);await page.goto('/es/');await choose(page,true,false);await expect.poll(()=>requests.length).toBe(1);await context.addCookies([{name:'_ga',value:'remove-audience',url:page.url()},{name:'_gid',value:'remove-session',url:page.url()}]);
 const reload=page.waitForEvent('load');await page.locator('footer [data-preferences]').click();await page.locator('[data-consent=reject]').click();await reload;
 expect(requests).toHaveLength(1);expect((await context.cookies()).some(c=>['_ga','_gid'].includes(c.name))).toBe(false);await expect(page.locator('script[src*="/gtm.js?"]')).toHaveCount(0);
});
test('advertising alone does not activate audience tags; blocked storage still permits a session choice',async({page})=>{
 const requests=await setup(page);await page.addInitScript(()=>{Storage.prototype.getItem=()=>{throw Error('Storage blocked');};Storage.prototype.setItem=()=>{throw Error('Storage blocked');};});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/es/');await choose(page,false,true);expect(requests).toEqual([]);await choose(page,true,true);await expect.poll(()=>requests.length).toBe(1);await expect(page.locator('#consent-modal')).not.toBeVisible();expect(errors).toEqual([]);
});
