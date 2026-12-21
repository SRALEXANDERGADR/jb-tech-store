// Cajas de Finanzas: compras pagadas con varias cajas, ganancia de un socio
// pasada a su capital y cambios del % que se reinvierte. Trabaja con cuentas
// inventadas muy simples: guarda aparte los datos de la prueba local y al
// final los deja como estaban.   node demo/pruebas/finanzas.mjs
import { abrirNavegador, BASE, clavePanel } from './comun.mjs'

const sql = async (query, params = []) => {
  const r = await fetch('http://127.0.0.1:5499/sql', { method: 'POST', body: JSON.stringify({ query, params: params.map((p) => (p == null ? null : String(p))) }) })
  const datos = await r.json()
  if (!r.ok) throw new Error(datos.message)
  return datos.rows
}
let bien = 0, mal = 0
const ok = (cond, texto, extra = '') => { if (cond) { bien += 1; console.log('  bien ·', texto) } else { mal += 1; console.log('  FALLO ·', texto, typeof extra === 'string' ? extra : JSON.stringify(extra)) } }
const paso = async (nombre, fn) => { console.log(nombre); try { await fn() } catch (e) { mal += 1; console.log('  FALLO (excepción) ·', `${nombre}:`, String(e.message).split('\n').slice(0, 3).join(' | ')) } }

// ─── Copia de los datos, para devolverlos al terminar ───
const TABLAS = ['products', 'purchases', 'orders', 'expenses', 'partners', 'customers', 'content']
await sql('drop schema if exists copia_finanzas cascade')
await sql('create schema copia_finanzas')
for (const t of TABLAS) await sql(`create table copia_finanzas.${t} as select * from public.${t}`)
const devolver = async () => {
  for (const t of TABLAS) { await sql(`delete from public.${t}`); await sql(`insert into public.${t} select * from copia_finanzas.${t}`) }
  await sql('drop schema copia_finanzas cascade')
}

const browser = await abrirNavegador()
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'es-DO' })
const page = await ctx.newPage()
page.setDefaultTimeout(9000)
let enCurso = 0, peticion = null
const esServidor = (r) => r.url().includes('/_serverFn/')
page.on('request', (r) => { if (esServidor(r)) { enCurso += 1; if (r.method() === 'POST') peticion = { url: r.url(), headers: r.headers(), body: r.postData() } } })
page.on('requestfinished', (r) => { if (esServidor(r)) enCurso -= 1 })
page.on('requestfailed', (r) => { if (esServidor(r)) enCurso -= 1 })
const espera = (ms) => page.waitForTimeout(ms)
/** Espera a que terminen la acción y la recarga de datos que le sigue. */
const quieto = async () => { let calma = 0; for (let i = 0; i < 150 && calma < 4; i += 1) { await espera(60); calma = enCurso <= 0 ? calma + 1 : 0 } }
/** Manda otra vez la misma petición al servidor, como un doble envío. */
const repetir = (p) => page.evaluate(async (x) => { const r = await fetch(x.url, { method: 'POST', headers: x.headers, body: x.body }); return { estado: r.status, texto: await r.text() } }, p)
const ir = async (tab) => { await page.goto(`${BASE}/admin?tab=${tab}`); await page.waitForSelector('.adm-main .adm-head'); await quieto() }
const capa = () => page.locator('.layer[data-state="open"]').last()
const campo = (texto) => capa().locator('label.field').filter({ hasText: texto }).first().locator('input, select').first()
const confirmar = async () => { await page.locator('.layer-confirm[data-state="open"] .confirm-actions .btn').first().click(); await quieto() }
const numero = (texto) => Number(String(texto ?? '').replace(/[^0-9.-]/g, ''))
const aviso = async () => (await page.locator('.adm-notice').first().innerText().catch(() => '')).trim()

