// Prueba funcional del panel nuevo contra la base ficticia. Crea datos de
// prueba, comprueba cada flujo y al final lo deja todo como estaba.
//   node demo/pruebas/panel.mjs <ancho: 390 | 1366>
import { abrirNavegador, BASE, clavePanel } from './comun.mjs'
const clave = clavePanel()
const ancho = Number(process.argv[2] || 390)
const movil = ancho < 1024
const browser = await abrirNavegador()
const ctx = await browser.newContext(movil ? { viewport: { width: ancho, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'es-DO' } : { viewport: { width: ancho, height: 768 }, locale: 'es-DO' })
const page = await ctx.newPage()
page.setDefaultTimeout(9000)
const errores = []
page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 300)) })
page.on('pageerror', (e) => errores.push('pageerror: ' + String(e.message).slice(0, 300)))
page.on('dialog', (d) => { errores.push('DIÁLOGO NATIVO: ' + d.message().slice(0, 120)); d.dismiss() })

const sello = String(Date.now()).slice(-6)
const PRODUCTO = `Prueba panel ${sello}`
const CLIENTE = `Cliente panel ${sello}`
const SOCIO = `Socio prueba ${sello}`
let bien = 0, mal = 0
const ok = (cond, texto, extra = '') => { if (cond) { bien += 1; console.log('  bien ·', texto) } else { mal += 1; console.log('  FALLO ·', texto, extra) } }
const paso = async (nombre, fn) => { console.log(nombre); try { await fn() } catch (e) { mal += 1; console.log('  FALLO (excepción) ·', String(e.message).split('\n').slice(0, 3).join(' | ')) ; await cerrarCapas() } }
const espera = (ms = 500) => page.waitForTimeout(ms)
const ir = async (tab) => {
  for (let i = 0; i < 4; i += 1) {
    try { await page.goto(`${BASE}/admin?tab=${tab}`, { waitUntil: 'networkidle', timeout: 20000 }); await page.waitForSelector('.adm-main'); await espera(500); return } catch (e) { console.log('  (reintento de carga: el servidor de prueba se estaba recargando)'); await espera(2500) }
  }
  throw new Error('No se pudo cargar ' + tab)
}
const capa = () => page.locator('.layer[data-state="open"]').last()
const campo = (texto) => capa().locator('label.field').filter({ hasText: texto }).first().locator('input, select, textarea').first()
const guardar = async () => { await capa().locator('button[type="submit"]').click(); await espera(300) }
const sinCapa = async () => { await page.waitForFunction(() => !document.querySelector('.layer[data-state="open"]'), null, { timeout: 12000 }); await espera(350) }
const confirmar = async () => { await page.locator('.layer-confirm[data-state="open"] .confirm-actions .btn').first().click(); await sinCapa() }
const cerrarCapas = async () => { for (let i = 0; i < 4; i += 1) { if (!(await page.locator('.layer[data-state="open"]').count())) break; await page.keyboard.press('Escape'); await espera(400) } }
const buscar = async (texto) => { await page.locator('.adm-search input').first().fill(texto); await espera(350) }
const numero = (texto) => Number(String(texto).replace(/[^0-9-]/g, ''))
const finanzas = async () => {
  await ir('finanzas')
  return page.evaluate(() => {
    const out = { 'Puedes retirar': document.querySelector('.adm-money-value')?.textContent }
    document.querySelectorAll('.adm-box').forEach((el) => { out[el.querySelector('h3').textContent] = el.querySelector('.adm-box-value').textContent }); out['Ganancia'] = document.querySelector('.adm-equation .is-result dd').textContent
    return out
  })
}

await page.goto(BASE + '/admin', { waitUntil: 'networkidle' })
await paso('Acceso', async () => {
  await page.fill('input[type="password"]', 'clave-equivocada')
  await page.click('button:has-text("Entrar")')
  await page.waitForSelector('.adm-login-error')
  ok(true, 'con una contraseña equivocada sale el error: ' + (await page.locator('.adm-login-error').innerText()).trim())
  await page.click('button[aria-label="Mostrar la contraseña"]')
  ok((await page.locator('#adm-clave').getAttribute('type')) === 'text', 'el botón de mostrar la contraseña funciona')
  await page.fill('#adm-clave', clave)
  await page.click('button:has-text("Entrar")')
  await page.waitForSelector('.adm-main', { timeout: 15000 })
  ok(true, 'entra con la contraseña de prueba')
})

let antes
await paso('Finanzas antes de la prueba', async () => { antes = await finanzas(); console.log('  ', JSON.stringify(antes)) })

