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
// Con un texto detrás, solo hace los pasos que lo llevan en el nombre.
const paso = async (nombre, fn) => { if (process.argv[2] && !process.argv.slice(2).some((t) => nombre.includes(t))) return; console.log(nombre); try { await fn() } catch (e) { mal += 1; console.log('  FALLO (excepción) ·', `${nombre}:`, String(e.message).split('\n').slice(0, 3).join(' | ')) } }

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
    document.querySelectorAll('section[aria-labelledby="adm-fin-socios"] .adm-row').forEach((f) => { socios[f.querySelector('strong').textContent] = { caja: n(f.querySelector('.adm-row-money').textContent), debe: n(/Le debes (\S+)/.exec(f.textContent)?.[1]), capital: n(/Para comprar (\S+)\. /.exec(f.textContent)?.[1]) } })
    return { negocio: caja('Dinero del negocio'), reinvertir: caja('Dinero para reinvertir'), retirar: n(document.querySelector('.adm-money-value').textContent), socios }
  })
}
const lotes = async () => (await sql('select * from purchases order by id')).map((l) => {
  const partes = l.funding ? (typeof l.funding === 'string' ? JSON.parse(l.funding) : l.funding) : null
  return { id: Number(l.id), caja: partes ? partes.map((p) => `${p.fund}=${p.amount / 100}`).join('+') : l.partner_id ? `${l.fund}:${l.partner_id}` : l.fund, partes, opcion: l.option, n: Number(l.quantity), quedan: Number(l.remaining_quantity), costo: Number(l.unit_cost) / 100 }
})
const resumen = (lista) => lista.map((l) => `${l.n}×${l.costo} ${l.caja}${l.opcion ? ` ${l.opcion}` : ''}`).join(' · ')
const tarjeta = (caja) => capa().locator('.adm-choice-amount', { has: page.locator('b', { hasText: caja }) })
const montos = async (varios) => { for (const [caja, n] of Object.entries(varios)) { const c = tarjeta(caja).locator('input'); if (n !== '' || await c.isEnabled()) await c.fill(String(n)) } }
/** Llena «Reponer» sin guardar. `caja` = un solo dinero; `varios` = cuánto de cada uno. */
async function reponer({ cantidad, costo, porOpcion, caja, varios }) {
  await ir('finanzas')
  await page.click('.adm-head button:has-text("Registrar compra")'); await espera(350)
  await campo('Producto').selectOption(String(porOpcion ? conOpciones.id : simple.id))
  if (porOpcion) for (const [opcion, n, c] of porOpcion) { await capa().getByLabel(`Cantidad de ${opcion}`, { exact: true }).fill(String(n)); await capa().getByLabel(`Costo de cada ${opcion}`, { exact: true }).fill(String(c)) }
  else { await campo('Cantidad comprada').fill(String(cantidad)); await campo('Costo por unidad').fill(String(costo)) }
  if (caja) await capa().locator('.adm-choice', { hasText: caja }).locator('input[type=radio]').check()
  if (varios) { await capa().locator('button', { hasText: 'Pagar con varios dineros' }).click(); await montos({ 'Dinero del negocio': '', ...varios }) }
}
const texto = async () => (await capa().innerText()).replace(/\s+/g, ' ')
const enviar = async () => { await capa().locator('button[type=submit]').click(); await quieto() }
const puedeGuardar = () => capa().locator('button[type=submit]').isEnabled()

const vender = async (n, precio) => {
  await ir('finanzas'); await page.click('.adm-head button:has-text("Registrar venta")'); await espera(350)
  await campo('¿Qué vendiste?').selectOption(String(simple.id)); await campo('Cantidad').fill(String(n)); await campo('Precio por unidad').fill(String(precio)); await enviar()
}
const estado = async (valor) => { await ir('pedidos'); await page.locator('.adm-order', { hasText: 'VTA' }).locator('label', { hasText: 'Estado del pedido' }).locator('select').selectOption(valor); await espera(300); await confirmar() }

