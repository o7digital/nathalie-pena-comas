import {test,expect} from '@playwright/test';
import official from '../cms/schedule-official-2026-11-08.json' with {type:'json'};
test.use({javaScriptEnabled:false,storageState:{cookies:[],origins:[]}});

for(const lang of ['es','en'] as const)for(const width of [390,1440]){
 test(`${lang} official agenda follows the hero and works without JavaScript at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:950});await page.goto(`/${lang}/`);
  const order=await page.locator('main>section').evaluateAll(rows=>rows.slice(0,3).map(row=>row.id));
  expect(order).toEqual(['home','schedule','about']);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const upcoming=official.events.filter(row=>row.date>=today).sort((a,b)=>a.date.localeCompare(b.date));
  const agenda=page.locator('#schedule'),rows=agenda.locator('.concert');
  expect(await rows.evaluateAll(items=>items.map(row=>row.getAttribute('data-concert-date')))).toEqual(upcoming.map(row=>row.date));
  await expect(agenda.locator('>.concert-list>.concert')).toHaveCount(Math.min(4,upcoming.length));
  const past=official.events.filter(row=>row.date<today).sort((a,b)=>b.date.localeCompare(a.date));
  const archive=agenda.locator('[data-official-links="concerts"]');
  expect(await archive.locator('li time').evaluateAll(times=>times.map(time=>time.getAttribute('datetime')))).toEqual(past.map(row=>row.date));
  await expect(archive.locator('li>span')).toHaveCount(past.filter(row=>!row.url).length);
  if(upcoming.length>4){
   const more=agenda.locator('.concert-more');await expect(more).not.toHaveAttribute('open','');await more.locator('summary').click();await expect(more).toHaveAttribute('open','');
   await expect(rows.filter({visible:true})).toHaveCount(upcoming.length);
   if(today<='2026-12-20')await expect(agenda.locator('[data-concert-date="2026-12-20"] .concert-ticket-note')).toContainText(lang==='es'?'Entrada libre':'Free admission');
   await expect(agenda.locator('[data-concert-date="2026-12-20"] .concert-tickets a')).toHaveCount(0);
   if(today<='2027-04-07')await expect(agenda.locator('[data-concert-date="2027-04-07"] .concert-tickets a')).toHaveAttribute('href','https://www.tuboleta.com.do/nathaliepe%C3%B1a-comas');
   await more.locator('summary').click();await expect(more).not.toHaveAttribute('open','');
  }
  const booked=upcoming.find(row=>row.url&&row.ticket_status==='available');
  if(booked)await expect(agenda.locator('.concert-tickets a').first()).toHaveAttribute('href',booked.url);
  else await expect(agenda.locator('.concert-tickets a')).toHaveCount(0);
  const spotlight=agenda.locator('.concert-spotlight');
  if(today<='2027-04-07'){
   await expect(spotlight).toBeVisible();
   await expect(spotlight).toContainText('Quinto Elemento: Tierra');
   await expect(spotlight).toContainText('20:30');
   await expect(spotlight.locator('.btn-gold')).toHaveAttribute('href','https://www.tuboleta.com.do/nathaliepe%C3%B1a-comas');
   await expect(page.locator('#site-header .booking-link')).toBeVisible();
   await expect(page.locator('#site-header .booking-link')).toHaveAttribute('href','https://www.tuboleta.com.do/nathaliepe%C3%B1a-comas');
  }else{
   await expect(spotlight).toHaveCount(0);
   await expect(page.locator('#site-header .booking-link')).toHaveCount(0);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await agenda.screenshot({path:`test-results/agenda-${lang}-${width}.png`});
 });
}

test.describe('open calendar',()=>{
 test.use({javaScriptEnabled:true,timezoneId:'Asia/Tokyo'});
 test('an open agenda moves the final concert at midnight in Mexico without a navigation',async({page})=>{
  const last=official.events.map(row=>row.date).sort().at(-1)!;
  const midnight=Date.parse(last+'T00:00:00-06:00')+86400000;
  test.skip(Date.now()>=midnight,'The historical fallback fixture no longer has upcoming events.');
  await page.clock.install({time:midnight-60000});
  await page.goto('/es/#schedule');
  const section=page.locator('#schedule');
  const history=section.locator('[data-official-links="concerts"]');
  await expect(section.locator('.concert')).toHaveCount(1);
  await history.evaluate(details=>details.setAttribute('open',''));
  await page.clock.fastForward(61000);
  await expect(section.locator('.concert')).toHaveCount(0);
  await expect(history.locator('li')).toHaveCount(official.events.length);
  await expect(history.locator('li time').first()).toHaveAttribute('datetime',last);
  await expect(history).toHaveAttribute('open','');
  await expect(section.locator('.concert-empty')).toBeVisible();
 });
});