await paso('Navegación', async () => {
  await ir('resumen')
  if (movil) {
    await page.locator('.adm-bottom button', { hasText: 'Pedidos' }).click(); await espera(400)
    ok(page.url().endsWith('/admin?tab=pedidos'), 'la barra de abajo cambia a Pedidos y la dirección queda con ?tab=pedidos')
    await page.locator('.adm-bottom button', { hasText: 'Más' }).click(); await espera(500)
    ok(await page.locator('.adm-more-list').isVisible(), 'se abre la hoja «Más»')
    await page.locator('.adm-more-item', { hasText: 'Textos' }).click(); await espera(500)
    ok(page.url().endsWith('/admin?tab=contenido') && await page.locator('.adm-textos, .adm-chips').first().isVisible(), 'desde «Más» se llega a Textos')
  } else {
    await page.locator('.adm-nav-item', { hasText: 'Pedidos' }).click(); await espera(400)
    ok(page.url().endsWith('/admin?tab=pedidos'), 'la barra lateral cambia a Pedidos y la dirección queda con ?tab=pedidos')
  }
  await ir('resumen')
  await page.locator('.adm-attn', { hasText: 'Te deben' }).click(); await espera(400)
  ok(page.url().endsWith('?tab=pedidos') && (await page.locator('.adm-chips .chip[aria-pressed="true"]').innerText()).includes('Sin pagar'), '«Te deben» lleva a Pedidos con el filtro «Sin pagar»')
  const todas = await page.locator('.adm-order').count(), rojas = await page.locator('.adm-order.is-unpaid').count()
  ok(todas > 0 && todas === rojas, `con ese filtro todos los pedidos van con borde rojo (${rojas} de ${todas})`)
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.adm-main')
  ok(await page.locator('.adm-head h1').innerText() === 'Pedidos', 'al recargar se queda en Pedidos')
})

await paso('Producto nuevo y «Reponer»', async () => {
  await ir('catalogo')
  await page.locator('.adm-head button', { hasText: 'Nuevo producto' }).click(); await espera(500)
  await campo('Nombre').fill(PRODUCTO)
  await campo('Precio de venta').fill('500')
  await guardar()
  await page.waitForFunction(() => [...document.querySelectorAll('.layer[data-state="open"] .layer-head h2')].some((h) => h.textContent.startsWith('Reponer')), null, { timeout: 12000 })
  ok(true, 'al guardar un producto nuevo se abre «Reponer»')
  await espera(400)
  await campo('Cantidad comprada').fill('3')
  await campo('Costo por unidad').fill('200')
  const total = await capa().locator('.adm-sum .is-total dd').innerText()
  ok(numero(total) === 600, 'el total de la compra es RD$600', total)
  await guardar(); await sinCapa()
  const aviso = await page.locator('.adm-notice').first().innerText()
  ok(aviso.includes('compra registrada por RD$600'), 'aviso de compra registrada', aviso)
  await buscar(PRODUCTO)
  const tarjeta = await page.locator(movil ? '.adm-product' : '.adm-table tbody tr').first().innerText()
  ok(tarjeta.includes(PRODUCTO) && /Quedan 3/.test(tarjeta), 'el producto sale con 3 unidades', tarjeta.replace(/\n/g, ' ').slice(0, 160))
  ok(/RD\$200/.test(tarjeta) && /60%/.test(tarjeta), 'muestra costo RD$200 y margen 60%')
})

await paso('Editar producto', async () => {
  await ir('catalogo'); await buscar(PRODUCTO)
  await page.locator(movil ? '.adm-product' : '.adm-table tbody tr').first().locator('button', { hasText: 'Editar' }).click(); await espera(500)
  await campo('Precio de venta').fill('550')
  await capa().locator('.chip', { hasText: '30 días' }).click()
  await guardar(); await sinCapa()
  const tarjeta = await page.locator(movil ? '.adm-product' : '.adm-table tbody tr').first().innerText()
  ok(/RD\$550/.test(tarjeta), 'el precio cambió a RD$550', tarjeta.replace(/\n/g, ' ').slice(0, 120))
})

