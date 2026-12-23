// Las cuentas del dinero, sin navegador ni base de datos: miles de compras,
// ventas, cancelaciones y correcciones al azar, y los ejemplos del cliente.
//   node demo/pruebas/cuentas.mjs
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const raiz = fileURLToPath(new URL('../../', import.meta.url))
const { outputFiles } = await build({
  stdin: { contents: "export * from './src/lib/dinero'; export * from './src/lib/inventario'", resolveDir: raiz, loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error',
  // El inventario solo usa la base para leer y guardar: aquí no hace falta.
  plugins: [{ name: 'sin-base', setup(b) { b.onResolve({ filter: /\/db$/ }, () => ({ path: 'db', namespace: 'vacio' })); b.onLoad({ filter: /.*/, namespace: 'vacio' }, () => ({ contents: 'export const db = {}' })) } }],
  external: ['drizzle-orm', 'drizzle-orm/*'], outfile: 'x.mjs',
}).catch((e) => { console.log('  FALLO · no se pudieron preparar las cuentas', e.message); process.exit(1) })
// Se deja al lado para que encuentre drizzle-orm y se borra al terminar.
const { writeFileSync, rmSync } = await import('node:fs')
const temporal = new URL('./_cuentas-temporal.mjs', import.meta.url)
writeFileSync(temporal, outputFiles[0].text)
const m = await import(temporal.href).finally(() => rmSync(temporal))

let bien = 0, mal = 0
const ok = (cond, texto, extra) => { if (cond) { bien += 1; console.log('  bien ·', texto) } else { mal += 1; console.log('  FALLO ·', texto, JSON.stringify(extra)) } }
const RD = (n) => Math.round(n * 100)
const suma = (l, f) => l.reduce((s, x) => s + f(x), 0)

// Un negocio en memoria, con las mismas funciones que usa el servidor.
function negocio({ capital = 0, percent = 70, socios = [] }) {
  const n = { content: { capitalInicial: String(RD(capital)), reinvestPercent: String(percent) }, partners: socios.map(([name, cap, p], i) => ({ id: i + 1, name, capital: RD(cap), percent: p, active: true })), purchases: [], orders: [], expenses: [], producto: { id: 1, name: 'P', stock: 0, cost: 0, options: '', optionStock: false, variantImages: [] }, id: 0 }
  n.dinero = () => m.calcularDinero({ orders: n.orders, purchases: n.purchases, expenses: n.expenses, partners: n.partners, content: n.content })
  n.inventario = (f) => {
    const inv = m.toInventory([n.producto], n.purchases)
    const r = f(inv)
    n.producto = inv.products.get(1); n.purchases = inv.lots
    return r
  }
  n.comprar = (quantity, unitCost, partes) => {
    const [parts] = m.pagarLineas([{ option: '', quantity, unitCost }], partes)
    const uno = parts.length === 1 ? parts[0].fund : ''
    n.purchases.push({ id: ++n.id, productId: 1, option: '', fund: uno ? uno.split(':')[0] : 'mixto', partnerId: m.socioDeCaja(uno) || null, funding: uno ? null : parts.map((p) => ({ ...p, left: p.amount })), quantity, unitCost, totalCost: quantity * unitCost, remainingQuantity: quantity })
    n.producto.stock += quantity
  }
  n.vender = (quantity, price, extra = {}) => {
    const taken = n.inventario((inv) => m.takeStock(inv, 1, '', quantity, 'P'))
    const item = m.withSources({ id: 1, name: 'P', price, quantity, cost: 0, option: '' }, taken)
    const pedido = { status: 'Entregado', paymentStatus: 'Pagado', items: [item], total: price * quantity, ...extra }
    n.orders.push(pedido)
    return pedido
  }
  n.cancelar = (p) => { n.inventario((inv) => m.releaseOrderStock(inv, p.items)); p.status = 'Cancelado' }
  n.reactivar = (p) => { p.items = n.inventario((inv) => m.retakeOrderStock(inv, p.items)); p.status = 'Entregado' }
  n.corregir = (p, quantity) => {
    const [item] = p.items
    const extra = quantity - item.quantity
    const sources = m.lineSources(item)
    const nuevos = n.inventario((inv) => {
      if (extra >= 0) return [...sources, ...m.takeStock(inv, 1, '', extra, 'P')]
      const { kept, removed } = m.removeUnits(sources, -extra)
      m.returnStock(inv, 1, '', removed)
      return kept
    })
    p.items = [m.withSources({ ...item, quantity }, nuevos)]
    p.total = item.price * quantity
  }
  return n
}
const cajasDe = (n) => { const d = n.dinero(); return Object.fromEntries(['capital', 'reinversion', 'retirar', ...n.partners.flatMap((p) => [`socio:${p.id}`, `ganancia:${p.id}`])].map((c) => [c, d.saldo(c)])) }
/** Todo el dinero: lo que se puso, menos compras y gastos, más ventas cobradas. */
const total = (n) => Number(n.content.capitalInicial) + suma(n.partners, (p) => p.capital) - suma(n.expenses.filter((e) => e.toCapital), (e) => e.amount) - suma(n.purchases, (p) => p.totalCost) + suma(n.orders.filter((o) => o.paymentStatus === 'Pagado' && o.status !== 'Cancelado'), (o) => o.total) - suma(n.expenses.filter((e) => !e.toCapital), (e) => e.amount)

console.log('Ejemplos del cliente')
{
  // RD$2,000: 1,500 propios y 500 del socio, una sola unidad.
  const n = negocio({ percent: 100, socios: [['Ana', 5000, 50]] })
  n.orders.push({ status: 'Entregado', paymentStatus: 'Pagado', total: RD(1500), items: [{ price: RD(1500), quantity: 1, cost: 0 }] })
  const antes = cajasDe(n)
  n.comprar(1, RD(2000), [{ fund: 'reinversion', amount: RD(1500) }, { fund: 'socio:1', amount: RD(500) }])
  const compra = cajasDe(n)
  ok(compra.reinversion === 0 && compra['socio:1'] === RD(4500), 'RD$2,000 en una unidad: salen 1,500 de lo propio y 500 del socio', compra)
  const p = n.vender(1, RD(2000))
  ok(JSON.stringify(cajasDe(n)) === JSON.stringify(antes), 'vendida al costo, cada dinero recupera exactamente lo suyo', cajasDe(n))
  n.cancelar(p); n.vender(1, RD(3000))
  const v = cajasDe(n)
  // Gana 1,000: 750 por lo propio (100% suyo) y 250 por el socio (mitad y mitad).
  ok(v.reinversion === RD(1500) && v.retirar === RD(875) && v['socio:1'] === RD(5000) && v['ganancia:1'] === RD(125), 'vendida en RD$3,000: vuelve lo puesto y la ganancia sigue las reglas de cada dinero', v)
}
{
  // RD$3,000: 1,000 reinversión, 500 personal, 1,000 capital del socio, 500 ganancia del socio.
  const n = negocio({ percent: 50, socios: [['Ana', 5000, 50]] })
  n.comprar(1, RD(1000), [{ fund: 'socio:1', amount: RD(1000) }]); n.vender(1, RD(2000))
  n.orders.push({ status: 'Entregado', paymentStatus: 'Pagado', total: RD(2000), items: [{ price: RD(2000), quantity: 1, cost: 0 }] })
  const antes = cajasDe(n)
  ok(antes.reinversion === RD(1000) && antes.retirar === RD(1500) && antes['socio:1'] === RD(5000) && antes['ganancia:1'] === RD(500), 'los cuatro dineros se ven por separado', antes)
  n.comprar(1, RD(3000), [{ fund: 'reinversion', amount: RD(1000) }, { fund: 'retirar', amount: RD(500) }, { fund: 'socio:1', amount: RD(1000) }, { fund: 'ganancia:1', amount: RD(500) }])
  const c = cajasDe(n)
  ok(c.reinversion === 0 && c.retirar === RD(1000) && c['socio:1'] === RD(4000) && c['ganancia:1'] === 0, 'RD$3,000 de cuatro dineros en una sola unidad: a cada uno le baja lo suyo', c)
  const p = n.vender(1, RD(3000))
  ok(JSON.stringify(cajasDe(n)) === JSON.stringify(antes), 'al venderla, los cuatro recuperan lo suyo', cajasDe(n))
  n.cancelar(p)
  ok(JSON.stringify(cajasDe(n)) === JSON.stringify(c), 'al cancelar la venta, vuelve a quedar como después de comprar', cajasDe(n))
}
{
  const pasar = (n) => { const { leQueda } = n.dinero().partnerStats[0]; n.partners[0].capital += leQueda; n.expenses.push({ type: 'socio', partnerId: 1, amount: leQueda, toCapital: true }); return leQueda }
  const n = negocio({ socios: [['Ana', 5000, 50]] })
  n.comprar(1, RD(1000), [{ fund: 'socio:1', amount: RD(1000) }]); const p = n.vender(1, RD(7100))
  const a = cajasDe(n); pasar(n); const b = cajasDe(n)
  ok(a['socio:1'] === RD(5000) && a['ganancia:1'] === RD(3050) && b['socio:1'] === RD(8050) && b['ganancia:1'] === 0, 'pasar RD$3,050 de ganancia: el capital va de 5,000 a 8,050 y la ganancia queda en 0', { a, b })
  ok(suma(Object.values(a), (x) => x) === suma(Object.values(b), (x) => x) && pasar(n) === 0, 'el dinero total no cambia y no queda nada que pasar otra vez')
  n.cancelar(p); const c = cajasDe(n)
  ok(c['socio:1'] === RD(4000) && c['ganancia:1'] === 0, 'si luego se cancela esa venta, no queda dinero inventado', c)
  // Como en los datos de antes: compras con las dos cosas juntas, más grandes que su capital.
  const h = negocio({ socios: [['Ana', 5000, 50]] })
  h.comprar(1, RD(5000), [{ fund: 'socio:1', amount: RD(5000) }]); h.vender(1, RD(11100))
  h.comprar(1, RD(7000), [{ fund: 'socio:1', amount: RD(7000) }])
  const s = h.dinero().partnerStats[0], x = cajasDe(h)
  ok(s.leQueda === RD(3050) && x['socio:1'] === 0 && x['ganancia:1'] === RD(1050), 'compras de antes mayores que su capital: no sale en negativo ni deja gastar de más', x)
  pasar(h); const y = cajasDe(h)
  ok(h.partners[0].capital === RD(8050) && y['socio:1'] === RD(1050) && y['ganancia:1'] === 0, 'y aun así se le puede pasar toda su ganancia a capital', y)
}

console.log('Cambiar el % que se reinvierte')
{
  const malos = []
  let casos = 0
  for (const antes of [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100]) for (const ganancia of [4000, 12000, 20001]) for (const luego of [[25], [0, 100, 25], [60, 25, 40]]) {
    casos += 1
    const n = negocio({ percent: antes })
    n.orders.push({ status: 'Entregado', paymentStatus: 'Pagado', total: RD(ganancia), items: [{ price: RD(ganancia), quantity: 1, cost: 0 }] })
    // Se gastó todo: lo de reinvertir en mercancía y lo personal en retiros.
    const lleno = cajasDe(n)
    if (lleno.reinversion) n.comprar(1, lleno.reinversion, [{ fund: 'reinversion', amount: lleno.reinversion }])
    if (lleno.retirar) n.expenses.push({ type: 'personal', amount: lleno.retirar })
    for (const nuevo of luego) {
      const viejo = m.porcentajeGuardado(n.content.reinvestPercent)
      if (nuevo !== viejo) for (const o of n.orders) o.reinvestPercent ??= viejo
      n.content.reinvestPercent = String(nuevo)
      const c = cajasDe(n)
      if (c.reinversion !== 0 || c.retirar !== 0) malos.push({ antes, nuevo, ganancia, c })
    }
    // Lo que se gane después sí usa el % nuevo.
    n.orders.push({ status: 'Entregado', paymentStatus: 'Pagado', total: RD(100), items: [{ price: RD(100), quantity: 1, cost: 0 }] })
    if (cajasDe(n).reinversion !== RD(luego.at(-1))) malos.push({ antes, luego, nueva: cajasDe(n) })
  }
  ok(!malos.length, `con todo gastado, cambiar el % no hace aparecer dinero (${casos} secuencias, desde 14 porcentajes)`, malos.slice(0, 3))
}

console.log('Operaciones al azar')
{
  let semilla = 20261221
  const azar = (a, b) => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return a + Math.floor((semilla / 2147483648) * (b - a + 1)) }
  const errores = { total: 0, lotes: 0, compra: 0, vuelta: 0, final: 0, existencias: 0 }
  let ops = 0, mixtas = 0, primero
  const anotar = (tipo, dato) => { errores[tipo] += 1; primero ??= { tipo, ...dato } }
  for (let r = 0; r < 400; r += 1) {
    const n = negocio({ capital: azar(500, 9000), percent: azar(0, 100), socios: [['Ana', azar(0, 6000), azar(0, 100)], ['Luis', azar(0, 6000), 50]] })
    for (let i = 0; i < 40; i += 1) {
      ops += 1
      const que = azar(1, 10), vivos = n.orders.filter((o) => o.status !== 'Cancelado'), pedido = n.orders[azar(0, Math.max(0, n.orders.length - 1))]
      if (que <= 4) {
        const con = Object.entries(cajasDe(n)).filter(([, v]) => v > 0)
        const cantidad = azar(1, 6), costo = azar(1, 60000)
        // Monto libre de cada caja hasta cubrir la compra.
        let falta = cantidad * costo
        const partes = []
        while (con.length && falta > 0) { const [[fund, hay]] = con.splice(azar(0, con.length - 1), 1); const amount = con.length && azar(0, 1) ? azar(1, Math.min(hay, falta)) : Math.min(hay, falta); partes.push({ fund, amount }); falta -= amount }
        if (falta > 0) continue
        const antes = cajasDe(n)
        n.comprar(cantidad, costo, partes)
        if (partes.length > 1) mixtas += 1
        const luego = cajasDe(n)
        if (partes.some((p) => luego[p.fund] !== antes[p.fund] - p.amount) || Object.entries(luego).some(([k, v]) => v < 0 && v < antes[k])) anotar('compra', { antes, luego, partes })
      } else if (que <= 7) { if (n.producto.stock > 0) n.vender(azar(1, n.producto.stock), azar(1, 90000), azar(0, 4) ? {} : { paymentStatus: 'Pendiente' }) }
      else if (que === 8 && vivos.length) {
        // Cancelar y reactivar enseguida tiene que dejarlo todo igual.
        const o = vivos.at(-1), foto = JSON.stringify([cajasDe(n), n.purchases])
        n.cancelar(o); n.reactivar(o)
        const exacto = o === n.orders.at(-1) && n.orders.every((x) => !x.tocado)
        if (exacto && JSON.stringify([cajasDe(n), n.purchases]) !== foto && n.purchases.every((l, k) => k === n.purchases.length - 1 || l.remainingQuantity === 0)) anotar('vuelta', {})
      } else if (que === 9 && pedido && pedido.status !== 'Cancelado') { pedido.tocado = true; n.cancelar(pedido) }
      else if (que === 10 && vivos.length) { const o = vivos[azar(0, vivos.length - 1)]; o.tocado = true; n.corregir(o, azar(1, o.items[0].quantity + n.producto.stock)) }
      if (suma(Object.values(cajasDe(n)), (x) => x) !== total(n)) anotar('total', { cajas: cajasDe(n), total: total(n) })
      if (n.producto.stock !== suma(n.purchases, (l) => l.remainingQuantity)) anotar('existencias', {})
      // Lo que falta por vender de cada caja en cada lote cuadra con los pedidos.
      for (const l of n.purchases) {
        const vendidas = n.orders.filter((o) => o.status !== 'Cancelado').flatMap((o) => o.items[0].sources).filter((s) => s.lot === l.id)
        if (suma(vendidas, (s) => s.qty) !== l.quantity - l.remainingQuantity) anotar('lotes', { l })
        for (const a of m.aportesDelLote(l)) if (a.left < 0 || a.amount - a.left !== suma(vendidas.flatMap((s) => s.parts).filter((p) => p.fund === a.fund), (p) => p.amount)) anotar('lotes', { l, a })
      }
    }
    for (const o of n.orders) if (o.status !== 'Cancelado') n.cancelar(o)
    if (n.purchases.some((l) => l.remainingQuantity !== l.quantity || m.aportesDelLote(l).some((a) => a.left !== a.amount))) anotar('final', {})
  }
  ok(!errores.compra, `cada compra baja exactamente lo elegido y no deja saldos en rojo (${mixtas} con varios dineros)`, primero)
  ok(!errores.total, `en ${ops} operaciones no aparece ni se pierde un centavo`, primero)
  ok(!errores.lotes && !errores.existencias, 'los lotes, las existencias y los pedidos cuadran siempre, caja por caja', primero)
  ok(!errores.vuelta, 'cancelar y reactivar el último pedido lo deja todo igual', primero)
  ok(!errores.final, 'al cancelarlo todo, cada lote queda como se compró', primero)
}

console.log(`\n${bien} bien, ${mal} con fallo`)
process.exit(mal ? 1 : 0)
