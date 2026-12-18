// Pruebas funcionales de la tienda nueva en la prueba local (datos ficticios; WhatsApp no se abre).
import { abrirNavegador, BASE } from './comun.mjs'
const navegador = await abrirNavegador()
const resultados = []
const ok = (nombre, pasa, detalle = '') => { resultados.push(pasa); console.log(pasa ? 'PASA ' : 'FALLA', nombre, detalle) }
for (const [tam, opciones] of Object.entries({ movil: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, pc: { viewport: { width: 1366, height: 768 } } })) {
  const ctx = await navegador.newContext({ ...opciones, locale: 'es-DO' })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await ctx.newPage()
  const errores = []
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 160)) })
  page.on('pageerror', (e) => errores.push('pageerror ' + String(e).slice(0, 160)))
  await page.addInitScript(() => { window.__abiertos = []; window.open = (u) => { window.__abiertos.push(String(u)); return null } })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
  const total = async () => Number((await page.locator('.store .toolbar-count strong').innerText()).trim())
  const todos = await total()

  // Menú en los dos tamaños, con sus opciones y sin enlaces al panel: ahí solo se entra escribiendo /admin
  await page.locator('.hdr-menu').click(); await page.waitForTimeout(500)
  const opcionesMenu = (await page.locator('.st-menu li').allInnerTexts()).map((x) => x.trim())
  ok(`[${tam}] el menú abre con todas sus opciones`, ['Teléfonos', 'Todo el catálogo', 'Ofertas', 'Mis pedidos', 'Cómo comprar', 'Preguntas frecuentes', 'Contacto', 'Políticas', 'Términos y condiciones', 'Compartir la tienda'].every((x) => opcionesMenu.includes(x)), `${opcionesMenu.length} opciones`)
  ok(`[${tam}] la tienda no enseña ninguna entrada al panel`, await page.evaluate(() => !document.querySelector('a[href*="/admin"]') && !/panel administrativo/i.test(document.body.innerText)))
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)

  // Categorías
  await page.locator('.store .cat-chips .chip', { hasText: 'Teléfonos' }).click(); await page.waitForTimeout(300)
  const tel = await total(); const tarjetas = await page.locator('.store .grid .pcard').count()
  ok(`[${tam}] filtro por categoría`, tel > 0 && tel < todos && tarjetas === Math.min(tel, 12), `${tel} de ${todos}`)
  await page.locator('.store .cat-chips .chip', { hasText: 'Todos' }).click(); await page.waitForTimeout(300)

  // Solo ofertas
  await page.locator('.offers-all').click(); await page.waitForTimeout(900)
  const ofertas = await total()
  ok(`[${tam}] «Ver todas las ofertas» filtra de verdad`, ofertas < todos && (await page.locator('.store .grid .pcard:not(:has(.offer-tag))').count()) === 0, `${ofertas} de ${todos}`)
  await page.locator('.store .applied-clear').click(); await page.waitForTimeout(300)
  // Apariencia
  const fondo = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  const claro = await fondo(); await page.locator('.ftr-tema input[value="oscuro"]').check({ force: true }); await page.waitForTimeout(500); const oscuro = await fondo()
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(400)
  ok(`[${tam}] el modo oscuro se aplica y se recuerda`, claro !== oscuro && (await fondo()) === oscuro, `${claro} / ${oscuro}`)
  await page.emulateMedia({ colorScheme: 'light' }); await page.locator('.ftr-tema input[value="aparato"]').check({ force: true }); await page.waitForTimeout(400); const a1 = await fondo()
  await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(300); const a2 = await fondo()
  ok(`[${tam}] «Automático» sigue al aparato`, a1 === claro && a2 === oscuro)
  await page.emulateMedia({ colorScheme: null }); await page.locator('.ftr-tema input[value="claro"]').check({ force: true }); await page.waitForTimeout(300)

  // Orden por precio
  await page.locator('.store .toolbar-sort select').selectOption('price-asc'); await page.waitForTimeout(300)
  const precios = (await page.locator('.store .grid .pcard .price-now').allInnerTexts()).map((t) => Number(t.replace(/[^0-9]/g, '')))
  ok(`[${tam}] orden de menor a mayor`, precios.every((p, i) => i === 0 || p >= precios[i - 1]), precios.slice(0, 5).join(' '))
  await page.locator('.store .toolbar-sort select').selectOption('recommended')

  // Ver más
  const antes = await page.locator('.store .grid .pcard').count()
  await page.locator('.store .more .btn').click(); await page.waitForTimeout(400)
  ok(`[${tam}] «Ver más productos» carga otra tanda`, (await page.locator('.store .grid .pcard').count()) > antes)

  // Filtros: solo disponibles
  await page.locator('.store .toolbar-filter').click(); await page.waitForTimeout(500)
  await page.locator('.st-filters input[type="checkbox"]').first().check(); await page.waitForTimeout(200)
  await page.locator('.layer[data-state="open"] .layer-foot .btn').first().click(); await page.waitForTimeout(500)
  const disponibles = await total()
  ok(`[${tam}] filtro «solo disponibles»`, disponibles < todos && (await page.locator('.store .grid .pcard.is-out').count()) === 0, `${disponibles} de ${todos}`)
  await page.locator('.store .applied-clear').click(); await page.waitForTimeout(300)
  ok(`[${tam}] «Borrar todo» quita los filtros`, (await total()) === todos)

  // Ficha con opciones: cambia el precio y respeta el máximo
  await page.goto(BASE + '/p/28', { waitUntil: 'networkidle' }); await page.waitForTimeout(900)
  const precio1 = await page.locator('.pd-price .price-now').innerText()
  await page.locator('.pd-variants button', { hasText: 'Rosado' }).click(); await page.waitForTimeout(300)
  const precio2 = await page.locator('.pd-price .price-now').innerText()
  ok(`[${tam}] la opción cambia el precio`, precio1 !== precio2, `${precio1} / ${precio2}`)
  const agotada = (await page.locator('a.pd-add').count()) === 1
  if (agotada) ok(`[${tam}] una opción agotada no se puede agregar`, (await page.locator('.pd-buybar-total').innerText()).includes('Agotado') && (await page.locator('a.pd-add').getAttribute('href')).startsWith('https://wa.me/'))
  await page.locator('.pd-variants button:not(.out)').first().click(); await page.waitForTimeout(300)
  const mas = page.locator('.pd-qty .stepper button').last()
  for (let i = 0; i < 12; i++) { if (await mas.isDisabled()) break; await mas.click() }
  const cantidad = Number(await page.locator('.pd-qty .stepper input').inputValue())
  ok(`[${tam}] la cantidad no pasa de lo disponible`, await mas.isDisabled(), `tope ${cantidad}`)
  await page.locator('.pd-add').click(); await page.waitForTimeout(500)
  const contador = await page.locator('.pd-bar-cart .count-dot').innerText().catch(() => '')
  ok(`[${tam}] agrega al carrito desde la ficha`, Number(contador) === cantidad, `carrito ${contador}`)

  // Escape cierra la ficha y devuelve el foco
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  ok(`[${tam}] Escape cierra la ficha`, (await page.locator('.layer[data-state="open"]').count()) === 0)

  // Compartir un artículo copia el enlace (sin menú del sistema en esta prueba)
  await page.evaluate(() => { try { delete Navigator.prototype.share } catch {} })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(500)
  await page.evaluate(() => { try { delete Navigator.prototype.share } catch {} })
  await page.evaluate(() => document.getElementById('tienda').scrollIntoView()); await page.waitForTimeout(300)
  await page.locator('.store .grid .pcard-share').first().click(); await page.waitForTimeout(600)
  const copiado = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
  ok(`[${tam}] compartir copia el enlace del artículo`, /\/p\/\d+$/.test(copiado), copiado.replace(BASE, ''))

  // Carrito guardado al recargar
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
  await page.locator('.store .hdr-cart').click(); await page.waitForTimeout(600)
  ok(`[${tam}] el carrito se conserva al recargar`, (await page.locator('.cart-line').count()) === 1)

  // Pedido simulado, WhatsApp (solo la dirección) y cancelación desde «Mis pedidos»
  await page.getByRole('button', { name: 'Hacer el pedido' }).click(); await page.waitForTimeout(600)
  await page.locator('button[form="checkout-form"]').click(); await page.waitForTimeout(200)
  ok(`[${tam}] los campos vacíos se avisan en español`, (await page.locator('.checkout-form .field-error').count()) === 3 && await page.evaluate(() => document.activeElement.id) === 'co-name')
  await page.fill('#co-name', 'Cliente de Prueba'); await page.locator('.checkout-edit').click(); await page.waitForTimeout(600); await page.getByRole('button', { name: 'Hacer el pedido' }).click(); await page.waitForTimeout(600)
  ok(`[${tam}] lo escrito se conserva al volver del carrito`, (await page.inputValue('#co-name')) === 'Cliente de Prueba')
  await page.fill('#co-name', 'Cliente de Prueba'); await page.fill('#co-phone', '8095550199'); await page.fill('#co-address', 'Calle Ficticia 45')
  await page.locator('button[form="checkout-form"]').click(); await page.waitForTimeout(2500)
  const numero = await page.locator('.od-number').innerText().catch(() => '')
  ok(`[${tam}] el pedido simulado se crea`, /^PED-/.test(numero), numero)
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click(); await page.waitForTimeout(300)
  const wa = await page.evaluate(() => window.__abiertos.at(-1) || '')
  ok(`[${tam}] el enlace de WhatsApp lleva el pedido`, wa.startsWith('https://wa.me/18095550123?text=') && decodeURIComponent(wa).includes(numero))
  await page.getByRole('button', { name: 'Ver cómo va mi pedido' }).click(); await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Cancelar pedido' }).first().click(); await page.waitForTimeout(500)
  const dialogo = await page.locator('.confirm').count()
  ok(`[${tam}] cancelar pide confirmación`, dialogo === 1)
  await page.locator('.layer-confirm .confirm-actions .btn').first().click(); await page.waitForTimeout(2200)
  const estado = await page.locator('.mo-order').first().innerText()
  ok(`[${tam}] el pedido queda cancelado`, /Cancelado/i.test(estado))
  ok(`[${tam}] sin errores en la consola`, errores.length === 0, errores.slice(0, 3).join(' | '))
  await ctx.close()
}
await navegador.close()
console.log(`\n${resultados.filter(Boolean).length} de ${resultados.length} comprobaciones pasaron`)