await paso('Venta sin pagar, estado y pago', async () => {
  await ir('catalogo'); await buscar(PRODUCTO)
  await page.locator(movil ? '.adm-product button:has-text("Vender")' : '.adm-table tbody tr button[title="Vender"]').first().click(); await espera(500)
  ok(numero(await campo('Precio por unidad').inputValue()) === 550, 'la venta trae el precio del producto')
  await campo('Cliente').fill(CLIENTE)
  await campo('Teléfono').fill('8095550000')
  await campo('¿Ya te pagaron?').selectOption('Pendiente')
  await guardar(); await sinCapa()
  const aviso = await page.locator('.adm-notice').first().innerText()
  ok(/Venta .* registrada por RD\$550/.test(aviso), 'aviso de venta registrada', aviso)
  await ir('pedidos'); await buscar(CLIENTE)
  const pedido = page.locator('.adm-order').first()
  ok((await pedido.getAttribute('class')).includes('is-unpaid') && (await pedido.innerText()).includes('Sin pagar · debe RD$550'), 'el pedido sin pagar sale con borde rojo y «Sin pagar · debe RD$550»')
  ok((await pedido.innerText()).includes('Costó RD$200 cada una · ganancia RD$350'), 'muestra costo y ganancia de la línea')
  await pedido.locator('label', { hasText: '¿Está pagado?' }).locator('select').selectOption('Pagado'); await espera(1500)
  ok(!(await page.locator('.adm-order').first().getAttribute('class')).includes('is-unpaid'), 'al marcarlo «Pagado» se quita el rojo')
  await page.locator('.adm-order').first().locator('label', { hasText: 'Estado del pedido' }).locator('select').selectOption('Entregado'); await espera(1500)
  ok(await page.locator('.adm-order').first().locator('label', { hasText: 'Estado del pedido' }).locator('select').inputValue() === 'Entregado', 'el estado cambia a «Entregado»')
  const ahora = await finanzas()
  ok(numero(ahora.Ganancia) - numero(antes.Ganancia) === 350, 'la ganancia de Finanzas subió RD$350', `${antes.Ganancia} → ${ahora.Ganancia}`)
  ok(numero(ahora['Mercancía en existencia']) - numero(antes['Mercancía en existencia']) === 400, 'la mercancía en existencia subió RD$400 (2 unidades a RD$200)', `${antes['Mercancía en existencia']} → ${ahora['Mercancía en existencia']}`)
})

await paso('Editar pedido (descuento)', async () => {
  await ir('pedidos'); await buscar(CLIENTE)
  await page.locator('.adm-order').first().locator('button', { hasText: 'Editar' }).click(); await espera(500)
  await campo('Descuento').fill('50')
  const total = await capa().locator('.adm-sum .is-total dd').innerText()
  ok(numero(total) === 500, 'el nuevo total con descuento es RD$500', total)
  await guardar(); await sinCapa()
  ok((await page.locator('.adm-order').first().innerText()).includes('Descuento −RD$50'), 'el pedido muestra el descuento')
  await page.locator('.adm-order').first().locator('button', { hasText: 'Editar' }).click(); await espera(500)
  await campo('Descuento').fill('0'); await guardar(); await sinCapa()
})

await paso('Gasto: registrar y borrar', async () => {
  await ir('finanzas')
  await page.locator('.adm-head button', { hasText: 'Registrar gasto' }).click(); await espera(500)
  await campo('Descripción').fill(`Gasto prueba ${sello}`)
  await campo('Monto').fill('100')
  await guardar(); await sinCapa()
  await page.locator('.adm-seg button', { hasText: 'Gastos' }).click(); await espera(300)
  const fila = page.locator('.adm-expense', { hasText: `Gasto prueba ${sello}` })
  ok(await fila.count() === 1 && (await fila.innerText()).includes('RD$100'), 'el gasto aparece en la lista con RD$100')
  await fila.locator('button').click(); await espera(500)
  ok(await page.locator('.layer-confirm .btn-danger').count() === 1, 'borrar un gasto pide confirmación en rojo')
  await confirmar()
  await page.locator('.adm-seg button', { hasText: 'Gastos' }).click(); await espera(300)
  ok(await page.locator('.adm-expense', { hasText: `Gasto prueba ${sello}` }).count() === 0, 'el gasto se borró')
})

await paso('Retiro mayor que lo disponible', async () => {
  await ir('finanzas')
  await page.locator('.adm-head button', { hasText: 'Registrar gasto' }).click(); await espera(500)
  await capa().locator('.adm-choice', { hasText: 'Gasto o retiro personal' }).click()
  await campo('Descripción').fill('Retiro imposible')
  await campo('Monto').fill('99999999')
  await espera(300)
  ok(await capa().locator('button[type="submit"]').isDisabled() && (await capa().innerText()).includes('No te alcanza'), 'no deja guardar y dice cuánto falta')
  await capa().locator('button', { hasText: 'Cancelar' }).click(); await sinCapa()
})