const RD = (n) => Math.round(n * 100)
const poner = (k, v) => sql('insert into content (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value', [k, String(v)])
const [simple] = await sql("select id, name from products where option_stock = false and options = '' and active and deleted_at is null order by id limit 1")
const [conOpciones] = await sql('select id, name, options from products where option_stock and active and deleted_at is null order by id limit 1')
const opciones = conOpciones.options.split(',').map((o) => o.trim())
/** Empieza de cero: solo el capital, el % y los socios indicados. */
async function escenario({ capital = 0, percent = 70, socios = [], reinvertir = 0 }) {
  for (const t of ['purchases', 'orders', 'expenses', 'partners']) await sql(`delete from ${t}`)
  await poner('capitalInicial', RD(capital)); await poner('reinvestPercent', percent)
  await sql('update products set stock = 0, cost = 0 where id = $1', [simple.id])
  await sql(`update products set stock = 0, variant_images = (select coalesce(jsonb_agg(e || '{"stock":0}'::jsonb), '[]') from jsonb_array_elements(variant_images) e) where id = $1`, [conOpciones.id])
  const ids = []
  for (const [name, dinero, parte] of socios) ids.push(Number((await sql('insert into partners (name, capital, percent) values ($1, $2, $3) returning id', [name, RD(dinero), parte]))[0].id))
  // Una venta vieja con la ganancia justa para que haya ese dinero de reinvertir.
  if (reinvertir) await venta({ gana: reinvertir * 100 / percent })
  return ids
}
let folio = 0
async function venta({ gana, costo = 0, socio, pago = 'Pagado' }) {
  folio += 1
  const total = RD(gana + costo)
  const item = { id: Number(simple.id), name: simple.name, price: total, quantity: 1, cost: RD(costo), option: '', ...(socio ? { partnerShares: [{ partnerId: socio, qty: 1, cost: RD(costo) }] } : {}) }
  const [fila] = await sql("insert into orders (order_number, customer_name, items, total, status, payment_status) values ($1, 'Venta de prueba', $2, $3, 'Entregado', $4) returning id", [`FIN-${Date.now()}-${folio}`, JSON.stringify([item]), total, pago])
  return Number(fila.id)
}
/** Lo que enseña Finanzas ahora mismo. */
async function cajas() {
  await ir('finanzas')
  return page.evaluate(() => {
    const n = (t) => Number(String(t ?? '').replace(/[^0-9.-]/g, ''))
    const caja = (titulo) => n([...document.querySelectorAll('.adm-box')].find((b) => b.querySelector('h3').textContent === titulo)?.querySelector('.adm-box-value').textContent)
    const socios = {}
    document.querySelectorAll('section[aria-labelledby="adm-fin-socios"] .adm-row').forEach((f) => { socios[f.querySelector('strong').textContent] = { caja: n(f.querySelector('.adm-row-money').textContent), debe: n(/Le debes (\S+)/.exec(f.textContent)?.[1]) } })
    return { negocio: caja('Dinero del negocio'), reinvertir: caja('Dinero para reinvertir'), retirar: n(document.querySelector('.adm-money-value').textContent), socios }
  })
}
const lotes = async () => (await sql('select id, option, fund, partner_id, quantity, remaining_quantity, unit_cost from purchases order by id')).map((l) => ({ id: Number(l.id), caja: l.fund === 'socio' ? `socio:${l.partner_id}` : l.fund, opcion: l.option, n: Number(l.quantity), quedan: Number(l.remaining_quantity), costo: Number(l.unit_cost) / 100 }))
const resumen = (lista) => lista.map((l) => `${l.n}×${l.costo} ${l.caja}${l.opcion ? ` ${l.opcion}` : ''}`).join(' · ')
/** Llena «Reponer» sin guardar. */
async function reponer({ cantidad, costo, porOpcion, caja, completar = [] }) {
  await ir('finanzas')
  await page.click('.adm-head button:has-text("Registrar compra")'); await espera(350)
  await campo('Producto').selectOption(String(porOpcion ? conOpciones.id : simple.id))
  if (porOpcion) for (const [opcion, n, c] of porOpcion) { await capa().getByLabel(`Cantidad de ${opcion}`, { exact: true }).fill(String(n)); await capa().getByLabel(`Costo de cada ${opcion}`, { exact: true }).fill(String(c)) }
  else { await campo('Cantidad comprada').fill(String(cantidad)); await campo('Costo por unidad').fill(String(costo)) }
  if (caja) await capa().locator('.adm-choice', { hasText: caja }).locator('input[type=radio]').check()
  for (const c of completar) await capa().locator('.adm-choice', { hasText: c }).locator('input[type=checkbox]').check()
}
const enviar = async () => { await capa().locator('button[type=submit]').click(); await quieto() }
const puedeGuardar = () => capa().locator('button[type=submit]').isEnabled()

