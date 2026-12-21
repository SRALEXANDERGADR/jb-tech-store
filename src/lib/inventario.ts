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
import { lineName, normalizeVariants, optionStock, parseOptions, resolveOption, tracksOptionStock } from './variants'

type PartnerShare = { partnerId: number; qty: number; cost: number }
export type OrderItem = { id: number; name: string; price: number; quantity: number; cost: number; option?: string; warranty?: string; reinvCost?: number; reinvQty?: number; partnerShares?: PartnerShare[] }
export type ProductRow = typeof products.$inferSelect
export type PurchaseRow = typeof purchases.$inferSelect
type OrderRow = typeof orders.$inferSelect

// ───────────────────────────────────────────────────────────────────────
// CAJAS — cada unidad vendida salió de un lote pagado con una "caja": el
// dinero del negocio ('capital'), el dinero para reinvertir ('reinversion')
// o el dinero de un socio ('socio:<id>'). Una línea de pedido guarda cuántas
// unidades (y cuánto costaron EN TOTAL) salieron de cada caja que no sea la
// del negocio; el resto es del negocio.
// ───────────────────────────────────────────────────────────────────────
export type Share = { key: string; qty: number; cost: number }

/** Lo que costaron unas unidades vendidas: el total y lo que salió de cada
 * caja que no es la del negocio. */
export type TakenCost = { cost: number; shares: Share[] }

function fundKey(batch: Pick<PurchaseRow, 'fund' | 'partnerId'>) {
  if (batch.fund === 'reinversion') return 'reinversion'
  if (batch.fund === 'socio' && batch.partnerId) return `socio:${batch.partnerId}`
  return 'capital'
}

export function addShare(shares: Share[], key: string, qty: number, cost: number) {
  if (key === 'capital' || qty <= 0) return
  const found = shares.find((share) => share.key === key)
  if (found) { found.qty += qty; found.cost += cost } else shares.push({ key, qty, cost })
}

/** Las cajas de una línea de pedido ya guardada. */
export function lineShares(item: OrderItem): Share[] {
  const shares: Share[] = []
  addShare(shares, 'reinversion', Math.min(item.quantity, Math.max(0, item.reinvQty ?? 0)), Math.max(0, item.reinvCost ?? 0))
  for (const part of item.partnerShares ?? []) addShare(shares, `socio:${part.partnerId}`, Math.max(0, part.qty), Math.max(0, part.cost))
  return shares
}