await paso('Socio: agregar y quitar', async () => {
  await ir('socios')
  await page.locator('.adm-head button', { hasText: 'Agregar socio' }).click(); await espera(500)
  await campo('Nombre').fill(SOCIO)
  await campo('Lo que invirtió').fill('1000')
  await guardar(); await sinCapa()
  const tarjeta = page.locator('.adm-partner', { hasText: SOCIO })
  ok(await tarjeta.count() === 1 && (await tarjeta.innerText()).includes('RD$1,000'), 'el socio aparece con su dinero (RD$1,000)')
  await tarjeta.locator('button', { hasText: 'Quitar socio' }).click(); await espera(500)
  await confirmar()
  ok(await page.locator('.adm-partner', { hasText: SOCIO }).count() === 0, 'el socio se quitó')
})

await paso('Textos: guardar un cambio', async () => {
  await ir('contenido')
  const eslogan = page.locator('.adm-content label.field', { hasText: 'Eslogan' }).locator('input')
  const original = await eslogan.inputValue()
  await eslogan.fill(original + ' (prueba)'); await espera(200)
  ok((await page.locator('.adm-savebar').innerText()).includes('Tienes cambios sin guardar'), 'avisa que hay cambios sin guardar')
  await page.locator('.adm-savebar button').click(); await espera(1800)
  await ir('contenido')
  ok(await page.locator('.adm-content label.field', { hasText: 'Eslogan' }).locator('input').inputValue() === original + ' (prueba)', 'el texto quedó guardado al recargar')
  await page.locator('.adm-content label.field', { hasText: 'Eslogan' }).locator('input').fill(original)
  await page.locator('.adm-savebar button').click(); await espera(1800)
  await ir('contenido')
  ok(await page.locator('.adm-content label.field', { hasText: 'Eslogan' }).locator('input').inputValue() === original, 'el texto original quedó restaurado')
})

await paso('Textos: enlace directo de Facebook', async () => {
  // Direcciones inventadas para la prueba: se leen, pero nunca se abren.
  const enTienda = async () => { const t = await ctx.newPage(); await t.goto(BASE + '/', { waitUntil: 'networkidle' }); const h = await t.evaluate(() => [...document.querySelectorAll('.contact-social a')].find((a) => /Facebook/.test(a.textContent))?.href ?? ''); await t.close(); return h }
  await ir('contenido')
  const caja = () => page.locator('.adm-content label.field', { hasText: 'Enlace de la página de Facebook' }).locator('input')
  const estado = () => page.locator('.adm-content-group:has(#adm-textos-contacto) .notice')
  const original = await caja().inputValue()
  ok((await estado().innerText()).includes('es un nombre, no un enlace') && await enTienda() === '', 'con solo el nombre, el panel avisa y la tienda no enseña un enlace equivocado')
  const casos = [['https://www.facebook.com/search/top?q=jb', ''], ['https://instagram.com/pagina.de.prueba', ''], ['https://facebook.com.otro-sitio.test/pagina', ''], ['https://www.facebook.com/share/p/1AbCdEfG/', ''], ['m.facebook.com/pagina.de.prueba?mibextid=abc', 'https://www.facebook.com/pagina.de.prueba'], ['https://www.facebook.com/profile.php?id=100000000000000&sk=about', 'https://www.facebook.com/profile.php?id=100000000000000'], ['https://www.facebook.com/share/1AbCdEfG/', 'https://www.facebook.com/share/1AbCdEfG'], ['@pagina.de.prueba', 'https://www.facebook.com/pagina.de.prueba']]
  const malos = []
  for (const [texto, espero] of casos) { await caja().fill(texto); await espera(80); const boton = page.locator('.adm-probar'); const sale = await boton.count() ? await boton.getAttribute('href') : ''; if (sale !== espero) malos.push(`${texto} dio ${sale || 'nada'}`) }
  ok(malos.length === 0, `reconoce los ${casos.length} tipos de dirección probados`, malos.join(' | '))
  await caja().fill('https://www.facebook.com/pagina.de.prueba/?ref=prueba'); await page.locator('.adm-savebar button').click(); await espera(1800)
  ok(await enTienda() === 'https://www.facebook.com/pagina.de.prueba', 'al guardar el enlace, la tienda lleva directo a esa página')
  await ir('contenido'); await caja().fill(original); await page.locator('.adm-savebar button').click(); await espera(1800); await ir('contenido')
  ok(await caja().inputValue() === original && await enTienda() === '', 'el valor original quedó restaurado')
})