try {
  await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' })
  await page.fill('#adm-clave', clavePanel()); await page.click('button:has-text("Entrar")'); await page.waitForSelector('.adm-main', { timeout: 15000 })

  await paso('La caja elegida no paga ni una unidad', async () => {
    const [ana] = await escenario({ capital: 500, socios: [['Ana', 5000, 50]] })
    await reponer({ cantidad: 2, costo: 1000, completar: ['Ana'] }); await enviar()
    ok(resumen(await lotes()) === `2×1000 socio:${ana}`, 'la compra se carga a la caja que sí la pagó', resumen(await lotes()))
    const c = await cajas()
    ok(c.negocio === 500 && c.socios.Ana.caja === 3000, 'el negocio sigue en RD$500 y Ana baja a RD$3,000', c)
  })

  await paso('El dinero no alcanza', async () => {
    await escenario({ capital: 2000, socios: [['Ana', 5000, 50]] })
    await reponer({ cantidad: 10, costo: 1000 })
    ok(!(await puedeGuardar()), 'sin marcar otra caja no deja guardar')
    await capa().locator('.adm-choice', { hasText: 'Ana' }).locator('input[type=checkbox]').check()
    ok(!(await puedeGuardar()) && (await capa().innerText()).includes('Faltan RD$3,000'), 'ni sumando las dos cajas: no deja guardar y dice que faltan RD$3,000')
    await campo('Cantidad comprada').fill('7')
    ok(await puedeGuardar(), 'con 7 unidades sí alcanza')
    await enviar()
    const l = await lotes()
    ok(l.reduce((s, x) => s + x.n, 0) === 7 && l.length === 2, 'se registran las 7 unidades compradas', resumen(l))
    const c = await cajas()
    ok(c.negocio === 0 && c.socios.Ana.caja === 0, 'las dos cajas quedan en RD$0, ninguna en negativo', c)
    await escenario({ capital: 1500, socios: [['Ana', 1500, 50]] })
    await reponer({ cantidad: 3, costo: 1000, completar: ['Ana'] })
    ok(!(await puedeGuardar()) && (await capa().innerText()).includes('queda 1 unidad que ninguna caja puede pagar completa'), 'si el dinero alcanza pero una unidad no cabe entera en ninguna caja, lo explica')
  })

  await paso('Tres cajas y costos distintos', async () => {
    const [ana] = await escenario({ capital: 1000, percent: 100, reinvertir: 2000, socios: [['Ana', 3000, 50]] })
    await reponer({ cantidad: 6, costo: 1000, completar: ['reinvertir', 'Ana'] })
    await enviar()
    ok(resumen(await lotes()) === `1×1000 capital · 2×1000 reinversion · 3×1000 socio:${ana}`, 'tres cajas: un lote por cada una', resumen(await lotes()))
    ok((await aviso()).includes('RD$6,000') && (await aviso()).includes('dinero de Ana'), 'el aviso dice el total y las cajas', await aviso())
    const c = await cajas()
    ok(c.negocio === 0 && c.reinvertir === 0 && c.socios.Ana.caja === 0, 'las tres quedan en RD$0', c)
    const [{ stock, cost }] = await sql('select stock, cost from products where id = $1', [simple.id])
    ok(Number(stock) === 6 && Number(cost) === RD(1000), 'suben 6 unidades y el producto agotado toma el costo nuevo', { stock, cost })
  })

  await paso('Producto con opciones y dos cajas', async () => {
    const [ana] = await escenario({ capital: 1000, socios: [['Ana', 700, 50]] })
    // Solo cuadra si el negocio paga la de RD$1,000 y Ana la de RD$700.
    await reponer({ porOpcion: [[opciones[0], 1, 700], [opciones[1], 1, 1000]], completar: ['Ana'] })
    ok(await puedeGuardar(), 'encuentra el reparto aunque el primero que se escribe no quepa con el otro')
    await enviar()
    const l = await lotes()
    ok(resumen(l) === `1×1000 capital ${opciones[1]} · 1×700 socio:${ana} ${opciones[0]}`, 'cada opción queda con su caja y su costo', resumen(l))
    const [{ stock }] = await sql('select stock from products where id = $1', [conOpciones.id])
    ok(Number(stock) === 2, 'la cantidad del producto es la suma de sus opciones', stock)
  })

  await paso('El servidor no se fía de la pantalla', async () => {
    await escenario({ capital: 2000 })
    await reponer({ cantidad: 2, costo: 1000 }); await enviar()
    const original = peticion, clave = /[0-9a-f]{32}/.exec(original.body)[0]
    const [uno, dos] = await Promise.all([repetir(original), repetir(original)])
    ok(uno.estado === 200 && dos.estado === 200 && (await lotes()).length === 1, 'mandar la misma compra tres veces deja una sola', resumen(await lotes()))
    const otra = (n) => ({ ...original, body: original.body.replaceAll(clave, String(n).repeat(32)) })
    const rechazo = await repetir(otra(1))
    ok(rechazo.texto.includes('No alcanza') && (await lotes()).length === 1, 'otra compra sin dinero se rechaza en el servidor')
    await poner('capitalInicial', RD(4000))
    const respuestas = await Promise.all([repetir(otra(2)), repetir(otra(3)), repetir(otra(4))])
    ok((await lotes()).length === 2 && respuestas.filter((r) => r.texto.includes('No alcanza')).length === 2, 'tres compras a la vez con dinero para una: entra una sola', resumen(await lotes()))
    ok((await cajas()).negocio === 0, 'el negocio queda en RD$0, no en negativo')
  })

  await paso('Se va la señal al registrar', async () => {
    await escenario({ capital: 5000 })
    await reponer({ cantidad: 2, costo: 1000 })
    let cortes = 0
    await page.route('**/_serverFn/**', async (ruta) => { if (ruta.request().method() === 'POST' && !cortes) { cortes += 1; await ruta.fetch(); await ruta.abort() } else await ruta.continue() })
    await enviar()
    ok((await capa().innerText()).includes('No hay conexión') && (await lotes()).length === 1, 'la compra se guardó, pero al panel no le llegó la respuesta')
    await enviar(); await page.unroute('**/_serverFn/**')
    ok((await lotes()).length === 1 && (await aviso()).includes('ya había quedado registrada'), 'al tocar otra vez no se duplica y lo dice', await aviso())
  })

  await paso('Vender, cancelar, editar y papelera con varias cajas', async () => {
    const [ana] = await escenario({ capital: 2000, percent: 100, reinvertir: 2000, socios: [['Ana', 2000, 50]] })
    await reponer({ cantidad: 6, costo: 1000, completar: ['reinvertir', 'Ana'] }); await enviar()
    await page.click('.adm-head button:has-text("Registrar venta")'); await espera(350)
    await campo('¿Qué vendiste?').selectOption(String(simple.id)); await campo('Cantidad').fill('5'); await campo('Precio por unidad').fill('1500')
    await enviar()
    const pedido = async () => (await sql("select id, items, total from orders where order_number like 'VTA%'"))[0]
    const quedan = async () => (await lotes()).map((l) => l.quedan).join(',')
    const linea = async () => { const [i] = JSON.parse((await pedido()).items); return `${i.quantity} a ${i.cost / 100}, reinvertir ${i.reinvQty ?? 0}, Ana ${i.partnerShares?.[0]?.qty ?? 0}` }
    ok(await quedan() === '0,0,1' && await linea() === '5 a 1000, reinvertir 2, Ana 1', 'vende del lote más viejo al más nuevo: 2 del negocio, 2 de reinvertir y 1 de Ana', `${await quedan()} · ${await linea()}`)
    const vendido = await cajas()
    // Negocio: vuelve 2,000. Reinvertir: vuelve 2,000 + 100% de la ganancia del negocio (1,000). Ana: vuelve 1,000 + la mitad de 500.
    ok(vendido.negocio === 2000 && vendido.reinvertir === 3000 && vendido.socios.Ana.caja === 1250, 'lo que costó vuelve a cada caja', vendido)
    ok(vendido.retirar === 1250, '«Puedes retirar» suma la ganancia de tu dinero y tu parte con Ana (RD$1,250)', vendido.retirar)
    const estado = async (valor) => { await ir('pedidos'); await page.locator('.adm-order', { hasText: 'VTA' }).locator('label', { hasText: 'Estado del pedido' }).locator('select').selectOption(valor); await espera(300); await confirmar() }
    await estado('Cancelado')
    const cancelado = await cajas()
    ok(await quedan() === '2,2,2' && cancelado.negocio === 0 && cancelado.reinvertir === 0 && cancelado.socios.Ana.caja === 0, 'al cancelar, cada unidad vuelve a su lote y el dinero sale de cada caja', { q: await quedan(), cancelado })
    await estado('Entregado')
    ok(await quedan() === '0,0,1' && JSON.stringify(await cajas()) === JSON.stringify(vendido), 'al reactivarlo, todo queda igual que antes de cancelar')
    const editar = async (n) => { await ir('pedidos'); await page.locator('.adm-order', { hasText: 'VTA' }).locator('button', { hasText: 'Editar' }).click(); await espera(350); await campo('Cantidad').fill(String(n)); await enviar() }
    await editar(3)
    const l3 = await lotes(), [i3] = JSON.parse((await pedido()).items)
    const cuadra = (l, i) => { const v = (c) => l.filter((x) => x.caja === c).reduce((s, x) => s + x.n - x.quedan, 0); return v('reinversion') === (i.reinvQty ?? 0) && v(`socio:${ana}`) === (i.partnerShares?.[0]?.qty ?? 0) && l.reduce((s, x) => s + x.n - x.quedan, 0) === i.quantity }
    ok(cuadra(l3, i3), 'al bajar a 3 unidades, lo devuelto a cada lote coincide con lo que dice el pedido', `${await quedan()} · ${await linea()}`)
    await editar(6)
    const l6 = await lotes(), [i6] = JSON.parse((await pedido()).items)
    ok(await quedan() === '0,0,0' && cuadra(l6, i6), 'al subir a 6, salen todas y cada caja cuadra', `${await quedan()} · ${await linea()}`)
    const todo = await cajas()
    ok(todo.negocio === 2000 && todo.socios.Ana.caja === 2500, 'con todo vendido, cada caja recupera lo que puso', todo)
    await ir('pedidos'); await page.locator('.adm-order', { hasText: 'VTA' }).locator('button', { hasText: 'Papelera' }).click(); await espera(300); await confirmar()
    ok(await quedan() === '2,2,2' && (await cajas()).socios.Ana.caja === 0, 'en la papelera, las unidades vuelven a sus lotes', await quedan())
    await ir('papelera'); await page.locator('.adm-trash-row', { hasText: 'VTA' }).locator('button', { hasText: 'Restaurar' }).click(); await quieto()
    ok(await quedan() === '0,0,0' && JSON.stringify(await cajas()) === JSON.stringify(todo), 'al restaurarlo, todo queda igual que antes')
  })

  await paso('Borrar una parte de una compra repartida', async () => {
    await escenario({ capital: 2000, socios: [['Ana', 3000, 50]] })
    await reponer({ cantidad: 5, costo: 1000, completar: ['Ana'] }); await enviar()
    await page.locator('.adm-lot', { hasText: 'Socio: Ana' }).locator('button', { hasText: 'Borrar compra' }).click(); await espera(300); await confirmar()
    const c = await cajas()
    ok(c.negocio === 0 && c.socios.Ana.caja === 3000 && (await lotes()).length === 1, 'el dinero vuelve solo a la caja que lo puso', c)
  })

  await paso('Pasar la ganancia de un socio a su capital', async () => {
    const [ana] = await escenario({ capital: 1000, socios: [['Ana', 5000, 50]] })
    await venta({ gana: 1000, costo: 1000, socio: ana })
    const capital = async () => Number((await sql('select capital from partners where id = $1', [ana]))[0].capital) / 100
    const movimientos = async () => (await sql("select amount from expenses where type = 'socio'")).length
    const antes = await cajas()
    // Un corte a mitad: la base de datos rechaza la segunda escritura.
    await sql('alter table expenses add constraint corte_prueba check (amount <> 50000)')
    const pasar = async () => { await ir('socios'); await page.click('button:has-text("Pasar ganancia a capital")'); await espera(300); await confirmar() }
    await pasar()
    ok(await capital() === 5000 && await movimientos() === 0, 'si se corta a mitad, no se guarda ni el capital ni el movimiento', { capital: await capital() })
    await sql('alter table expenses drop constraint corte_prueba')
    await pasar()
    const peticionCapital = peticion
    const luego = await cajas()
    ok(await capital() === 5500 && luego.socios.Ana.caja === antes.socios.Ana.caja && luego.socios.Ana.debe === 0, 'su capital sube a RD$5,500, su dinero no cambia y ya no se le debe', { antes, luego })
    ok(luego.negocio === antes.negocio && luego.retirar === antes.retirar && luego.reinvertir === antes.reinvertir, 'lo tuyo y lo del negocio no se mueve')
    const r = await Promise.all([repetir(peticionCapital), repetir(peticionCapital)])
    ok(await capital() === 5500 && await movimientos() === 1 && r.every((x) => x.texto.includes('ya no le queda ganancia')), 'repetir el envío no lo pasa otra vez')
    await sql('delete from expenses'); await sql('update partners set capital = $1', [RD(5000)])
    await Promise.all([repetir(peticionCapital), repetir(peticionCapital)])
    ok(await capital() === 5500 && await movimientos() === 1, 'dos envíos a la vez: pasa una sola vez', { capital: await capital(), m: await movimientos() })
    await ir('socios')
    const ficha = (await page.locator('.adm-partner').innerText()).replace(/\s+/g, ' ')
    ok(/Ya se le entregó RD\$0/.test(ficha) && /Pasó a su capital RD\$500/.test(ficha), 'Socios no dice que se le entregó: dice que pasó a su capital', ficha.slice(0, 300))
    await page.locator('.adm-partner summary').click()
    const cuenta = await page.locator('.adm-partner .adm-ledger > div').evaluateAll((filas) => filas.map((f) => [f.className, Number(f.querySelector('dd').textContent.replace(/[^0-9.-]/g, ''))]))
    const suma = cuenta.filter(([c]) => c !== 'is-total').reduce((s, [c, v]) => s + (c === 'is-minus' ? -v : v), 0)
    ok(suma === cuenta.at(-1)[1], '«De dónde sale» suma exacto', cuenta)
    const borrar = async () => { await ir('finanzas'); await page.click('.adm-seg button:has-text("Gastos")'); await page.locator('.adm-expense', { hasText: 'pasada a capital' }).locator('button').click(); await espera(300); await confirmar() }
    await sql('update partners set capital = 10000')
    await borrar()
    ok(await capital() === 100 && await movimientos() === 1 && (await page.locator('.adm-main').innerText()).includes('No se puede deshacer'), 'si el capital se bajó a mano, no deja deshacerlo a medias')
    await sql('update partners set capital = $1', [RD(5500)])
    await borrar()
    const fin = await cajas()
    ok(await capital() === 5000 && fin.socios.Ana.caja === antes.socios.Ana.caja && fin.socios.Ana.debe === 500, 'al borrar el movimiento, el capital vuelve a RD$5,000 y no se duplica dinero', fin)
  })

  await paso('Cambiar el % que se reinvierte', async () => {
    await escenario({ percent: 70 })
    const vieja = await venta({ gana: 1000 })
    const fiado = await venta({ gana: 400, pago: 'Pendiente' })
    const cambiar = async (n) => { await ir('finanzas'); await page.click('summary:has-text("Configuración"), button:has-text("Configuración")'); await espera(250); await campoPagina('% que se reinvierte').fill(String(n)); await page.click('button:has-text("Guardar configuración")'); await quieto() }
    const campoPagina = (texto) => page.locator('label.field', { hasText: texto }).locator('input')
    const par = async () => { const c = await cajas(); return `${c.reinvertir}/${c.retirar}` }
    const antes = await par()
    ok(antes === '700/300', 'con 70%: RD$700 para reinvertir y RD$300 para ti', antes)
    for (const n of [0, 100, 35, 50]) await cambiar(n)
    ok(await par() === antes, 'cuatro cambios seguidos no mueven lo ya ganado', await par())
    const texto = (await page.locator('.adm-main').innerText()).replace(/\s+/g, ' ')
    ok(!texto.includes('El 50% de la ganancia que guardas') && texto.includes('Lo que ganaste antes sigue con el % que tenía'), 'Finanzas ya no dice que todo se repartió al 50%')
    await venta({ gana: 200 })
    ok(await par() === '800/400', 'una venta nueva se reparte al 50%', await par())
    ok((await page.locator('.adm-main').textContent()).includes('70% de RD$1,000 y 50% de RD$200'), 'el desglose dice cuánto se repartió con cada %')
    await sql("update orders set payment_status = 'Pagado' where id = $1", [fiado])
    ok(await par() === '1000/600', 'un pedido viejo que se paga después entra con el % nuevo', await par())
    await ir('pedidos'); await page.locator('.adm-order').last().waitFor()
    await sql("update orders set status = 'Cancelado' where id = $1", [vieja])
    ok(await par() === '300/300', 'al cancelar la venta vieja sale exactamente lo que había entrado (70% y 30%)', await par())
    await sql("update orders set status = 'Entregado' where id = $1", [vieja])
    // «Textos» abierto desde antes, con el % viejo cargado.
    await ir('contenido')
    await poner('reinvestPercent', 40); await poner('capitalInicial', RD(777))
    await page.locator('input.input').first().fill('JB TECH STORE prueba'); await page.click('button:has-text("Guardar")'); await quieto()
    const guardado = Object.fromEntries((await sql("select key, value from content where key in ('reinvestPercent', 'capitalInicial', 'brandName')")).map((f) => [f.key, f.value]))
    ok(guardado.brandName === 'JB TECH STORE prueba' && guardado.reinvestPercent === '40' && guardado.capitalInicial === String(RD(777)), 'guardar «Textos» no toca el % ni el capital inicial', guardado)
  })

  await paso('Nada de Finanzas en la tienda pública', async () => {
    const html = await (await fetch(`${BASE}/`)).text()
    ok(html.includes('brandName') && !/reinvest|capitalInicial|request_?key|to_?capital/i.test(html), 'la página de la tienda no trae el capital, el % ni datos de las cajas')
  })
} finally {
  await browser.close()
  await devolver()
}
console.log(`\n${bien} bien, ${mal} con fallo`)
process.exit(mal ? 1 : 0)
