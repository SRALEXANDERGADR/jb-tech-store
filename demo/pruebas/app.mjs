// Fotos (almacén simulado), instalación de la app, notificaciones simuladas y
// teclado del teléfono. Solo contra la prueba local.
//   node demo/pruebas/app.mjs
import { abrirNavegador, BASE, clavePanel } from './comun.mjs'
const clave = clavePanel()
const browser = await abrirNavegador()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-DO' })
await ctx.grantPermissions(['notifications'], { origin: BASE })
const page = await ctx.newPage(); page.setDefaultTimeout(12000)
const errores = []
page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 250)) })
page.on('pageerror', (e) => errores.push('pageerror ' + e.message.slice(0, 250)))
page.on('response', (r) => { if (r.status() >= 400) errores.push(r.status() + ' ' + r.url().slice(0, 160)) })
let bien = 0, mal = 0
const ok = (texto, cond, extra = '') => { cond ? bien++ : mal++; console.log(cond ? 'PASA ' : 'FALLA', texto, extra) }
const espera = (ms) => page.waitForTimeout(ms)
const capa = () => page.locator('.layer[data-state="open"]').last()
const campo = (t) => capa().locator('label.field').filter({ hasText: t }).first().locator('input, select, textarea').first()
const ir = async (tab) => { await page.goto(`${BASE}/admin?tab=${tab}`, { waitUntil: 'networkidle' }); await page.waitForSelector('.adm-main'); await espera(500) }
const NOMBRE = `Prueba panel ${String(Date.now()).slice(-6)}`

await page.goto(BASE + '/admin', { waitUntil: 'networkidle' })
await page.fill('#adm-clave', clave); await page.click('button:has-text("Entrar")'); await page.waitForSelector('.adm-main')

