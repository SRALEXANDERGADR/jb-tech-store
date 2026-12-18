// Botón «atrás», conservar búsqueda y filtros, sin recargas ni peticiones de más.
import { abrirNavegador, BASE, clavePanel } from './comun.mjs'
const clave = clavePanel()
const nav = await abrirNavegador()
let bien = 0, total = 0
const ok = (n, v, d = '') => { total++; if (v) bien++; console.log(v ? 'PASA ' : 'FALLA', n, d) }
for (const w of [390, 1366]) {
  const ctx = await nav.newContext(w < 800 ? { viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: 768 } })
  const p = await ctx.newPage(); const err = []; let cargas = 0, rpc = 0
  p.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 200)) }); p.on('pageerror', (e) => err.push(String(e)))
  p.on('load', () => cargas++); p.on('request', (r) => { if (r.url().includes('_server')) rpc++ })
  const abiertas = () => p.locator('.layer[data-state="open"]').count()
  const espera = (ms = 450) => p.waitForTimeout(ms)
  const atras = async () => { await p.evaluate(() => history.back()); await espera(500) }
  await p.goto('about:blank'); await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await espera(700)
  // Filtro + más productos + bajar
  await p.locator('.store .toolbar-sort select').selectOption('price-asc'); await espera(200)
  await p.locator('.store .more .btn').click(); await espera(400)
  await p.locator('.store .grid .pcard').nth(14).scrollIntoViewIfNeeded(); await espera(300)
  const y = await p.evaluate(() => scrollY); cargas = 0; rpc = 0
  await p.locator('.store .grid .pcard .pcard-name, .store .grid .pcard h3').nth(14).click(); await espera()
  ok(`[${w}] se abre la ficha`, (await abiertas()) === 1)
  await p.locator('.pd-gallery button.gal-slide, .pd-gallery .gal-slide').first().click(); await espera()
  const conVisor = await abiertas()
  ok(`[${w}] se amplía la foto encima`, conVisor === 2, String(conVisor))
  await atras(); ok(`[${w}] atrás cierra solo la foto`, (await abiertas()) === 1)
  await atras(); ok(`[${w}] atrás cierra la ficha`, (await abiertas()) === 0)
  const y2 = await p.evaluate(() => scrollY)
  ok(`[${w}] el catálogo queda en el mismo punto`, Math.abs(y2 - y) <= 2, `${y} / ${y2}`)
  ok(`[${w}] sigue en la tienda sin recargar ni pedir datos`, p.url() === BASE + '/' && cargas === 0 && rpc === 0, `${p.url()} ${cargas} ${rpc}`)
  // Cerrar con la X limpia su marca
  const largo = async () => p.evaluate(() => history.state?.jbCapas ?? 0)
  await p.evaluate(() => document.querySelector('.store .hdr-cart').click()); await espera(); await p.keyboard.press('Escape'); await espera(500)
  ok(`[${w}] cerrar con Escape quita la marca del historial`, (await largo()) === 0 && Math.abs((await p.evaluate(() => scrollY)) - y) <= 2)
  // Carrito a pedido y atrás
  await p.locator('.store .grid .pcard .btn-primary').first().click(); await espera(300)
  await p.evaluate(() => document.querySelector('.store .hdr-cart').click()); await espera()
  await p.getByRole('button', { name: 'Hacer el pedido' }).click(); await espera(600)
  ok(`[${w}] del carrito al pedido queda una sola ventana`, (await abiertas()) === 1 && (await largo()) === 1)
  await p.locator('.checkout-edit').click(); await espera(600)
  ok(`[${w}] «Editar» vuelve al carrito`, (await p.locator('.cart-line').count()) === 1 && (await largo()) === 1)
  await p.locator('.cart-remove').first().click(); await espera(400)
  await p.getByRole('button', { name: 'Deshacer' }).click(); await espera(400)
  ok(`[${w}] «Deshacer» devuelve el producto`, (await p.locator('.cart-line').count()) === 1)
  await atras(); ok(`[${w}] atrás cierra el carrito`, (await abiertas()) === 0)
  // Ir a políticas y volver: se conserva el orden y lo que había abierto
  await p.evaluate(() => scrollTo(0, 2400)); await espera(300); const y3 = await p.evaluate(() => scrollY)
  await p.evaluate(() => document.querySelector('.ftr-links a[href^="/politicas"]').click()); await p.waitForURL('**/politicas*'); await espera(700)
  await p.goBack(); await espera(1200)
  const orden = await p.locator('.store .toolbar-sort select').inputValue(); const n = await p.locator('.store .grid .pcard').count()
  ok(`[${w}] al volver de Políticas sigue el orden, los productos abiertos y el punto`, orden === 'price-asc' && n > 12 && Math.abs((await p.evaluate(() => scrollY)) - y3) < 60, `${orden} ${n} ${y3}/${await p.evaluate(() => scrollY)}`)
  await p.reload({ waitUntil: 'networkidle' }); await espera(700)
  ok(`[${w}] al recargar también`, (await p.locator('.store .toolbar-sort select').inputValue()) === 'price-asc')
  // Enlace dentro del menú
  if (w < 800) {
    await p.evaluate(() => scrollTo(0, 0)); await p.locator('.hdr-menu, [aria-label="Abrir el menú"]').first().click(); await espera()
    await p.locator('.layer a[href="#contacto"]').first().click(); await espera(1200)
    ok(`[${w}] un enlace del menú lleva a su sección`, await p.evaluate(() => { const r = document.getElementById('contacto').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 }) && (await abiertas()) === 0, await p.evaluate(() => location.href + ' ' + JSON.stringify(history.state)))
  }
  // Panel
  await p.goto(BASE + '/admin', { waitUntil: 'networkidle' }); await espera(600)
  await p.fill('input[type="password"]', clave); await p.click('button:has-text("Entrar")'); await p.waitForSelector('.adm-main'); await espera(700)
  const nvg = w < 800 ? '.adm-bottom' : '.adm-side'
  await p.locator(`${nvg} button:has-text("Pedidos")`).click(); await espera(500)
  await p.locator(`${nvg} button:has-text("Productos")`).click(); await espera(500)
  ok(`[${w}] panel: la dirección sigue a la sección`, p.url().endsWith('tab=catalogo'), p.url())
  await p.locator('.adm-product button:has-text("Editar"), .adm-table button:has-text("Editar")').first().click(); await espera()
  await atras(); ok(`[${w}] panel: atrás cierra un formulario sin cambios`, (await abiertas()) === 0)
  await p.locator('.adm-product button:has-text("Editar"), .adm-table button:has-text("Editar")').first().click(); await espera()
  await p.locator('.adm-form input.input').first().fill('Nombre cambiado'); await espera(200)
  await atras(); ok(`[${w}] panel: con cambios pregunta antes de salir`, (await p.locator('.layer-confirm[data-state="open"], .confirm').count()) >= 1 && (await abiertas()) === 2, String(await abiertas()))
  await p.getByRole('button', { name: 'Seguir aquí' }).click(); await espera(500)
  ok(`[${w}] panel: «Seguir aquí» conserva lo escrito`, (await p.locator('.adm-form input.input').first().inputValue()) === 'Nombre cambiado')
  await atras(); await p.getByRole('button', { name: 'Salir sin guardar' }).click(); await espera(700)
  ok(`[${w}] panel: «Salir sin guardar» cierra`, (await abiertas()) === 0 && (await largo()) === 0)
  await atras(); ok(`[${w}] panel: atrás desde una sección vuelve a Inicio`, /\/admin$/.test(p.url()) && (await p.locator('.adm-attention').count()) === 1, p.url())
  ok(`[${w}] sin errores en la consola`, err.length === 0, err.slice(0, 3).join(' | '))
  await ctx.close()
}
await nav.close(); console.log(`${bien} de ${total}`)