try {
  await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' })
  await page.fill('#adm-clave', clavePanel()); await page.click('button:has-text("Entrar")'); await page.waitForSelector('.adm-main', { timeout: 15000 })

  await paso('Una unidad pagada con dinero propio y del socio', async () => {
    const [ana] = await escenario({ capital: 500, percent: 100, reinvertir: 1500, socios: [['Ana', 5000, 50]] })
    await reponer({ cantidad: 1, costo: 2000, varios: { 'Dinero para reinvertir': 1500, 'Capital de Ana': 500 } }); await enviar()
    ok(resumen(await lotes()) === `1×2000 reinversion=1500+socio:${ana}=500`, 'RD$2,000 = 1,500 propios + 500 del socio, en una sola unidad', resumen(await lotes()))
    ok((await aviso()).includes('RD$2,000') && (await aviso()).includes('capital de Ana'), 'el aviso dice el total y de dónde salió', await aviso())
    const c = await cajas()
    ok(c.negocio === 500 && c.reinvertir === 0 && c.socios.Ana.capital === 4500, 'a cada dinero le baja justo lo que puso', c)
  })

  await paso('Los cuatro dineros en una sola unidad', async () => {
    const [ana] = await escenario({ percent: 50, reinvertir: 1000, socios: [['Ana', 5000, 50]] })
    await venta({ gana: 1000, costo: 0, socio: ana })
    const antes = await cajas()
    ok(antes.reinvertir === 1000 && antes.retirar === 1500 && antes.socios.Ana.capital === 5000 && antes.socios.Ana.debe === 500, 'el capital y la ganancia de Ana se ven por separado', antes)
    await reponer({ cantidad: 1, costo: 3000, varios: { 'Dinero para reinvertir': 1000, 'Puedes retirar': 500, 'Capital de Ana': 1000, 'Ganancia de Ana': 500 } }); await enviar()
    ok(resumen(await lotes()) === `1×3000 reinversion=1000+retirar=500+socio:${ana}=1000+ganancia:${ana}=500`, 'RD$3,000 = 1,000 + 500 + 1,000 + 500', resumen(await lotes()))
    const c = await cajas()
    ok(c.reinvertir === 0 && c.retirar === 1000 && c.socios.Ana.capital === 4000 && !c.socios.Ana.debe, 'cada uno baja lo suyo', c)
    await vender(1, 3000)
    ok(JSON.stringify(await cajas()) === JSON.stringify(antes), 'al venderla al costo, los cuatro vuelven a como estaban', await cajas())
    await ir('pedidos')
    ok(/1,000 del capital de Ana/.test((await page.locator('.adm-order', { hasText: 'VTA' }).innerText()).replace(/\s+/g, ' ')), 'el pedido dice cuánto puso cada uno')
    await estado('Cancelado')
    ok(JSON.stringify(await cajas()) === JSON.stringify(c), 'al cancelarla, todo queda como después de comprar', await cajas())
    await ir('socios')
    await page.click('button:has-text("Quitar socio")'); await espera(300); await confirmar()
    ok((await sql('select id from partners where not active')).length === 1, 'un socio con dinero en una compra repartida no se borra, solo se oculta', `${await aviso()} ${JSON.stringify(await sql('select name, active from partners'))}`)
  })

  await paso('Cada dinero solo, y sin pasarse', async () => {
    const [ana] = await escenario({ capital: 2000, percent: 50, reinvertir: 500, socios: [['Ana', 5000, 50]] })
    await venta({ gana: 600, socio: ana })
    await reponer({ cantidad: 1, costo: 700, caja: 'Puedes retirar' }); await enviar()
    await reponer({ cantidad: 1, costo: 300, caja: 'Ganancia de Ana' }); await enviar()
    ok(resumen(await lotes()) === `1×700 retirar · 1×300 ganancia:${ana}`, 'se puede pagar entera con «Puedes retirar» o con la ganancia del socio', resumen(await lotes()))
    const c = await cajas()
    ok(c.retirar === 100 && !c.socios.Ana.debe && c.socios.Ana.capital === 5000, 'el capital de Ana no se toca', c)
    await reponer({ cantidad: 10, costo: 1000 })
    ok(!(await puedeGuardar()), 'si un dinero no alcanza, no deja guardar')
    await capa().locator('button', { hasText: 'Pagar con varios dineros' }).click()
    await montos({ 'Capital de Ana': 5000 })
    ok(!(await puedeGuardar()) && (await texto()).includes('Faltan RD$3,000'), 'dice cuánto falta', await texto())
    await campo('Cantidad comprada').fill('6')
    ok(!(await puedeGuardar()) && (await texto()).includes('RD$1,000 de más'), 'y cuánto sobra')
    await montos({ 'Dinero del negocio': 0, 'Capital de Ana': 6000 })
    ok(!(await puedeGuardar()) && (await texto()).includes('no alcanza'), 'no deja sacar más de lo que hay en uno')
    await montos({ 'Dinero del negocio': 1000.5, 'Capital de Ana': 4999.5 })
    ok(await puedeGuardar(), 'con montos exactos, hasta con centavos, sí'); await enviar()
    ok(resumen(await lotes()).endsWith(`6×1000 capital=1000.5+socio:${ana}=4999.5`), 'y salen esos montos', resumen(await lotes()))
  })

  await paso('Producto con opciones y repartir una compra', async () => {
    const [ana] = await escenario({ capital: 1000, socios: [['Ana', 700, 50]] })
    await reponer({ porOpcion: [[opciones[0], 1, 700], [opciones[1], 1, 1000]], varios: { 'Dinero del negocio': 1000, 'Capital de Ana': 700 } })
    await enviar()
    const l = await lotes(), puso = (f) => l.flatMap((x) => x.partes ?? []).filter((p) => p.fund === f).reduce((s, p) => s + p.amount, 0) / 100
    ok(l.length === 2 && puso('capital') === 1000 && puso(`socio:${ana}`) === 700, 'cada opción tiene su lote y entre los dos suman lo que puso cada uno', resumen(l))
    const [{ stock }] = await sql('select stock from products where id = $1', [conOpciones.id])
    ok(Number(stock) === 2, 'la cantidad del producto es la suma de sus opciones', stock)
    // Las dos unidades en un solo lote «Sin opción», ya con una vendida antes.
    await sql('delete from purchases where id = $1', [l[1].id])
    await sql(`update purchases set option = '', quantity = 3, remaining_quantity = 2, unit_cost = $1, total_cost = $2, fund = 'mixto', partner_id = null, funding = $3 where id = $4`, [RD(500), RD(1500), JSON.stringify([{ fund: 'capital', amount: RD(1000), left: 66667 }, { fund: `socio:${ana}`, amount: RD(500), left: 33333 }]), l[0].id])
    const antes = await cajas()
    await ir('catalogo'); await page.locator('.adm-search input').fill(conOpciones.name); await page.getByLabel(`Ver las compras de ${conOpciones.name}`, { exact: true }).click(); await espera(350)
    await capa().locator('button', { hasText: 'Repartir' }).first().click(); await espera(350)
    for (const o of opciones.slice(0, 2)) await capa().locator('.adm-restock-row').filter({ hasText: o }).first().locator('input').fill('1')
    await enviar()
    const f = await lotes(), partes = f.flatMap((x) => x.partes ?? [])
    ok(f.length === 3 && partes.reduce((s, p) => s + p.amount, 0) === RD(1500) && partes.reduce((s, p) => s + p.left, 0) === RD(1000), 'al repartirla entre opciones no se pierde un centavo de nadie', resumen(f))
    const luego = await cajas()
    ok(luego.negocio === antes.negocio && luego.socios.Ana.caja === antes.socios.Ana.caja, 'y los saldos no cambian', { antes, luego })
  })

  await paso('Con el dinero del negocio en negativo', async () => {
    const [ana] = await escenario({ capital: 0, percent: 100, reinvertir: 1000, socios: [['Ana', 1000, 50]] })
    await sql("insert into expenses (type, description, amount) values ('negocio', 'Prueba: negocio en negativo', $1)", [RD(2503)])
    ok((await cajas()).negocio === -2503, 'el negocio está en -RD$2,503', await cajas())
    await reponer({ cantidad: 1, costo: 1500 })
    ok(!(await puedeGuardar()), 'con el dinero del negocio no deja comprar')
    await capa().locator('button', { hasText: 'Pagar con varios dineros' }).click()
    await montos({ 'Dinero para reinvertir': 1000, 'Capital de Ana': 500 })
    ok(await puedeGuardar(), 'pagada toda con otros dineros, sí deja')
    await enviar()
    ok(resumen(await lotes()) === `1×1500 reinversion=1000+socio:${ana}=500`, 'y se guarda con esos dineros', resumen(await lotes()))
    await reponer({ cantidad: 1, costo: 300, caja: 'Capital de Ana' })
    ok(await puedeGuardar(), 'con un solo dinero que sí tiene saldo, también'); await enviar()
    const c = await cajas()
    ok(c.negocio === -2503 && c.reinvertir === 0 && c.socios.Ana.capital === 200, 'el negocio sigue igual y los otros bajan lo suyo', c)
    const r = await repetir({ ...peticion, body: peticion.body.replace(/[0-9a-f]{32}/, '7'.repeat(32)).replace('socio:' + ana, 'capital') })
    ok(r.texto.includes('No alcanza') && (await lotes()).length === 2, 'el servidor sigue rechazando una compra con el dinero del negocio', r.texto.slice(0, 160))
  })

  await paso('Gastos, pagos y configuración tampoco dejan en negativo', async () => {
    const [ana] = await escenario({ capital: 1000, percent: 0, socios: [['Ana', 1000, 50]] })
    await venta({ gana: 1000 })
    const gasto = async (tipo, monto) => {
      await ir('finanzas'); await page.click('.adm-head button:has-text("Registrar gasto")'); await espera(350)
      await capa().locator(`input[value=${tipo}]`).check()
      if (tipo === 'socio') await campo('Socio').selectOption(String(ana))
      await campo('Descripción').fill('Prueba'); await campo('Monto').fill(String(monto))
    }
    for (const [tipo, que] of [['negocio', 'un gasto del negocio'], ['personal', 'un retiro'], ['socio', 'un pago al socio']]) {
      await gasto(tipo, 1001)
      ok(!(await puedeGuardar()), `${que} mayor que lo que hay no se puede guardar`)
      await gasto(tipo, 600); await enviar()
      const igual = await repetir(peticion)
      ok(igual.texto.includes('Ya guardaste') && (await sql('select id from expenses where type = $1', [tipo])).length === 1, `${que} mandado dos veces se guarda una sola vez`, igual.texto.slice(0, 200))
      const r = await repetir({ ...peticion, body: peticion.body.replaceAll('Prueba', 'Otra prueba') })
      ok(r.texto.includes('No alcanza') && (await sql('select id from expenses where type = $1', [tipo])).length === 1, `y el servidor también rechaza ${que} sin dinero`, r.texto.slice(0, 200))
    }
    await ir('finanzas'); await page.click('summary:has-text("Configuración"), button:has-text("Configuración")'); await espera(250)
    await page.locator('label.field', { hasText: 'Capital inicial' }).locator('input').fill('100'); await page.click('button:has-text("Guardar configuración")'); await quieto()
    const [{ value }] = await sql("select value from content where key = 'capitalInicial'")
    ok(Number(value) === RD(1000) && (await page.locator('.adm-main').innerText()).includes('quedaría en -RD$500'), 'bajar el capital inicial por debajo de lo gastado no se guarda', value)
    await ir('socios'); await page.locator('.adm-partner button:has-text("Editar")').click(); await espera(350)
    await campo('invirtió').fill('100'); await enviar()
    ok(Number((await sql('select capital from partners'))[0].capital) === RD(1000) && (await texto()).includes('No se puede'), 'ni bajar lo que invirtió un socio si ya se usó', await texto())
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
    await reponer({ cantidad: 6, costo: 1000, varios: { 'Dinero del negocio': 2000, 'Dinero para reinvertir': 2000, 'Capital de Ana': 2000 } }); await enviar()
    await vender(3, 1500)
    const pedido = async () => (await sql("select items from orders where order_number like 'VTA%'"))[0]
    /** Lo que falta por vender de cada dinero en el lote, y que el pedido diga lo mismo. */
    const cuadra = async (vendidas) => {
      const [l] = await lotes(), [i] = JSON.parse((await pedido()).items)
      return l.quedan === 6 - vendidas && l.partes.reduce((s, p) => s + p.left, 0) === RD(1000) * l.quedan && l.partes.every((p) => p.amount - p.left === i.sources.flatMap((o) => o.parts).filter((x) => x.fund === p.fund).reduce((s, x) => s + x.amount, 0))
    }
    ok(await cuadra(3), 'el pedido guarda de qué lote salió y cuánto había puesto cada uno', (await pedido()).items)
    const vendido = await cajas()
    // Cada uno puso 1,000 de los 3,000 vendidos: recupera 1,000 y su parte ganó 500.
    ok(vendido.negocio === 1000 && vendido.reinvertir === 1500 && vendido.socios.Ana.capital === 1000 && vendido.socios.Ana.debe === 250, 'lo que costó vuelve a cada caja', vendido)
    ok(vendido.retirar === 750, '«Puedes retirar» suma la ganancia de tu dinero y tu parte con Ana (RD$750)', vendido.retirar)
    await estado('Cancelado')
    const cancelado = await cajas()
    ok((await lotes())[0].quedan === 6 && cancelado.negocio === 0 && cancelado.reinvertir === 0 && cancelado.socios.Ana.caja === 0, 'al cancelar, las unidades vuelven a su lote y el dinero sale de cada caja', cancelado)
    await estado('Entregado')
    ok(await cuadra(3) && JSON.stringify(await cajas()) === JSON.stringify(vendido), 'al reactivarlo, todo queda igual que antes de cancelar')
    const editar = async (n) => { await ir('pedidos'); await page.locator('.adm-order', { hasText: 'VTA' }).locator('button', { hasText: 'Editar' }).click(); await espera(350); await campo('Cantidad').fill(String(n)); await enviar() }
    await editar(1)
    ok(await cuadra(1), 'al bajar a 1 unidad, lo devuelto coincide con lo que dice el pedido', (await pedido()).items)
    await editar(6)
    ok(await cuadra(6), 'al subir a 6, salen todas y cada caja cuadra')
    const todo = await cajas()
    ok(todo.negocio === 2000 && todo.reinvertir === 3000 && todo.socios.Ana.caja === 2500, 'con todo vendido, cada caja recupera lo que puso', todo)
    await ir('pedidos'); await page.locator('.adm-order', { hasText: 'VTA' }).locator('button', { hasText: 'Papelera' }).click(); await espera(300); await confirmar()
    ok((await lotes())[0].quedan === 6 && (await cajas()).socios.Ana.caja === 0, 'en la papelera, las unidades vuelven a su lote')
    await ir('papelera'); await page.locator('.adm-trash-row', { hasText: 'VTA' }).locator('button', { hasText: 'Restaurar' }).click(); await quieto()
    ok(await cuadra(6) && JSON.stringify(await cajas()) === JSON.stringify(todo), 'al restaurarlo, todo queda igual que antes')
  })

  await paso('Borrar una compra repartida', async () => {
    const [ana] = await escenario({ capital: 2000, socios: [['Ana', 3000, 50]] })
    await reponer({ cantidad: 5, costo: 1000, varios: { 'Dinero del negocio': 2000, 'Capital de Ana': 3000 } }); await enviar()
    const borrar = async () => { await ir('finanzas'); await page.locator('.adm-lot').first().locator('button', { hasText: 'Borrar compra' }).click(); await espera(300); const t = await page.locator('.layer-confirm[data-state="open"]').innerText(); await confirmar(); return t }
    await vender(2, 1000)
    const t = await borrar(), c = await cajas(), [l] = await lotes()
    ok(/RD\$1,200 al dinero del negocio/.test(t) && /RD\$1,800 al capital de Ana/.test(t), 'avisa cuánto vuelve a cada dinero', t)
    ok(c.negocio === 2000 && c.socios.Ana.capital === 3000 && l.n === 2 && l.quedan === 0, 'con 2 vendidas, vuelve lo de las otras 3 y lo vendido se conserva', { c, l: resumen([l]) })
    await escenario({ capital: 2000, socios: [['Ana', 3000, 50]] })
    await reponer({ cantidad: 5, costo: 1000, varios: { 'Dinero del negocio': 2000, 'Capital de Ana': 3000 } }); await enviar(); await borrar()
    const d = await cajas()
    ok(d.negocio === 2000 && d.socios.Ana.capital === 3000 && !(await lotes()).length, 'sin vender nada, el dinero vuelve entero a los dos', d)
  })

  await paso('Compras y pedidos de antes de este cambio', async () => {
    const [ana] = await escenario({ capital: 3000, socios: [['Ana', 5000, 50]] })
    for (const [fund, partner, q, r] of [['capital', null, 2, 1], ['socio', ana, 3, 2]]) await sql("insert into purchases (product_id, product_name, option, fund, partner_id, quantity, unit_cost, total_cost, remaining_quantity) values ($1, $2, '', $3, $4, $5, $6, $7, $8)", [simple.id, simple.name, fund, partner, q, RD(1000), RD(1000 * q), r])
    await sql('update products set stock = 3 where id = $1', [simple.id])
    const item = { id: Number(simple.id), name: simple.name, price: RD(1500), quantity: 2, cost: RD(1000), partnerShares: [{ partnerId: ana, qty: 1, cost: RD(1000) }] }
    await sql("insert into orders (order_number, customer_name, items, total, status, payment_status) values ('VTA-ANTES', 'Venta de prueba', $1, $2, 'Entregado', 'Pagado')", [JSON.stringify([item]), RD(3000)])
    const antes = await cajas()
    ok(antes.socios.Ana.caja === 3250 && antes.socios.Ana.debe === 250, 'sus cuentas dan lo mismo de siempre', antes)
    await estado('Cancelado')
    ok((await lotes()).map((l) => l.quedan).join() === '2,3', 'al cancelarlo, cada unidad vuelve a un lote de su caja', await lotes())
    await estado('Entregado')
    ok((await lotes()).map((l) => l.quedan).join() === '0,3' && (await cajas()).socios.Ana.caja === 2000, 'al reactivarlo sale del lote más viejo, igual que antes', await cajas())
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
    ok(await capital() === 5500 && luego.socios.Ana.caja === antes.socios.Ana.caja && !luego.socios.Ana.debe && luego.socios.Ana.capital === antes.socios.Ana.capital + 500, 'su capital sube a RD$5,500, queda disponible para comprar, su dinero no cambia y ya no se le debe', { antes, luego })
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
    ok(html.includes('brandName') && !/reinvest|capitalInicial|request_?key|to_?capital|funding|"?sources"?:|partnerShares/i.test(html), 'la página de la tienda no trae el capital, el % ni datos de las cajas')
  })
} finally {
  await browser.close()
  await devolver()
}
console.log(`\n${bien} bien, ${mal} con fallo`)
process.exit(mal ? 1 : 0)
