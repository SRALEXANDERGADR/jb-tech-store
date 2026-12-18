// ───────────────────────────────────────────────────────────────────────
// LÍMITES — para que un robot no pueda llenar la tienda de pedidos falsos ni
// probar miles de contraseñas en el panel.
//
// No se usa la dirección de internet (IP) del visitante: jbtechstore.com
// llega a través de un puente, y por ahí todos los visitantes traen la misma.
// ───────────────────────────────────────────────────────────────────────
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { and, eq, gt, like, sql } from 'drizzle-orm'
import { db } from '../../db'
import { content, orders } from '../../db/schema'
import { sameText, sign } from './auth'

const MINUTE = 60 * 1000

// ── Pedidos de la tienda ────────────────────────────────────────────────
// Muy por encima de lo que pide la gente de verdad. Solo cuenta los pedidos
// hechos desde la web (los «PED-»), no las ventas que registra el panel.
const ORDERS_WINDOW = 10 * MINUTE
const ORDERS_PER_PHONE = 6
const ORDERS_TOTAL = 30

/** Los últimos 10 dígitos: «1 809 555 1234» y «809-555-1234» son el mismo. */
const phoneDigits = (phone: string) => phone.replace(/\D/g, '').slice(-10)

/** Cuántos pedidos entraron en los últimos minutos: de ese teléfono y en total. */
export function recentOrdersRead(phone: string) {
  return db.select({
    phone: sql<number>`count(*) filter (where right(regexp_replace(${orders.phone}, '[^0-9]', '', 'g'), 10) = ${phoneDigits(phone)})`,
    total: sql<number>`count(*)`,
  }).from(orders).where(and(like(orders.orderNumber, 'PED-%'), gt(orders.createdAt, new Date(Date.now() - ORDERS_WINDOW))))
}

export function checkOrderLimit(recent: { phone: number; total: number } | undefined) {
  if (Number(recent?.phone ?? 0) >= ORDERS_PER_PHONE) throw new Error('Ya recibimos varios pedidos con este teléfono. Espera unos minutos o escríbenos por WhatsApp.')
  if (Number(recent?.total ?? 0) >= ORDERS_TOTAL) throw new Error('Estamos recibiendo muchos pedidos a la vez. Espera unos minutos o escríbenos por WhatsApp.')
}

// ── Contraseña del panel ────────────────────────────────────────────────
// Después de 10 intentos fallidos seguidos hay que esperar 15 minutos. El
// aparato donde ya se entró alguna vez lleva su propia cuenta: así, aunque un
// desconocido agote los intentos, la dueña puede entrar desde su teléfono.
const LOGIN_WINDOW = 15 * MINUTE
const LOGIN_TRIES = 10
const DEVICE_COOKIE = 'jb_aparato'
/** Filas de la tabla `content` donde se cuentan los intentos. Nunca se mandan
 * a la tienda ni al panel. */
export const LOGIN_KEY_PREFIX = 'acceso:'

/** El aparato, si ya entró antes al panel (la cookie va firmada). */
async function knownDevice(): Promise<string> {
  const [id, signature] = (getCookie(DEVICE_COOKIE) || '').split('.')
  if (!id || !signature) return ''
  return sameText(signature, await sign(`aparato:${id}`)) ? id : ''
}

async function rememberDevice(id: string) {
  const value = id || crypto.randomUUID()
  setCookie(DEVICE_COOKIE, `${value}.${await sign(`aparato:${value}`)}`, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 400 * 24 * 60 * 60 })
}

/** Prueba la contraseña con `verify`, contando los intentos. Cada intento se
 * anota ANTES de probar: muchos a la vez no se saltan la cuenta. */
export async function loginWithLimit(verify: () => Promise<boolean>): Promise<boolean> {
  const device = await knownDevice()
  const key = LOGIN_KEY_PREFIX + (device || 'general')
  const now = Date.now()
  const since = sql`(${content.value}::json->>'desde')::bigint`
  const [row] = await db.insert(content).values({ key, value: JSON.stringify({ desde: now, intentos: 1 }) })
    .onConflictDoUpdate({
      target: content.key,
      set: { value: sql`case when ${since} < ${now - LOGIN_WINDOW}::bigint then excluded.value else json_build_object('desde', ${since}, 'intentos', (${content.value}::json->>'intentos')::int + 1)::text end` },
    }).returning({ value: content.value })
  const { desde, intentos } = JSON.parse(row.value) as { desde: number; intentos: number }
  if (intentos > LOGIN_TRIES) {
    const minutes = Math.max(1, Math.ceil((desde + LOGIN_WINDOW - now) / MINUTE))
    throw new Error(`Demasiados intentos. Espera ${minutes === 1 ? '1 minuto' : `${minutes} minutos`} y prueba otra vez.`)
  }
  if (!(await verify())) return false
  await db.delete(content).where(eq(content.key, key))
  await rememberDevice(device)
  return true
}