/** Línea de pedido con sus cajas (solo se guarda lo que haya). */
export function withShares(item: OrderItem, shares: Share[]): OrderItem {
  const { reinvCost: _reinvCost, reinvQty: _reinvQty, partnerShares: _partnerShares, ...rest } = item
  const next: OrderItem = { ...rest }
  const reinv = shares.find((share) => share.key === 'reinversion')
  if (reinv && reinv.qty > 0) { next.reinvCost = reinv.cost; next.reinvQty = reinv.qty }
  const partnerShares = shares.filter((share) => share.key.startsWith('socio:') && share.qty > 0)
    .map((share) => ({ partnerId: Number(share.key.slice(6)), qty: share.qty, cost: share.cost }))
  if (partnerShares.length) next.partnerShares = partnerShares
  return next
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

// Consume del lote más viejo primero (FIFO) para vender `quantity`
// unidades y devuelve el costo total (centavos) de esa cantidad, y cuánto
// de eso salió de cada caja (reinversión o socios). Si no hay
// suficiente cantidad registrada en lotes, usa fallbackCost para lo que
// falte (como dinero del negocio), para no bloquear la venta.
function consumeFifoCost(inventory: Inventory, product: ProductRow, option: string, quantity: number): TakenCost {
  let remaining = quantity
  const taken: TakenCost = { cost: 0, shares: [] }
  for (const lot of lotsFor(inventory, product, option)) {
    if (remaining <= 0) break
    const take = Math.min(remaining, Math.max(0, lot.remainingQuantity))
    if (take <= 0) continue
    taken.cost += take * lot.unitCost
    addShare(taken.shares, fundKey(lot), take, take * lot.unitCost)
    remaining -= take
    lot.remainingQuantity -= take
  }
  if (remaining > 0) taken.cost += remaining * fallbackCost(inventory, product, option)
  syncCurrentCost(inventory, product.id)
  return taken
}

/** Devuelve unidades a los lotes de los que salieron (pedido cancelado o
 * editado a menos unidades): primero al lote más reciente que ya se había
 * empezado a vender, luego a los anteriores — el reverso de consumeFifoCost.
 * Las unidades de cada caja (`shares`: reinversión o un socio) vuelven a
 * lotes de esa misma caja, y las demás a lotes del negocio; lo que no quepa
 * ahí va a cualquier lote con espacio. */
function returnToFifo(inventory: Inventory, product: ProductRow, option: string, quantity: number, shares: Share[]) {
  const lots = lotsFor(inventory, product, option).filter((lot) => lot.remainingQuantity < lot.quantity).reverse()
  const fill = (list: PurchaseRow[], amount: number) => {
    let remaining = amount
    for (const lot of list) {
      if (remaining <= 0) break
      const add = Math.min(lot.quantity - lot.remainingQuantity, remaining)
      if (add <= 0) continue
      lot.remainingQuantity += add
      remaining -= add
    }
    return remaining
  }
  let left = 0
  let pending = quantity
  for (const share of shares) {
    const amount = Math.min(pending, Math.max(0, share.qty))
    pending -= amount
    left += fill(lots.filter((lot) => fundKey(lot) === share.key), amount)
  }
  left += fill(lots.filter((lot) => fundKey(lot) === 'capital'), pending)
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

/** Saca `quantity` unidades del inventario (FIFO) y devuelve su costo
 * total (y lo que salió de cada caja). Falla con un mensaje
 * claro si no hay suficientes. */
export function takeStock(inventory: Inventory, productId: number, option: string, quantity: number, label: string): TakenCost {
  if (quantity <= 0) return { cost: 0, shares: [] }
  const product = inventory.products.get(productId)
  if (!product) throw new Error(`El producto ${label} ya no existe.`)
  if (tracksOptionStock(product) && !option) throw new Error(`Elige la opción (color/diseño) de ${product.name}.`)
  const available = optionStock(product, option)
  if (available < quantity) throw new Error(`No hay suficientes unidades de ${label} (quedan ${available}).`)
  const taken = consumeFifoCost(inventory, product, option, quantity)
  changeStock(inventory, productId, option, -quantity)
  return taken
}

/** Devuelve `quantity` unidades al inventario y a sus lotes (`shares` dice
 * cuántas de ellas habían salido de cada caja que no es la del negocio). */
export function returnStock(inventory: Inventory, productId: number, option: string, quantity: number, shares: Share[] = []) {
  if (quantity <= 0) return
  const product = inventory.products.get(productId)
  if (!product) return // el producto se eliminó definitivamente: no hay a dónde devolver
  returnToFifo(inventory, product, option, quantity, shares)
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
  for (const item of items) returnStock(inventory, item.id, itemOption(inventory, item), item.quantity, lineShares(item))
}

/** Vuelve a sacar del inventario las unidades de un pedido (si todavía hay).
 * El costo y de qué dinero salió se recalculan: pueden salir de otros lotes. */
export function retakeOrderStock(inventory: Inventory, items: OrderItem[]): OrderItem[] {
  if (items.some((item) => !inventory.products.has(item.id))) throw new Error('Uno de los productos de este pedido ya no existe; no se puede reactivar.')
  const lines = items.map((item) => ({ productId: item.id, option: itemOption(inventory, item), quantity: item.quantity }))
  checkAvailability(inventory, lines)
  return items.map((item, index) => {
    const { option } = lines[index]
    const taken = takeStock(inventory, item.id, option, item.quantity, item.name)
    return withShares({ ...item, option, cost: Math.round(taken.cost / Math.max(1, item.quantity)) }, taken.shares)
  })
}

/** Unidades de un mismo producto+opción dentro de un pedido, con lo que
 * costaron en total y lo que salió de cada caja que no es la del negocio. */
export type CostPool = { quantity: number; cost: number; shares: Share[] }

/** Deja el grupo en `quantity` unidades (menos que antes): las que salen se
 * reparten entre las cajas en la misma proporción que tenía, y el costo de
 * cada caja baja en proporción. Devuelve también cuántas de las que salen
 * eran de cada caja (para devolverlas a sus lotes). */
export function shrinkPool(pool: CostPool, quantity: number): { kept: CostPool; removedShares: Share[] } {
  const capitalQty = Math.max(0, pool.quantity - pool.shares.reduce((sum, share) => sum + share.qty, 0))
  const capitalCost = Math.max(0, pool.cost - pool.shares.reduce((sum, share) => sum + share.cost, 0))
  if (quantity <= 0 || pool.quantity <= 0) return { kept: { quantity: 0, cost: 0, shares: [] }, removedShares: pool.shares.map((share) => ({ ...share })) }
  const buckets = [...pool.shares.map((share) => ({ ...share })), { key: 'capital', qty: capitalQty, cost: capitalCost }]
  const removedParts = splitByWeight(pool.quantity - quantity, buckets.map((bucket) => bucket.qty))
  const keptShares: Share[] = []
  const removedShares: Share[] = []
  let keptCost = 0
  buckets.forEach((bucket, index) => {
    const keptQty = bucket.qty - removedParts[index]
    const cost = bucket.qty > 0 ? Math.round((bucket.cost * keptQty) / bucket.qty) : 0
    keptCost += cost
    if (bucket.key !== 'capital') {
      if (keptQty > 0) keptShares.push({ key: bucket.key, qty: keptQty, cost })
      if (removedParts[index] > 0) removedShares.push({ key: bucket.key, qty: removedParts[index], cost: bucket.cost - cost })
    }
  })
  return { kept: { quantity, cost: keptCost, shares: keptShares }, removedShares }
}

/** Reparte `total` según los pesos, redondeando sobre lo acumulado para que
 * la suma de las partes dé exacto el total (y ninguna parte pase de su peso
 * cuando el total no pasa de la suma de los pesos). */
export function splitByWeight(total: number, weights: number[]): number[] {
  const sum = weights.reduce((acc, weight) => acc + weight, 0)
  let accWeight = 0
  let previous = 0
  return weights.map((weight) => {
    accWeight += weight
    const upTo = sum > 0 ? Math.round((total * accWeight) / sum) : 0
    const part = upTo - previous
    previous = upTo
    return part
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
      checks.push(sql`exists (select 1 from ${purchases} where ${purchases.id} = ${row.id} and ${purchases.quantity} = ${old.quantity} and ${purchases.remainingQuantity} = ${old.remainingQuantity})`)
      changes.push(db.update(purchases).set({ remainingQuantity: row.remainingQuantity }).where(eq(purchases.id, row.id)))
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
