// ───────────────────────────────────────────────────────────────────────
// INVENTARIO — existencias, lotes (FIFO) y de qué dinero salió cada unidad.
//
// Todo lo que mueve unidades (pedidos, ventas por fuera, cancelar, editar,
// reponer…) trabaja igual:
//   1. LEER: los productos y sus lotes, en un solo viaje (`loadInventory`).
//   2. CALCULAR en memoria: sacar o devolver unidades (`takeStock`,
//      `returnStock`). Aquí todavía no se guarda nada.
//   3. GUARDAR todo junto (`saveTogether`): las existencias, los lotes y el
//      pedido van en una sola transacción. O queda todo, o no queda nada.
//
// Antes de escribir, la base de datos comprueba que nadie cambió esas mismas
// existencias mientras se calculaba (otro cliente comprando a la vez, por
// ejemplo). Si cambiaron, no se guarda nada: se vuelve a leer y a calcular.
// Así no se vende dos veces la última unidad ni se pierden unidades a medias.
// ───────────────────────────────────────────────────────────────────────
import { eq, inArray, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { db } from '../../db'
import { orders, products, purchases } from '../../db/schema'
import { cajaDelLote, cajasDeLinea, sacarAportes, splitByWeight } from './dinero'
import type { Aporte, Origen } from './dinero'
import { lineName, normalizeVariants, optionStock, parseOptions, resolveOption, tracksOptionStock } from './variants'

type PartnerShare = { partnerId: number; qty: number; cost: number }
export type OrderItem = { id: number; name: string; price: number; quantity: number; cost: number; option?: string; warranty?: string; reinvCost?: number; reinvQty?: number; partnerShares?: PartnerShare[]; sources?: Origen[] }
export type ProductRow = typeof products.$inferSelect
export type PurchaseRow = typeof purchases.$inferSelect
type OrderRow = typeof orders.$inferSelect

// ───────────────────────────────────────────────────────────────────────
// ORÍGENES — cada unidad vendida salió de un lote, y ese lote lo pagó una o
// varias cajas (ver `Caja` en dinero.ts). Una línea de pedido guarda en
// `sources` de qué lotes salieron sus unidades y cuánto había puesto cada caja
// en ellas: así, al cancelar o corregir, cada unidad vuelve a SU lote y cada
// peso a SU caja, sin aproximar.
// ───────────────────────────────────────────────────────────────────────

/** Los orígenes de una línea ya guardada. Las ventas de antes no los tienen:
 * se sabe de qué caja salió cada unidad, pero no de qué lote (`lot: -1`). */
export function lineSources(item: OrderItem): Origen[] {
  if (item.sources) return item.sources.map((source) => ({ ...source, parts: source.parts.map((part) => ({ ...part })) }))
  return cajasDeLinea(item).map((caja) => ({ lot: -1, qty: caja.units, parts: [{ fund: caja.fund, amount: Math.max(0, caja.cost) }] }))
}

const costOf = (sources: Origen[]) => sources.reduce((sum, source) => sum + source.parts.reduce((acc, part) => acc + part.amount, 0), 0)

/** Línea de pedido con sus orígenes y su costo por unidad. También deja los
 * campos de antes (`reinvQty`, `partnerShares`…) para las unidades de una sola
 * caja: si hubiera que volver a la versión anterior, los seguiría entendiendo. */
export function withSources(item: OrderItem, sources: Origen[]): OrderItem {
  const { reinvCost: _reinvCost, reinvQty: _reinvQty, partnerShares: _partnerShares, sources: _sources, ...rest } = item
  const next: OrderItem = { ...rest, cost: Math.round(costOf(sources) / Math.max(1, item.quantity)) }
  const partners = new Map<number, PartnerShare>()
  for (const { qty, parts } of sources) {
    if (parts.length !== 1) continue
    const [{ fund, amount }] = parts
    if (fund === 'reinversion') { next.reinvCost = (next.reinvCost ?? 0) + amount; next.reinvQty = (next.reinvQty ?? 0) + qty }
    else if (fund.startsWith('socio:')) {
      const partnerId = Number(fund.slice(6))
      const share = partners.get(partnerId) ?? { partnerId, qty: 0, cost: 0 }
      partners.set(partnerId, { partnerId, qty: share.qty + qty, cost: share.cost + amount })
    }
  }
  if (partners.size) next.partnerShares = [...partners.values()]
  // Una venta de antes que no cambió se queda como estaba.
  if (sources.some((source) => source.lot >= 0)) next.sources = sources
  return next
}

/** Aparta `quantity` unidades de un origen, con su parte exacta del dinero. */
function cutSource(source: Origen, quantity: number): Origen {
  const total = source.parts.reduce((sum, part) => sum + part.amount, 0)
  const cut = { lot: source.lot, qty: quantity, parts: sacarAportes(source.parts, quantity >= source.qty ? total : Math.round((total * quantity) / source.qty)) }
  source.qty -= quantity
  return cut
}

/** Quita `quantity` unidades de unos orígenes (las que se quitan salen de la
 * lista). Primero las últimas que salieron del inventario; las de antes de
 * guardar el lote, repartidas entre sus cajas en proporción. */
export function removeUnits(sources: Origen[], quantity: number): { kept: Origen[]; removed: Origen[] } {
  const kept = sources.map((source) => ({ ...source, parts: source.parts.map((part) => ({ ...part })) }))
  const removed: Origen[] = []
  let left = quantity
  for (const source of [...kept].reverse()) {
    if (source.lot < 0 || left <= 0) continue
    const take = Math.min(left, source.qty)
    removed.push(cutSource(source, take))
    left -= take
  }
  const old = kept.filter((source) => source.lot < 0)
  const takes = splitByWeight(Math.min(left, old.reduce((sum, source) => sum + source.qty, 0)), old.map((source) => source.qty))
  old.forEach((source, index) => { if (takes[index] > 0) removed.push(cutSource(source, takes[index])) })
  return { kept: kept.filter((source) => source.qty > 0), removed }
}

/** Reparte unos orígenes entre varias líneas del mismo producto y opción. */
export function dealSources(sources: Origen[], quantities: number[]): Origen[][] {
  const queue = sources.map((source) => ({ ...source, parts: source.parts.map((part) => ({ ...part })) }))
  return quantities.map((quantity) => {
    const line: Origen[] = []
    let left = quantity
    while (left > 0 && queue.length) {
      const take = Math.min(left, queue[0].qty)
      line.push(cutSource(queue[0], take))
      left -= take
      if (queue[0].qty <= 0) queue.shift()
    }
    return line
  })
}

// ───────────────────────────────────────────────────────────────────────
// LEER
// ───────────────────────────────────────────────────────────────────────

/** Una copia en memoria de unos productos y sus lotes. `takeStock` y
 * `returnStock` la van cambiando; `before` guarda cómo estaba todo al leer,
 * para comprobarlo antes de guardar. Los lotes van del más viejo al más nuevo. */
export type Inventory = {
  products: Map<number, ProductRow>
  lots: PurchaseRow[]
  before: { products: Map<number, ProductRow>; lots: Map<number, PurchaseRow> }
}

const uniqueIds = (ids: number[]) => [...new Set(ids.filter((id) => Number.isInteger(id)))]

/** Las dos consultas del inventario, para juntarlas con otras en un viaje. */
export function inventoryReads(ids: number[]) {
  const list = uniqueIds(ids).concat(0)
  return [
    db.select().from(products).where(inArray(products.id, list)),
    db.select().from(purchases).where(inArray(purchases.productId, list)).orderBy(purchases.createdAt, purchases.id),
  ] as const
}

export function toInventory(productRows: ProductRow[], lotRows: PurchaseRow[]): Inventory {
  return {
    products: new Map(productRows.map((row) => [row.id, { ...row }])),
    lots: lotRows.map((row) => ({ ...row })),
    before: { products: new Map(productRows.map((row) => [row.id, row])), lots: new Map(lotRows.map((row) => [row.id, row])) },
  }
}

export async function loadInventory(ids: number[]): Promise<Inventory> {
  const [productRows, lotRows] = await db.batch([...inventoryReads(ids)])
  return toInventory(productRows, lotRows)
}

// ───────────────────────────────────────────────────────────────────────
// CALCULAR (en memoria)
//
// Cada compra registrada es un "lote" con su propio costo. Al vender, se
// saca primero del lote más viejo que todavía tenga unidades (FIFO: el
// primero que entra es el primero que sale). Si el producto lleva cantidad
// por opción, una venta de "negro/amarillo" solo sale de los lotes de esa
// opción o de los lotes generales (sin opción, ej. compras de antes de
// separar por opción) — nunca del lote de otra opción.
// ───────────────────────────────────────────────────────────────────────

/** Lotes de los que puede salir (o a los que puede volver) una unidad de
 * esa opción, del más viejo al más nuevo. */
function lotsFor(inventory: Inventory, product: ProductRow, option: string): PurchaseRow[] {
  const byOption = tracksOptionStock(product) && option
  return inventory.lots.filter((lot) => lot.productId === product.id && (!byOption || lot.option === option || lot.option === ''))
}

/** Costo a usar si se vende algo que no tiene lote registrado detrás (ej.
 * stock que ya existía antes de activar Finanzas): el último costo
 * conocido de esa opción o, si no hay, el costo actual del producto. */
function fallbackCost(inventory: Inventory, product: ProductRow, option: string): number {
  if (tracksOptionStock(product) && option) {
    const last = inventory.lots.filter((lot) => lot.productId === product.id && lot.option === option).at(-1)
    if (last) return last.unitCost
  }
  return product.cost
}

/** El "costo actual" del producto es el del próximo lote que se va a
 * vender (FIFO), no un promedio. Si ya no quedan lotes con unidades, se deja
 * como está. */
export function syncCurrentCost(inventory: Inventory, productId: number) {
  const product = inventory.products.get(productId)
  const next = inventory.lots.find((lot) => lot.productId === productId && lot.remainingQuantity > 0)
  if (product && next) product.cost = next.unitCost
}

/** Saca unidades de un lote y dice cuánto había puesto cada caja en ellas. */
export function takeFromLot(lot: PurchaseRow, quantity: number): Aporte[] {
  const amount = quantity * lot.unitCost
  lot.remainingQuantity -= quantity
  if (!lot.funding?.length) return [{ fund: cajaDelLote(lot), amount }]
  const left = lot.funding.map((part) => ({ fund: part.fund, amount: part.left }))
  const taken = sacarAportes(left, amount)
  lot.funding = lot.funding.map((part, index) => ({ ...part, left: left[index].amount }))
  return taken
}

/** Devuelve unidades a un lote. `parts` es lo que había puesto cada caja en
 * ellas; si no se sabe, se devuelve en proporción a lo ya vendido. */
function putInLot(lot: PurchaseRow, quantity: number, parts?: Aporte[]) {
  lot.remainingQuantity += quantity
  if (!lot.funding?.length) return
  const back = parts ?? sacarAportes(lot.funding.map((part) => ({ fund: part.fund, amount: part.amount - part.left })), quantity * lot.unitCost)
  lot.funding = lot.funding.map((part) => ({ ...part, left: part.left + (back.find((item) => item.fund === part.fund)?.amount ?? 0) }))
}

// Consume del lote más viejo primero (FIFO) para vender `quantity` unidades y
// devuelve de qué lotes salieron y qué cajas los habían pagado. Si no hay
// suficiente cantidad registrada en lotes, usa fallbackCost para lo que falte
// (como dinero del negocio), para no bloquear la venta.
function consumeFifoCost(inventory: Inventory, product: ProductRow, option: string, quantity: number): Origen[] {
  let remaining = quantity
  const taken: Origen[] = []
  for (const lot of lotsFor(inventory, product, option)) {
    if (remaining <= 0) break
    const take = Math.min(remaining, Math.max(0, lot.remainingQuantity))
    if (take <= 0) continue
    taken.push({ lot: lot.id, qty: take, parts: takeFromLot(lot, take) })
    remaining -= take
  }
  if (remaining > 0) taken.push({ lot: 0, qty: remaining, parts: [{ fund: 'capital', amount: remaining * fallbackCost(inventory, product, option) }] })
  syncCurrentCost(inventory, product.id)
  return taken
}

/** Devuelve unidades a los lotes de los que salieron (pedido cancelado o
 * editado a menos unidades). Las que no tenían lote no vuelven a ninguno. De
 * las ventas de antes solo se sabe la caja: van al lote más reciente de esa
 * caja que ya se había empezado a vender y luego a los anteriores (el reverso
 * de consumeFifoCost); lo que no quepa va a cualquier lote con espacio. */
function returnToFifo(inventory: Inventory, product: ProductRow, option: string, sources: Origen[]) {
  let left = 0
  const old: Origen[] = []
  for (const source of sources) {
    if (source.lot === 0) continue
    const lot = inventory.lots.find((item) => item.id === source.lot && item.productId === product.id)
    if (lot && lot.quantity - lot.remainingQuantity >= source.qty) putInLot(lot, source.qty, source.parts)
    else old.push(source)
  }
  const lots = lotsFor(inventory, product, option).filter((lot) => lot.remainingQuantity < lot.quantity).reverse()
  const fill = (list: PurchaseRow[], amount: number) => {
    let remaining = amount
    for (const lot of list) {
      if (remaining <= 0) break
      const add = Math.min(lot.quantity - lot.remainingQuantity, remaining)
      if (add <= 0) continue
      putInLot(lot, add)
      remaining -= add
    }
    return remaining
  }
  for (const source of old) left += fill(lots.filter((lot) => !lot.funding?.length && source.parts.some((part) => part.fund === cajaDelLote(lot))), source.qty)
  fill(lots, left)
}

/** Suma (delta > 0) o resta (delta < 0) unidades al inventario. Si el
 * producto lleva cantidad por opción, cambia la de esa opción y el total
 * del producto se recalcula como la suma de todas. */
export function changeStock(inventory: Inventory, productId: number, option: string, delta: number) {
  const product = inventory.products.get(productId)
  if (!delta || !product) return
  if (tracksOptionStock(product)) {
    // Una opción que ya no existe (se borró del producto) no tiene dónde
    // guardar unidades: se ignora.
    if (!option || !parseOptions(product.options).includes(option)) return
    product.variantImages = normalizeVariants(product).map((entry) => (entry.option === option ? { ...entry, stock: Math.max(0, (entry.stock ?? 0) + delta) } : entry))
    product.stock = product.variantImages.reduce((sum, entry) => sum + (entry.stock ?? 0), 0)
    return
  }
  product.stock = Math.max(0, product.stock + delta)
}

/** Saca `quantity` unidades del inventario (FIFO) y devuelve de qué lotes
 * salieron. Falla con un mensaje claro si no hay suficientes. */
export function takeStock(inventory: Inventory, productId: number, option: string, quantity: number, label: string): Origen[] {
  if (quantity <= 0) return []
  const product = inventory.products.get(productId)
  if (!product) throw new Error(`El producto ${label} ya no existe.`)
  if (tracksOptionStock(product) && !option) throw new Error(`Elige la opción (color/diseño) de ${product.name}.`)
  const available = optionStock(product, option)
  if (available < quantity) throw new Error(`No hay suficientes unidades de ${label} (quedan ${available}).`)
  const taken = consumeFifoCost(inventory, product, option, quantity)
  changeStock(inventory, productId, option, -quantity)
  return taken
}

/** Devuelve unas unidades al inventario y a los lotes de los que salieron. */
export function returnStock(inventory: Inventory, productId: number, option: string, sources: Origen[]) {
  const quantity = sources.reduce((sum, source) => sum + source.qty, 0)
  if (quantity <= 0) return
  const product = inventory.products.get(productId)
  if (!product) return // el producto se eliminó definitivamente: no hay a dónde devolver
  returnToFifo(inventory, product, option, sources)
  changeStock(inventory, productId, option, quantity)
  syncCurrentCost(inventory, productId)
}

/** Revisa, ANTES de tocar nada, que alcance el inventario para todas las
 * líneas juntas. Suma por "cajón": el producto entero, o cada opción por
 * separado si el producto lleva cantidad por opción (dos líneas del mismo
 * producto sin cantidad por opción comparten el mismo cajón). */
export function checkAvailability(inventory: Inventory, lines: Array<{ productId: number; option: string; quantity: number }>) {
  const totals = new Map<string, { product: ProductRow; option: string; quantity: number }>()
  for (const line of lines) {
    if (line.quantity <= 0) continue
    const product = inventory.products.get(line.productId)
    if (!product) throw new Error('Uno de los productos ya no existe.')
    const tracking = tracksOptionStock(product)
    if (tracking && !line.option) throw new Error(`Elige la opción (color/diseño) de ${product.name}.`)
    const key = tracking ? `${product.id}::${line.option}` : `${product.id}`
    const current = totals.get(key)
    totals.set(key, { product, option: tracking ? line.option : '', quantity: (current?.quantity ?? 0) + line.quantity })
  }
  for (const { product, option, quantity } of totals.values()) {
    const available = optionStock(product, option)
    if (available < quantity) throw new Error(`No hay suficientes unidades de ${lineName(product.name, option)} (quedan ${available}).`)
  }
}

/** Opción de una línea de pedido: la guardada o, en pedidos viejos, la que
 * viene en el nombre ("Producto — opción"). */
export function itemOption(inventory: Inventory, item: { id: number; name: string; option?: string }) {
  const product = inventory.products.get(item.id)
  return product ? resolveOption(product, item.option, item.name) : String(item.option || '')
}

/** Devuelve al inventario (y a su lote/caja) las unidades de un pedido. */
export function releaseOrderStock(inventory: Inventory, items: OrderItem[]) {
  for (const item of items) returnStock(inventory, item.id, itemOption(inventory, item), lineSources(item))
}

/** Vuelve a sacar del inventario las unidades de un pedido (si todavía hay).
 * El costo y de qué dinero salió se recalculan: pueden salir de otros lotes. */
export function retakeOrderStock(inventory: Inventory, items: OrderItem[]): OrderItem[] {
  if (items.some((item) => !inventory.products.has(item.id))) throw new Error('Uno de los productos de este pedido ya no existe; no se puede reactivar.')
  const lines = items.map((item) => ({ productId: item.id, option: itemOption(inventory, item), quantity: item.quantity }))
  checkAvailability(inventory, lines)
  return items.map((item, index) => {
    const { option } = lines[index]
    return withSources({ ...item, option }, takeStock(inventory, item.id, option, item.quantity, item.name))
  })
}

// ───────────────────────────────────────────────────────────────────────
// GUARDAR
// ───────────────────────────────────────────────────────────────────────
type Write = BatchItem<'pg'>

/** Un intento ya calculado: qué guardar y qué tiene que seguir igual que
 * cuando se leyó. */
export type Step<T> = {
  inventory?: Inventory
  /** Pedido que se va a cambiar (como se leyó). */
  order?: OrderRow
  /** Producto que se va a editar a mano (como se leyó): sus cantidades. */
  product?: ProductRow
  writes?: Write[]
  /** Consultas que reservan algo más antes de comprobar (ver cajas.ts). */
  locks?: Write[]
  /** Otras condiciones que tienen que seguir cumpliéndose al guardar. */
  checks?: SQL[]
  /** Respuesta final. Recibe lo que devolvió la última escritura. */
  done: (saved: unknown) => T
}

// Palabra que aparece en el error de la base de datos cuando algo cambió
// mientras se calculaba (ver `stillTheSame`).
const CLASH = 'JB_CHOQUE'
const MAX_ATTEMPTS = 12

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Consulta que falla a propósito si alguna condición ya no se cumple: al
 * fallar, la base de datos deshace la transacción entera. */
function stillTheSame(conditions: SQL[]): Write {
  return db.execute(sql`select case when ${sql.join(conditions, sql` and `)} then 1 else (${CLASH} || ' ' || now()::text)::int end`)
}

/** ¿Falló porque otra persona movió lo mismo a la vez (o porque ese número
 * de pedido ya existía)? Entonces basta con volver a intentarlo. */
function isClash(error: unknown): boolean {
  for (let current = error as { message?: string; code?: string; constraint?: string; cause?: unknown } | undefined, depth = 0; current && depth < 4; current = current.cause as typeof current, depth += 1) {
    if (current.message?.includes(CLASH) || current.code === '40001' || current.code === '40P01') return true
    if (current.code === '23505' && `${current.constraint ?? ''} ${current.message ?? ''}`.includes('order_number')) return true
  }
  return false
}

/** El producto sigue con las mismas cantidades que cuando se leyó. */
function sameStock(row: ProductRow, byOption: boolean): SQL {
  const options = byOption ? sql` and ${products.variantImages} = ${JSON.stringify(row.variantImages)}::jsonb` : sql``
  return sql`exists (select 1 from ${products} where ${products.id} = ${row.id} and ${products.stock} = ${row.stock} and ${products.optionStock} = ${row.optionStock}${options})`
}

function batchFor(step: Step<unknown>): Write[] {
  const { inventory, order, product } = step
  const locks: Write[] = [...(step.locks ?? [])]
  const checks: SQL[] = [...(step.checks ?? [])]
  const changes: Write[] = []
  if (order) {
    locks.push(db.select({ id: orders.id }).from(orders).where(eq(orders.id, order.id)).for('update'))
    checks.push(sql`exists (select 1 from ${orders} where ${orders.id} = ${order.id} and ${orders.status} = ${order.status} and ${orders.paymentStatus} = ${order.paymentStatus} and (${orders.deletedAt} is null) = ${order.deletedAt === null} and ${orders.items} = ${JSON.stringify(order.items)}::jsonb)`)
  }
  if (product) {
    locks.push(db.select({ id: products.id }).from(products).where(eq(products.id, product.id)).for('update'))
    checks.push(sameStock(product, true))
  }
  if (inventory) {
    const changedProducts = [...inventory.products.values()].filter((row) => {
      const old = inventory.before.products.get(row.id)!
      return row.stock !== old.stock || row.cost !== old.cost || !sameJson(row.variantImages, old.variantImages)
    }).sort((a, b) => a.id - b.id)
    const changedLots = inventory.lots.filter((row) => row.remainingQuantity !== inventory.before.lots.get(row.id)!.remainingQuantity).sort((a, b) => a.id - b.id)
    // Siempre se reservan en el mismo orden (productos, luego lotes, por
    // número), para que dos pedidos a la vez no se queden esperando uno al otro.
    if (changedProducts.length) locks.push(db.select({ id: products.id }).from(products).where(inArray(products.id, changedProducts.map((row) => row.id))).orderBy(products.id).for('update'))
    if (changedLots.length) locks.push(db.select({ id: purchases.id }).from(purchases).where(inArray(purchases.id, changedLots.map((row) => row.id))).orderBy(purchases.id).for('update'))
    for (const row of changedProducts) {
      const old = inventory.before.products.get(row.id)!
      const byOption = !sameJson(row.variantImages, old.variantImages)
      checks.push(sameStock(old, byOption))
      changes.push(db.update(products).set({ stock: row.stock, cost: row.cost, ...(byOption ? { variantImages: row.variantImages } : {}) }).where(eq(products.id, row.id)))
    }
    for (const row of changedLots) {
      const old = inventory.before.lots.get(row.id)!
      checks.push(sql`exists (select 1 from ${purchases} where ${purchases.id} = ${row.id} and ${purchases.quantity} = ${old.quantity} and ${purchases.remainingQuantity} = ${old.remainingQuantity} and ${purchases.funding} is not distinct from ${old.funding ? JSON.stringify(old.funding) : null}::jsonb)`)
      changes.push(db.update(purchases).set({ remainingQuantity: row.remainingQuantity, funding: row.funding }).where(eq(purchases.id, row.id)))
    }
  }
  return [...locks, ...(checks.length ? [stillTheSame(checks)] : []), ...changes, ...(step.writes ?? [])]
}

/** Lee y calcula con `attempt` y lo guarda todo en una sola transacción. Si
 * otra persona cambió lo mismo mientras tanto, no guarda nada y lo vuelve a
 * intentar con los datos nuevos. */
export async function saveTogether<T>(attempt: () => Promise<Step<T>>): Promise<T> {
  for (let turn = 1; turn <= MAX_ATTEMPTS; turn += 1) {
    const step = await attempt()
    const batch = batchFor(step as Step<unknown>)
    if (!batch.length) return step.done(undefined)
    try {
      const saved = await db.batch(batch as [Write, ...Write[]])
      return step.done(saved.at(-1))
    } catch (error) {
      if (!isClash(error)) throw error
      // Una espera corta y al azar, para que no vuelvan a chocar los mismos.
      await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 30 * turn))
    }
  }
  throw new Error('Varias personas están pidiendo lo mismo en este momento. Espera unos segundos y toca otra vez.')
}
