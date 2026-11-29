import {test,expect} from '@playwright/test';
const endpoint='https://formspree.io/f/xrpqvwpg';
test.beforeEach(async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/nath-ai/health',route=>route.fulfill({json:{available:true,version:'3.6.0'}}));
});
for(const lang of ['es','en','de','fr','it','sv','hu','hr','ru','zh-TW','ja']){
 test(`${lang} offers a localized contact form and no management mail links`,async({page})=>{
  await page.goto(`/${lang}/#contact`);
  const form=page.locator('#contact-form');
  await expect(form).toHaveAttribute('action',endpoint);await expect(form).toHaveAttribute('method','POST');
  await expect(form.locator('[name=language]')).toHaveValue(lang);
  await expect(form.locator('input:visible')).toHaveCount(4);
  await expect(form.locator('[name=email]')).toHaveAttribute('type','email');
  await expect(form.locator('[name=message]')).toHaveAttribute('required','');
  await expect(page.locator('footer a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.locator('footer')).not.toContainText('Opera Connection');
  if(!['es','en'].includes(lang))await expect(form.locator('label').first()).not.toHaveText(/Full name|Nombre y apellidos/);
 });
}
test('contact validates, sends the visitor fields once and confirms success',async({page})=>{
 let calls=0,body='';let release!:()=>void;
 await page.route(endpoint,async route=>{
  calls++;body=route.request().postData()!;
  expect(route.request().method()).toBe('POST');expect(route.request().headers().accept).toBe('application/json');
  await new Promise<void>(resolve=>{release=resolve;});
  await route.fulfill({json:{ok:true}});
 });
 await page.setViewportSize({width:390,height:844});await page.goto('/es/#contact');
 const form=page.locator('#contact-form'),button=form.locator('[type=submit]');
 await button.click();expect(calls).toBe(0);
 await form.locator('[name=name]').fill('Prueba del formulario');await form.locator('[name=email]').fill('test@example.com');
 await form.locator('[name=subject]').fill('Propuesta de concierto');await form.locator('[name=message]').fill('Mensaje de prueba interceptado. No se envía ningún correo real.');
 await button.click();expect(calls).toBe(0);
 await form.locator('[name=consent]').check();await button.click();
 await expect(button).toBeDisabled();await expect(form.locator('[name=message]')).toBeDisabled();
 await expect.poll(()=>calls).toBe(1);
 expect(body).toContain('test@example.com');expect(body).toContain('Propuesta de concierto');expect(body).toContain('Contacto');expect(body).toContain('language');expect(body).toContain('/es/');
 release();await expect(form.locator('[data-contact-status]')).toContainText('se ha enviado');
 await expect(form.locator('[name=email]')).toHaveValue('');await expect(form.locator('[name=consent]')).not.toBeChecked();await expect(button).toBeEnabled();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('a delivery error preserves the message and permits an explicit retry',async({page})=>{
 let calls=0;
 await page.route(endpoint,route=>{calls++;return route.fulfill({status:calls===1?429:200,json:calls===1?{error:'rate limit'}:{ok:true}});});
 await page.goto('/fr/#contact');const form=page.locator('#contact-form');
 await form.locator('[name=name]').fill('Test');await form.locator('[name=email]').fill('test@example.com');await form.locator('[name=subject]').fill('Presse');await form.locator('[name=message]').fill('Une demande à conserver.');await form.locator('[name=consent]').check();await form.locator('[type=submit]').click();
 await expect(form.locator('[data-contact-status]')).toContainText('n’a pas pu être confirmé');await expect(form.locator('[name=message]')).toHaveValue('Une demande à conserver.');
 await form.locator('[type=submit]').click();await expect(form.locator('[data-contact-status]')).toContainText('a été envoyé');expect(calls).toBe(2);
});
test('Nath AI sends an editable conversation only after a separate visitor submission',async({page})=>{
 let submissions=0,body='';
 await page.route(endpoint,route=>{submissions++;body=route.request().postData()!;return route.fulfill({json:{ok:true}});});
 await page.route('**/api/nath-ai/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith('/health'))return route.fulfill({json:{available:true,version:'3.6.0'}});
  if(path.endsWith('/identity'))return route.fulfill({json:{clientCode:'nathalie',version:'3.6.0',identity:'fixture'}});
  if(path.endsWith('/chat'))return route.fulfill({json:{clientCode:'nathalie',version:'3.6.0',language:'fr',reply:'Pour votre projet, vous pouvez écrire à notre équipe.',model:'fixture'}});
  return route.fulfill({json:{conversation:{status:'ai'},messages:[]}});
 });
 await page.setViewportSize({width:390,height:844});await page.goto('/fr/');await page.locator('[data-olivia-open]').click();
 await page.locator('[data-olivia-consent]').check();await page.locator('#olivia-message').fill('Un concert à Paris ?');await page.locator('[data-olivia-form] [type=submit]').click();
 await expect(page.locator('[data-role=assistant]').last()).toContainText('notre équipe');expect(submissions).toBe(0);
 await page.locator('[data-olivia-contact-open]').click();
 const form=page.locator('#nath-ai-form');await expect(form).toBeVisible();
 await expect(page.locator('[data-olivia-messages]')).not.toBeVisible();await expect(page.locator('[data-olivia-reset]')).not.toBeVisible();
 expect(await form.locator('[name=message]').inputValue()).toContain('Vous: Un concert à Paris ?');
 expect(await form.locator('[name=message]').inputValue()).toContain('Nath AI: Pour votre projet');
 await expect(form.locator('[name=consent]')).not.toBeChecked();expect(submissions).toBe(0);
 await form.locator('[name=message]').fill('Je souhaite organiser un concert à Paris.');
 await form.locator('[name=name]').fill('Test');await form.locator('[name=email]').fill('test@example.com');
 await page.locator('[data-olivia-contact-back]').click();await expect(page.locator('[data-role=user]')).toHaveText('Un concert à Paris ?');
 await page.locator('[data-olivia-contact-open]').click();await expect(form.locator('[name=message]')).toHaveValue('Je souhaite organiser un concert à Paris.');
 await form.locator('[name=consent]').check();await form.locator('[type=submit]').click();await expect(form.locator('[data-contact-status]')).toContainText('a été envoyé');
 expect(submissions).toBe(1);expect(body).toContain('Nath AI');expect(body).toContain('organiser un concert');expect(body).not.toContain('Pour votre projet');
 await page.locator('[data-olivia-contact-back]').click();await expect(page.locator('[data-role=user]')).toHaveText('Un concert à Paris ?');
});