// --- Fotos: una imagen grande (3000 × 4000), como la de un teléfono.
const foto = async (color) => Buffer.from(await page.evaluate(async (color) => {
  const c = document.createElement('canvas'); c.width = 3000; c.height = 4000
  const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 3000, 4000)
  for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${(i * 37) % 360} 70% 50%)`; g.fillRect((i * 733) % 3000, (i * 419) % 4000, 90, 90) }
  return c.toDataURL('image/jpeg', 0.95).split(',')[1]
}, color), 'base64')
const grande = await foto('#225'), otra = await foto('#522')
await ir('catalogo')
await page.locator('.adm-head button', { hasText: 'Nuevo producto' }).click(); await espera(500)
await campo('Nombre').fill(NOMBRE); await campo('Precio de venta').fill('900')
await capa().locator('.adm-upload-side input[type=file]').setInputFiles({ name: 'foto de prueba.jpg', mimeType: 'image/jpeg', buffer: grande })
await page.waitForFunction(() => [...document.querySelectorAll('.layer[data-state="open"] img')].some((i) => i.src.includes('/fotos/') && i.naturalWidth > 0), null, { timeout: 25000 })
const principal = await capa().locator('img[src*="/fotos/"]').first().getAttribute('src')
const r1 = await page.request.get(BASE + principal)
ok('la foto principal sube y se ve', r1.status() === 200, `${(grande.length / 1024).toFixed(0)} KB al elegirla, ${((await r1.body()).length / 1024).toFixed(0)} KB guardada`)
// Cada foto nueva lleva dos copias ligeras; si una foto vieja no las tiene, se manda la original.
const ligera = async (ruta, ancho) => { const r = await page.request.get(`${BASE}${ruta}?ancho=${ancho}`); const cuerpo = await r.body(); const lado = await page.evaluate(async (b64) => { const bm = await createImageBitmap(await (await fetch('data:image/webp;base64,' + b64)).blob()); return Math.max(bm.width, bm.height) }, cuerpo.toString('base64')); return { kb: Math.round(cuerpo.length / 1024), lado, cache: r.headers()['cache-control'] } }
const limpia = principal.split('?')[0], original = Math.round((await (await page.request.get(BASE + limpia)).body()).length / 1024)
const chica = await ligera(limpia, 640), media = await ligera(limpia, 1280)
ok('la foto nueva trae sus dos copias ligeras', chica.lado === 640 && media.lado === 1280 && chica.kb < media.kb && media.kb < original && chica.cache.includes('immutable'), `${original} KB la original, ${media.kb} KB la de la ficha, ${chica.kb} KB la de la tarjeta`)
const svg = await page.request.post(BASE + '/api/upload', { multipart: { file: { name: 'dibujo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') } } })
ok('el servidor solo acepta fotos, no dibujos SVG', !svg.ok(), (await svg.json()).error)
// La de la opción se sube como se subían antes, sin copias.
await page.evaluate(() => { const poner = FormData.prototype.append; window.__poner = poner; FormData.prototype.append = function (n, ...v) { if (!n.startsWith('ancho-')) poner.call(this, n, ...v) } })
await capa().locator('button', { hasText: 'Agregar opción' }).click(); await espera(400)
await capa().locator('.adm-option-name input').first().fill('Rojo')
await capa().locator('.adm-option-thumb input[type=file]').first().setInputFiles({ name: 'rojo.jpg', mimeType: 'image/jpeg', buffer: otra })
await page.waitForFunction(() => { const i = document.querySelector('.layer[data-state="open"] .adm-option-thumb img'); return i && i.naturalWidth > 0 }, null, { timeout: 25000 })
ok('la foto de una opción sube y se ve', true)
const vieja = (await capa().locator('.adm-option-thumb img').first().getAttribute('src')).split('?')[0]
const antes = await ligera(vieja, 640)
ok('una foto sin copias se sigue viendo con la original', antes.lado === 1600 && antes.cache.includes('max-age=300'), `${antes.kb} KB`)
await page.evaluate(() => { FormData.prototype.append = window.__poner })
await capa().locator('.adm-upload-side input[type=file]').setInputFiles({ name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('no es una foto') }); await espera(1500)
const aviso = await page.evaluate(() => [...document.querySelectorAll('[role=alert], .toast, .notice-danger')].map((e) => e.textContent.trim()).filter(Boolean).join(' | '))
ok('un archivo que no es foto se rechaza con un aviso', aviso.length > 0, aviso.slice(0, 140))
await capa().locator('button[type=submit]').click()
await page.waitForFunction(() => [...document.querySelectorAll('.layer[data-state="open"] .layer-head h2')].some((h) => h.textContent.startsWith('Reponer')))
errores.length = 0
await ir('catalogo')
await page.locator('button', { hasText: 'Crear copias ligeras' }).click()
await page.waitForSelector('.notice-success')
const despues = await ligera(vieja, 640)
ok('el botón «Crear copias ligeras» arregla las fotos viejas sin tocar la original', despues.lado === 640 && despues.kb < antes.kb && Math.round((await (await page.request.get(BASE + vieja)).body()).length / 1024) === antes.kb, `de ${antes.kb} KB a ${despues.kb} KB`)
await ir('catalogo')
ok('el aviso de las copias ya no sale', await page.locator('button', { hasText: 'Crear copias ligeras' }).count() === 0)
await page.locator('.adm-search input').first().fill(NOMBRE); await espera(700)
ok('la foto sale en la lista del panel', await page.locator('.adm-product img').first().evaluate((i) => i.naturalWidth > 0 && i.src.includes('/fotos/')))
const tienda = await ctx.newPage(); await tienda.goto(BASE, { waitUntil: 'networkidle' })
await tienda.locator('.store .hero-search').click(); await tienda.waitForTimeout(600); await tienda.keyboard.type(NOMBRE); await tienda.waitForTimeout(500); await tienda.keyboard.press('Enter'); await tienda.waitForTimeout(1200)
const tarjeta = tienda.locator('.store .grid .pcard', { hasText: NOMBRE }).first(); await tarjeta.scrollIntoViewIfNeeded(); await tienda.waitForTimeout(800)
ok('la foto sale en la tienda', await tarjeta.locator('img').first().evaluate((i) => i.naturalWidth > 0 && i.src.includes('/fotos/')))
ok('la tarjeta descarga la copia ligera', await tarjeta.locator('img').first().evaluate((i) => i.currentSrc.endsWith('?ancho=640')))
await tarjeta.locator('.pcard-name a').click(); await tienda.waitForSelector('.pd-gallery img'); await tienda.waitForTimeout(900)
ok('la ficha descarga la mediana y la foto en grande la original', await tienda.locator('.pd-gallery img').first().evaluate((i) => i.currentSrc.endsWith('?ancho=1280') && i.naturalWidth > 0))
await tienda.locator('.pd-gallery button.gal-slide').first().click(); await tienda.waitForTimeout(900)
ok('al ampliar se ve la original', await tienda.locator('.viewer-slide img').first().evaluate((i) => !i.currentSrc.includes('ancho') && i.naturalWidth > 0))
await tienda.close()

// --- Instalación
const cdp = await ctx.newCDPSession(page)
for (const [donde, ruta] of [['panel', '/admin'], ['tienda', '/']]) {
  await page.goto(BASE + ruta, { waitUntil: 'networkidle' }); await espera(1200)
  const m = await cdp.send('Page.getAppManifest'), fallos = await cdp.send('Page.getInstallabilityErrors')
  ok(`${donde}: la ficha de instalación es válida`, m.errors.length === 0 && m.url.includes(ruta === '/' ? 'site.webmanifest' : 'admin.webmanifest'), JSON.parse(m.data).name)
  const lista = fallos.installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito')
  ok(`${donde}: el navegador no pone impedimentos para instalarla`, lista.length === 0, lista.join(', '))
}

// --- Notificaciones: se simula la llegada de un aviso, sin servicio externo.
await page.goto(BASE + '/admin', { waitUntil: 'networkidle' }); await espera(1500)
const versiones = []
cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => versiones.push(...e.registrations))
await cdp.send('ServiceWorker.enable'); await espera(800)
const reg = versiones.find((r) => r.scopeURL.endsWith('/admin'))
ok('el servicio de avisos queda registrado para el panel', Boolean(reg), reg?.scopeURL)
if (reg) {
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: reg.registrationId, data: JSON.stringify({ title: 'Pedido de prueba', body: 'Cliente de Prueba, RD$900', tag: 'prueba', url: '/admin?tab=pedidos' }) })
  await espera(1200)
  const n = await page.evaluate(async () => (await (await navigator.serviceWorker.getRegistration('/admin')).getNotifications()).map((x) => ({ titulo: x.title, cuerpo: x.body, va: x.data?.url, icono: x.icon })))
  ok('el aviso simulado se muestra con su título, texto y destino', n.length === 1 && n[0].titulo === 'Pedido de prueba' && n[0].va === '/admin?tab=pedidos', JSON.stringify(n))
}

// --- Teclado del teléfono: al abrirse, la pantalla útil baja a unos 480 px.
const t2 = await ctx.newPage(); await t2.goto(BASE, { waitUntil: 'networkidle' })
await t2.evaluate(() => document.getElementById('tienda').scrollIntoView()); await t2.waitForTimeout(500)
await t2.locator('.store .grid .pcard .btn-primary').nth(1).click(); await t2.waitForTimeout(400)
await t2.evaluate(() => document.querySelector('.store .hdr-cart').click()); await t2.waitForTimeout(700)
await t2.getByRole('button', { name: 'Hacer el pedido' }).click(); await t2.waitForTimeout(700)
const libre = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); const x = r.left + r.width / 2; return [r.top + 6, r.bottom - 6].every((y) => y > 0 && y < innerHeight && e.contains(document.elementFromPoint(x, y))) }, sel)
for (const id of ['co-name', 'co-phone', 'co-email', 'co-address']) {
  await t2.setViewportSize({ width: 390, height: 844 }); await t2.locator('#' + id).focus(); await t2.setViewportSize({ width: 390, height: 480 }); await t2.waitForTimeout(350)
  ok(`con el teclado abierto se ve entero el campo ${id}`, await libre(t2, '#' + id))
}
await t2.setViewportSize({ width: 390, height: 844 }); await t2.waitForTimeout(300)
await t2.locator('#co-address').focus()
await t2.evaluate(() => { const v = window.visualViewport; Object.defineProperty(v, 'height', { configurable: true, get: () => 480 }); v.dispatchEvent(new Event('resize')) }); await t2.waitForTimeout(400)
const abajo = await t2.evaluate(() => [document.querySelector('#co-address'), document.querySelector('button[form="checkout-form"]')].map((e) => Math.round(e.getBoundingClientRect().bottom)))
ok('con un teclado que tapa la página, el campo y «Enviar pedido» quedan encima', abajo.every((y) => y <= 480), abajo.join(' y ') + ' de 480')
await t2.close()

// --- Limpieza del producto de prueba
await ir('catalogo'); await page.locator('.adm-search input').first().fill(NOMBRE); await espera(500)
await page.locator('.adm-product button:has-text("Papelera")').first().click(); await espera(500)
await page.locator('.layer-confirm[data-state="open"] .confirm-actions .btn').first().click(); await espera(1500)
await ir('papelera')
await page.locator('.adm-trash-row', { hasText: NOMBRE }).first().locator('button', { hasText: 'Eliminar para siempre' }).click(); await espera(500)
await page.locator('.layer-confirm[data-state="open"] .confirm-actions .btn').first().click(); await espera(1800)
ok('el producto de prueba se elimina', await page.locator('.adm-trash-row', { hasText: NOMBRE }).count() === 0)
console.log(`\n${bien} de ${bien + mal}`, errores.length ? '\nAvisos: ' + [...new Set(errores)].join('\n  ') : 'sin errores de consola ni respuestas de error')
await browser.close()
