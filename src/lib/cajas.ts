// ───────────────────────────────────────────────────────────────────────
// CAJAS EN EL SERVIDOR — lee el dinero que hay ahora (con las mismas cuentas
// que enseña el panel) para comprobar una compra o un cambio de capital antes
// de guardarlo.
//
// Se guarda con `saveTogether`: `candadoDinero` hace pasar estos cambios de
// uno en uno y `sigueIgual` comprueba, dentro de la misma transacción, que
// nada movió el dinero desde que se leyó. Si algo lo movió (otra compra, un
// gasto, un pedido que se pagó), no se guarda nada y se vuelve a calcular.
// ───────────────────────────────────────────────────────────────────────
import { and, eq, isNull, ne, sql } from 'drizzle-orm'
import { db } from '../../db'
import { content, expenses, orders, partners, purchases } from '../../db/schema'
import { calcularDinero } from './dinero'

/** Las claves de `content` que son de Finanzas: solo se cambian ahí. */
export const FINANCE_KEYS = ['capitalInicial', 'reinvestPercent']

const CANDADO = 20261221
export const candadoDinero = () => db.execute(sql`select 1 as listo from (select pg_advisory_xact_lock(${sql.raw(String(CANDADO))})) as candado`)

// Un resumen corto de todo lo que entra en las cuentas: si cambia, el dinero cambió.
const huella = sql`md5(concat_ws('|',
  (select concat(count(*), ',', coalesce(sum(${purchases.totalCost}), 0), ',', coalesce(max(${purchases.id}), 0)) from ${purchases}),
  (select concat(count(*), ',', coalesce(sum(${expenses.amount}), 0), ',', coalesce(sum(${expenses.partnerAmount}), 0), ',', coalesce(max(${expenses.id}), 0)) from ${expenses}),
  (select string_agg(concat(${partners.id}, ':', ${partners.capital}, ':', ${partners.percent}, ':', ${partners.active}), ',' order by ${partners.id}) from ${partners}),
  (select md5(coalesce(string_agg(concat(${orders.id}, ':', ${orders.total}, ':', ${orders.reinvestPercent}, ':', ${orders.items}::text), '|' order by ${orders.id}), '')) from ${orders}
    where ${orders.paymentStatus} = 'Pagado' and ${orders.status} <> 'Cancelado' and ${orders.deletedAt} is null),
  (select string_agg(concat(${content.key}, '=', ${content.value}), ',' order by ${content.key}) from ${content} where ${content.key} in ('capitalInicial', 'reinvestPercent'))
))`

/** El dinero de cada caja, recién leído. La huella se lee primero: si algo
 * cambia mientras se lee lo demás, no coincidirá al guardar. */
export async function leerDinero() {
  const [marca, orderRows, purchaseRows, expenseRows, partnerRows, contentRows] = await db.batch([
    db.execute(sql`select ${huella} as marca`),
    db.select({ total: orders.total, status: orders.status, paymentStatus: orders.paymentStatus, reinvestPercent: orders.reinvestPercent, items: orders.items }).from(orders)
      .where(and(eq(orders.paymentStatus, 'Pagado'), ne(orders.status, 'Cancelado'), isNull(orders.deletedAt))),
    db.select().from(purchases),
    db.select().from(expenses),
    db.select().from(partners),
    db.select().from(content).where(sql`${content.key} in ('capitalInicial', 'reinvestPercent')`),
  ])
  const valor = String((marca as unknown as { rows: Array<{ marca: string }> }).rows[0].marca)
  return {
    ...calcularDinero({ orders: orderRows, purchases: purchaseRows, expenses: expenseRows, partners: partnerRows, content: Object.fromEntries(contentRows.map((row) => [row.key, row.value])) }),
    purchases: purchaseRows,
    sigueIgual: sql`${huella} = ${valor}`,
  }
}