await paso('Cliente: papelera con «Deshacer»', async () => {
  await ir('clientes'); await buscar(CLIENTE)
  const fila = () => page.locator(movil || ancho < 1280 ? '.adm-customer' : '.adm-table tbody tr', { hasText: CLIENTE })
  ok(await fila().count() === 1, 'la venta guardó al cliente')
  await fila().locator(movil || ancho < 1280 ? 'button:has-text("Papelera")' : 'button[title="Enviar a la papelera"]').click(); await espera(900)
  ok(await fila().count() === 0 && await page.locator('.toast', { hasText: 'Cliente enviado a la papelera' }).count() === 1, 'se va a la papelera y sale el aviso con «Deshacer»')
  await page.locator('.toast-action').click(); await espera(1500)
  ok(await fila().count() === 1, '«Deshacer» lo devuelve')
})

await paso('Papelera: pedido (restaurar y eliminar)', async () => {
  await ir('pedidos'); await buscar(CLIENTE)
  await page.locator('.adm-order').first().locator('button', { hasText: 'Papelera' }).click(); await espera(500)
  ok(await page.locator('.layer-confirm .btn-danger').count() === 0, 'enviar a la papelera se confirma sin rojo (se puede restaurar)')
  await confirmar()
  await ir('catalogo'); await buscar(PRODUCTO)
  ok(/Quedan 3/.test(await page.locator(movil ? '.adm-product' : '.adm-table tbody tr').first().innerText()), 'mandar el pedido a la papelera devolvió la unidad (3 otra vez)')
  await ir('papelera')
  await page.locator('.adm-trash-row', { hasText: CLIENTE }).locator('button', { hasText: 'Restaurar' }).click(); await espera(1500)
  await ir('catalogo'); await buscar(PRODUCTO)
  ok(/Quedan 2/.test(await page.locator(movil ? '.adm-product' : '.adm-table tbody tr').first().innerText()), 'restaurar el pedido volvió a sacar la unidad (2)')
  await ir('pedidos'); await buscar(CLIENTE)
  await page.locator('.adm-order').first().locator('button', { hasText: 'Papelera' }).click(); await espera(500); await confirmar()
  await ir('papelera')
  await page.locator('.adm-trash-row', { hasText: CLIENTE }).first().locator('button', { hasText: 'Eliminar para siempre' }).click(); await espera(500)
  ok(await page.locator('.layer-confirm .btn-danger').count() === 1, '«Eliminar para siempre» pide confirmación en rojo')
  await confirmar()
  ok(await page.locator('.adm-trash-row', { hasText: `· ${CLIENTE}` }).count() === 0, 'el pedido se eliminó')
})

await paso('Limpieza: compra, producto y cliente de prueba', async () => {
  await ir('catalogo'); await buscar(PRODUCTO)
  await page.locator(movil ? '.adm-product button:has-text("Compras")' : '.adm-table tbody tr button[title="Ver compras"]').first().click(); await espera(500)
  ok((await capa().innerText()).includes('3 × RD$200'), 'la capa de compras muestra el lote de 3 × RD$200')
  await capa().locator('button', { hasText: 'Borrar compra' }).click(); await espera(500)
  await page.locator('.layer-confirm[data-state="open"] .confirm-actions .btn').first().click(); await espera(1500)
  await cerrarCapas()
  await ir('catalogo'); await buscar(PRODUCTO)
  await page.locator(movil ? '.adm-product button:has-text("Papelera")' : '.adm-table tbody tr button[title="Enviar a la papelera"]').first().click(); await espera(500); await confirmar()
  await ir('clientes'); await buscar(CLIENTE)
  await page.locator(movil || ancho < 1280 ? '.adm-customer button:has-text("Papelera")' : '.adm-table tbody tr button[title="Enviar a la papelera"]').first().click(); await espera(1200)
  await ir('papelera')
  for (const nombre of [PRODUCTO, CLIENTE]) {
    await page.locator('.adm-trash-row', { hasText: nombre }).first().locator('button', { hasText: 'Eliminar para siempre' }).click(); await espera(500); await confirmar()
  }
  ok(await page.locator('.adm-trash-row', { hasText: sello }).count() === 0, 'no quedó nada de la prueba en la papelera')
})

await paso('Finanzas después de la prueba', async () => {
  const despues = await finanzas()
  console.log('  ', JSON.stringify(despues))
  ok(JSON.stringify(despues) === JSON.stringify(antes), 'los cinco números de Finanzas quedaron iguales que antes de la prueba')
})

console.log(`\nResultado (${ancho} px): ${bien} comprobaciones bien, ${mal} con fallo.`)
console.log(errores.length ? 'Errores de consola:\n  ' + [...new Set(errores)].join('\n  ') : 'Consola sin errores.')
await browser.close()
