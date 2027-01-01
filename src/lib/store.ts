import { createServerFn } from '@tanstack/react-start'
import { env, waitUntil } from 'cloudflare:workers'
import { and, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import { db } from '../../db'
import { content, customers, expenses, imageTrash, orders, partners, products, purchases, pushSubscriptions } from '../../db/schema'
import { createSession, clearSession, verifyPassword, verifySession } from './auth'
import { FINANCE_KEYS, candadoDinero, leerDinero } from './cajas'
import { aportesDelLote, cajaEnFrase, costoDeLineas, pagarLineas, pesos, porcentajeGuardado, socioDeCaja } from './dinero'
import type { Aporte, Origen } from './dinero'
import { sendOrderNotificationEmail, parseEmailList } from './email'
import { deleteImage, imagePathFromUrl } from './fotos'
import { changeStock, checkAvailability, dealSources, inventoryReads, itemOption, lineSources, loadInventory, releaseOrderStock, removeUnits, retakeOrderStock, returnStock, saveTogether, syncCurrentCost, takeFromLot, takeStock, toInventory, withSources } from './inventario'
import type { OrderItem, PurchaseRow } from './inventario'
import { LOGIN_KEY_PREFIX, checkOrderLimit, loginWithLimit, recentOrdersRead } from './limites'
import { lineName, optionPrice, parseOptions, resolveOption, tracksOptionStock } from './variants'
import type { ProductVariant } from './variants'
import { comoEstaba } from './existencia'
import { generateVapidKeys, sendPush } from './push'
import type { PushMessage, VapidKeys } from './push'

// Días que un elemento permanece en papelera (productos, clientes, pedidos
// e imágenes) antes de eliminarse definitivamente.
const TRASH_DAYS = 30
const TRASH_MS = TRASH_DAYS * 24 * 60 * 60 * 1000

export type CartLine = { productId: number; name: string; price: number; quantity: number; image: string; option?: string }

export const CATEGORIES = ['Teléfonos', 'Laptops', 'Accesorios', 'Cargadores y Cables', 'Covers y Protectores', 'Audífonos y Bocinas', 'Relojes Inteligentes', 'Gaming', 'Otros']

const defaultContent: Record<string, string> = {
  brandName: 'JB TECH STORE',
  brandTagline: 'Tecnología, accesorios y confianza en un solo lugar.',
  // Sale en la factura cuando algún producto del pedido tiene garantía.
  warrantyTerms: 'La garantía cubre defectos de fábrica. No cubre golpes, humedad, pantallas rotas, mal uso ni equipos abiertos o reparados por otras personas. Para hacerla válida, presenta esta factura.',
  navHome: 'Inicio',
  navShop: 'Tienda',
  navOffers: 'Ofertas',
  navContact: 'Contacto',
  eyebrow: 'Teléfonos · Laptops · Accesorios',
  heroTitle: 'Tecnología, accesorios y confianza en un solo lugar.',
  heroDescription: 'Teléfonos, laptops, cargadores, covers y accesorios originales con garantía y entrega en toda República Dominicana.',
  heroCta: 'Ver catálogo',
  heroBadge: 'Envíos a todo el país',
  catalogTitle: 'Nuestros productos',
  catalogDescription: 'Explora por categoría o busca el producto que necesitas.',
  offersTitle: 'Ofertas del mes',
  offersDescription: 'Precios especiales por tiempo limitado.',
  benefitsTitle: '¿Por qué comprar en JB Tech Store?',
  benefit1Title: 'Productos originales',
  benefit1Text: 'Equipos y accesorios verificados, con garantía.',
  benefit2Title: 'Pedidos por WhatsApp',
  benefit2Text: 'Coordina tu pago y entrega directo con nosotros.',
  benefit3Title: 'Entrega rápida',
  benefit3Text: 'Envíos a todo el país y entrega local en el día.',
  footerText: 'Tecnología, accesorios y confianza en un solo lugar.',
  whatsapp: '18095550123',
  location: 'Santo Domingo, República Dominicana',
  instagram: '@jb_tech.store',
  facebook: 'JB TECH STORE',
  schedule: 'Lunes a sábado · 9:00 AM - 6:00 PM',
  // Se muestran en el pie de la tienda (separados por coma). Vacío = no se muestra la sección.
  paymentMethods: 'Efectivo, Transferencia, Tarjeta',
  developerCredit: 'Diseño y desarrollo de la tienda',
  cartTitle: 'Tu carrito',
  checkoutTitle: 'Completa tu pedido',
  notificationEmail: '',
  // Configuración de Finanzas (se editan desde el tab Finanzas, no desde
  // Contenido). capitalInicial en centavos; reinvestPercent de 0 a 100.
  capitalInicial: '0',
  reinvestPercent: '70',
}

// Productos de ejemplo para que la tienda no se vea vacía en el primer
// despliegue. Las imágenes son marcadores de posición: reemplázalas por
// fotos reales de tus productos desde el panel admin (Catálogo → editar
// producto → subir imagen). Precios en centavos (RD$).
const seedProducts = [
  { name: 'Xiaomi Redmi A3', category: 'Teléfonos', description: 'Pantalla 6.71" HD+, 3GB RAM, 64GB, cámara trasera 8MP. Usado en excelentes condiciones, garantía de 7 días.', price: 550000, originalPrice: 650000, stock: 4, featured: true, isNew: true, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=Xiaomi+Redmi+A3' },
  { name: 'ZTE Blade A5 2020', category: 'Teléfonos', description: 'Pantalla 6.08" HD+, 2GB RAM, 32GB, Android 9 Pie. Usado en excelentes condiciones, garantía de 7 días.', price: 400000, originalPrice: 550000, stock: 6, featured: false, isNew: false, bestSeller: true, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=ZTE+Blade+A5' },
  { name: 'ZTE Blade 05 (sin tapa trasera)', category: 'Teléfonos', description: 'Equipo funcional, ideal como repuesto o segundo teléfono.', price: 120000, originalPrice: 0, stock: 1, featured: false, isNew: false, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=ZTE+Blade+05' },
  { name: 'HP Chromebook 11MK G9 EE', category: 'Laptops', description: 'MediaTek Kompanio 500, 4GB RAM LPDDR4X, 32GB eMMC, ChromeOS. Compacta, resistente y perfecta para estudiar o trabajar.', price: 500000, originalPrice: 0, stock: 3, featured: true, isNew: false, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=HP+Chromebook' },
  { name: 'Power Bank Magnético con Kickstand', category: 'Cargadores y Cables', description: 'Carga inalámbrica magnética 5000mAh, carga rápida y segura, kickstand integrado para mayor comodidad.', price: 135000, originalPrice: 150000, stock: 10, featured: false, isNew: false, bestSeller: true, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=Power+Bank' },
  { name: 'Reloj Inteligente Watch 7S', category: 'Relojes Inteligentes', description: 'Monitoreo de frecuencia cardíaca, presión arterial y oxígeno en sangre, contador de pasos, resistente a salpicaduras.', price: 99900, originalPrice: 130000, stock: 8, featured: false, isNew: true, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=Reloj+Inteligente' },
  { name: 'Combo AirPods Pro 3 + Cover', category: 'Audífonos y Bocinas', description: 'Sonido premium de alta calidad, protección total con cover resistente incluido.', price: 99000, originalPrice: 110000, stock: 5, featured: true, isNew: false, bestSeller: true, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=AirPods+Pro+3' },
  { name: 'Cover para AirPods Pro 3', category: 'Covers y Protectores', description: 'Protección contra golpes y rayones, ajuste perfecto, incluye gancho para mayor seguridad. Varios colores disponibles.', options: 'Negro, Blanco, Transparente', price: 20000, originalPrice: 25000, stock: 15, featured: false, isNew: false, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=Cover+AirPods' },
  { name: 'Protector de Pantalla para iPhone', category: 'Covers y Protectores', description: 'Vidrio templado de alta claridad, resistente a impactos y rayones.', price: 45000, originalPrice: 0, stock: 20, featured: false, isNew: false, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=Protector+Pantalla' },
  { name: 'Cover para iPhone', category: 'Covers y Protectores', description: 'Diseño resistente y elegante, protege tu iPhone con estilo.', options: 'Negro, Azul, Rojo, Transparente', price: 65000, originalPrice: 0, stock: 12, featured: false, isNew: true, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=Cover+iPhone' },
  { name: 'Control Inalámbrico para Gaming', category: 'Gaming', description: 'Compatible con múltiples plataformas, conexión Bluetooth estable, batería de larga duración.', price: 185000, originalPrice: 220000, stock: 7, featured: false, isNew: true, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=Control+Gaming' },
  { name: 'Cable Extensor USB-C 240W', category: 'Cargadores y Cables', description: 'Cable trenzado 3.3 pies, soporta carga rápida hasta 240W y transferencia USB 3.2.', price: 99500, originalPrice: 149500, stock: 18, featured: false, isNew: false, bestSeller: false, image: 'https://placehold.co/600x600/0f172a/93c5fd?text=Cable+USB-C' },
]

function pad(value: number, length = 2) {
  return String(value).padStart(length, '0')
}

/** Folio con el mismo espíritu que usa Alexander Perfiles: prefijo + fecha
 * de emisión (DDMMAAAA) + un número corto, para que sea legible de un
 * vistazo y no se repita entre pedidos. */
/** Garantía en texto corto ('' = sin garantía). */
function cleanWarranty(value: unknown) {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)
  return /^sin garant/i.test(text) ? '' : text
}

function makeFolio(prefix: string) {
  // El servidor trabaja en hora UTC: después de las 8 p. m. en RD (UTC−4 todo el año) ya sería mañana.
  const now = new Date(Date.now() - 4 * 60 * 60 * 1000)
  const fecha = `${pad(now.getUTCDate())}${pad(now.getUTCMonth() + 1)}${now.getUTCFullYear()}`
  const rand = pad(Math.floor(Math.random() * 10000), 4)
  return `${prefix}-${fecha}-${rand}`
}

// ───────────────────────────────────────────────────────────────────────
// ESQUEMA — las columnas nuevas (cantidad por opción y opción de cada
// lote) se crean solas la primera vez que arranca el Worker, así que no
// hace falta correr ninguna migración a mano en Neon. Si ya existen, solo
// se hace una consulta rápida de lectura (una vez por instancia).
//
// Entre visitas solo se comparte el resultado («ya está lista»), nunca la
// promesa: en Cloudflare, si la visita que la empezó se va antes de tiempo
// (por ejemplo, mientras Neon despierta), esa promesa no termina nunca y
// todas las visitas siguientes fallaban con «No pudimos cargar la tienda».
// ───────────────────────────────────────────────────────────────────────
let schemaReady = false
async function ensureSchema(): Promise<void> {
  if (schemaReady) return
  const result = await db.execute(sql`select
    (select count(*) from information_schema.columns where table_schema = current_schema() and ((table_name = 'products' and column_name = 'option_stock') or (table_name = 'purchases' and column_name in ('option', 'fund', 'partner_id', 'request_key', 'funding')) or (table_name = 'expenses' and column_name in ('partner_id', 'partner_amount', 'to_capital')) or (table_name = 'orders' and column_name in ('access_token', 'reinvest_percent')) or (table_name = 'products' and column_name = 'warranty')))
    + (select count(*) from information_schema.tables where table_schema = current_schema() and table_name in ('push_subscriptions', 'partners')) as n`)
  const rows = ((result as unknown as { rows?: Array<{ n: number | string }> }).rows ?? (result as unknown as Array<{ n: number | string }>)) || []
  if (Number(rows[0]?.n ?? 0) >= 14) {
    schemaReady = true
    return
  }
  await db.execute(sql`ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "option_stock" boolean NOT NULL DEFAULT false`)
  await db.execute(sql`ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "option" text NOT NULL DEFAULT ''`)
  await db.execute(sql`ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "fund" text NOT NULL DEFAULT 'capital'`)
  await db.execute(sql`CREATE TABLE IF NOT EXISTS "push_subscriptions" ("id" serial PRIMARY KEY, "endpoint" text NOT NULL UNIQUE, "p256dh" text NOT NULL, "auth" text NOT NULL, "label" text NOT NULL DEFAULT '', "created_at" timestamp NOT NULL DEFAULT now())`)
  await db.execute(sql`CREATE TABLE IF NOT EXISTS "partners" ("id" serial PRIMARY KEY, "name" text NOT NULL, "capital" integer NOT NULL DEFAULT 0, "percent" integer NOT NULL DEFAULT 50, "notes" text NOT NULL DEFAULT '', "active" boolean NOT NULL DEFAULT true, "created_at" timestamp NOT NULL DEFAULT now())`)
  await db.execute(sql`ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "partner_id" integer`)
  await db.execute(sql`ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "partner_id" integer`)
  await db.execute(sql`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "access_token" text NOT NULL DEFAULT ''`)
  await db.execute(sql`ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "warranty" text NOT NULL DEFAULT ''`)
  await db.execute(sql`ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "partner_amount" integer NOT NULL DEFAULT 0`)
  await db.execute(sql`ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "request_key" text NOT NULL DEFAULT ''`)
  await db.execute(sql`ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "funding" jsonb`)
  await db.execute(sql`ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "to_capital" boolean NOT NULL DEFAULT false`)
  await db.execute(sql`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "reinvest_percent" integer`)
  schemaReady = true
}

// Mantenimiento (textos por defecto + limpieza de papelera): antes se
// hacía en CADA carga de la tienda y después de CADA acción del panel,
// lo que agregaba varias consultas lentas a Neon cada vez. Ahora se hace
// como máximo una vez cada 6 horas por instancia del Worker.
const MAINTENANCE_MS = 6 * 60 * 60 * 1000
let seededAt = 0
let cleanedAt = 0

async function ensureSeededThrottled() {
  if (Date.now() - seededAt < MAINTENANCE_MS) return
  await ensureSeeded()
  seededAt = Date.now()
}

async function cleanupThrottled() {
  if (Date.now() - cleanedAt < MAINTENANCE_MS) return
  cleanedAt = Date.now()
  await cleanupExpired()
}

const ORDER_STATUSES = ['Pendiente', 'Confirmado', 'Preparando', 'Enviado', 'Entregado', 'Cancelado']
const PAYMENT_STATUSES = ['Pendiente', 'Pagado']

async function ensureSeeded() {
  // Los productos de ejemplo son solo para el primer día: si después se borran todos, no vuelven solos.
  const [estrenada] = await db.select({ key: content.key }).from(content).where(eq(content.key, 'brandName')).limit(1)
  await db.insert(content).values(Object.entries(defaultContent).map(([key, value]) => ({ key, value }))).onConflictDoNothing()
  if (estrenada) return
  const existing = await db.select({ count: sql<number>`count(*)` }).from(products)
  if (Number(existing[0]?.count ?? 0) === 0) await db.insert(products).values(seedProducts)
}

async function requireAdmin() {
  const ok = await verifySession()
  if (!ok) throw new Error('Debes iniciar sesión para continuar.')
  await ensureSchema()
}

// Envía una imagen a la papelera de imágenes. Si la URL no es de una foto
// que subimos nosotros (a GitHub o a R2), ej. un placeholder de la semilla
// inicial o una URL externa pegada a mano, no hace nada.
async function trashImage(url: string, reason: string) {
  if (!url) return
  const path = imagePathFromUrl(env, url)
  if (!path) return
  await db.insert(imageTrash).values({ path, url, reason })
}

// Job de limpieza: borra definitivamente lo que lleva más de 30 días en
// papelera (productos, clientes, pedidos) y, por separado, lo que lleva
// más de 30 días en la papelera de imágenes. Se ejecuta de forma
// perezosa cada vez que se abre el panel admin (mismo espíritu que
// `ensureSeeded`), así no depende de configurar un cron aparte. Cada paso
// está aislado con try/catch para que un fallo puntual (ej. GitHub caído)
// no tumbe el resto de la limpieza.
async function cleanupExpired() {
  const cutoff = new Date(Date.now() - TRASH_MS)

  try {
    const expiredProducts = await db.select().from(products).where(and(isNotNull(products.deletedAt), lt(products.deletedAt, cutoff)))
    for (const product of expiredProducts) {
      await db.delete(products).where(eq(products.id, product.id))
      if (product.image) await trashImage(product.image, 'Producto eliminado definitivamente tras 30 días en papelera')
      for (const variant of product.variantImages || []) {
        if (variant.image) await trashImage(variant.image, 'Producto eliminado definitivamente tras 30 días en papelera')
      }
    }
  } catch { /* se reintenta en el próximo acceso al panel */ }

  try { await db.delete(customers).where(and(isNotNull(customers.deletedAt), lt(customers.deletedAt, cutoff))) } catch { /* idem */ }
  try { await db.delete(orders).where(and(isNotNull(orders.deletedAt), lt(orders.deletedAt, cutoff))) } catch { /* idem */ }

  try {
    const expiredImages = await db.select().from(imageTrash).where(lt(imageTrash.deletedAt, cutoff))
    for (const image of expiredImages) {
      try { await deleteImage(env, image.path) } catch { /* si GitHub o R2 fallan, se reintenta luego: la fila no se borra */ continue }
      await db.delete(imageTrash).where(eq(imageTrash.id, image.id))
    }
  } catch { /* idem */ }
}

// El cliente de un pedido: el que tenga ese correo o, si no, ese teléfono.
// Si no hay ninguno, se crea junto con el pedido (en la misma transacción).
// Los de la papelera no cuentan: el pedido nuevo quedaba con un cliente que no
// se ve y que se borra solo a los 30 días.
type CustomerData = { name: string; email?: string; phone: string; address?: string }
const customerRead = (data: CustomerData) => db.select().from(customers)
  .where(and(isNull(customers.deletedAt), or(eq(customers.phone, data.phone), data.email ? eq(customers.email, data.email) : undefined))).orderBy(customers.id)

function customerFor(rows: Array<typeof customers.$inferSelect>, data: CustomerData) {
  const found = (data.email ? rows.find((row) => row.email === data.email) : undefined) ?? rows.find((row) => row.phone === data.phone)
  if (found) return { customerId: found.id, writes: [] }
  return {
    customerId: sql`(select max(${customers.id}) from ${customers} where ${customers.phone} = ${data.phone})`,
    writes: [db.insert(customers).values({ name: data.name, email: data.email || '', phone: data.phone, address: data.address || '' })],
  }
}

// ───────────────────────────────────────────────────────────────────────
// SESIÓN
// ───────────────────────────────────────────────────────────────────────
export const login = createServerFn({ method: 'POST' })
  .validator((data: { password: string }) => data)
  .handler(async ({ data }) => {
    const ok = await loginWithLimit(() => verifyPassword(String(data?.password ?? '')))
    if (!ok) {
      // Pequeña espera en cada intento fallido: hace muy lento probar
      // contraseñas al azar (fuerza bruta) sin molestar al usarlo normal.
      // Después de varios fallos seguidos, además, hay que esperar unos
      // minutos (ver limites.ts).
      await new Promise((resolve) => setTimeout(resolve, 1200))
      throw new Error('Contraseña incorrecta.')
    }
    await createSession()
    return true
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  clearSession()
  return true
})

export const checkSession = createServerFn({ method: 'GET' }).handler(async () => {
  return verifySession()
})

// ───────────────────────────────────────────────────────────────────────
// TIENDA PÚBLICA
// ───────────────────────────────────────────────────────────────────────
export const getStorefront = createServerFn({ method: 'GET' }).handler(async () => {
  await ensureSchema()
  await ensureSeededThrottled()
  const [productRows, contentRows] = await Promise.all([
    db.select().from(products).where(and(eq(products.active, true), isNull(products.deletedAt))).orderBy(desc(products.featured), products.id),
    db.select().from(content),
  ])
  // El costo (lo que se pagó por cada producto) es solo para el panel: no
  // se manda a la tienda pública, donde cualquiera podría verlo en el
  // código de la página.
  const publicProducts = productRows.map(({ cost: _cost, ...product }) => product)
  const publicContent = Object.fromEntries(contentRows.filter((item) => !PRIVATE_CONTENT_KEYS.has(item.key) && !isServerOnly(item.key)).map((item) => [item.key, item.value]))
  return { products: publicProducts, content: publicContent }
})

// Configuración privada guardada en la tabla `content` que la tienda no
// necesita (y que no debe verse en el código de la página).
const PRIVATE_CONTENT_KEYS = new Set(['capitalInicial', 'reinvestPercent', 'notificationEmail', 'vapidKeys'])
// Lo que tampoco se manda al panel: claves de los avisos e intentos de entrada.
const isServerOnly = (key: string) => key === 'vapidKeys' || key.startsWith(LOGIN_KEY_PREFIX)

export const createOrder = createServerFn({ method: 'POST' })
  .validator((data: { name: string; phone: string; email: string; address: string; website?: string; token?: string; items: CartLine[] }) => data)
  .handler(async ({ data }) => {
    // Campo trampa: si viene lleno, lo mandó un robot. Se responde como si
    // todo hubiera salido bien, pero no se guarda nada ni se toca el stock.
    if (data.website) return { orderNumber: makeFolio('PED'), total: 0, orderId: 0, token: '' }
    if ((data.phone || '').replace(/\D/g, '').length < 10) throw new Error('Escribe un teléfono válido de 10 dígitos.')
    data = { ...data, name: String(data.name || '').trim().slice(0, 80), phone: String(data.phone || '').trim().slice(0, 30), email: String(data.email || '').trim().slice(0, 120), address: String(data.address || '').trim().slice(0, 300) }
    if (!data.name?.trim() || !data.phone?.trim() || !Array.isArray(data.items) || !data.items.length) throw new Error('Completa todos los datos del pedido.')
    // Las cantidades vienen del navegador del cliente: se validan aquí para
    // que nadie pueda mandar cantidades negativas o con decimales (eso
    // sumaría stock falso y daría totales negativos).
    for (const item of data.items) {
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999) throw new Error('Hay una cantidad inválida en el carrito.')
    }
    await ensureSchema()
    const { items: cart } = data
    // Clave secreta del pedido. La crea el teléfono del cliente y la repite si
    // vuelve a tocar «Enviar» porque se le fue la señal: si ese pedido ya había
    // quedado guardado, se le responde con el mismo en vez de hacerle otro.
    const accessToken = /^[0-9a-f]{32}$/.test(data.token || '') ? data.token! : newAccessToken()
    const createdAt = new Date()

    const saved = await saveTogether(async () => {
      const [productRows, lotRows, customerRows, [repeated], [recent], [notifyRow]] = await db.batch([
        ...inventoryReads(cart.map((item) => item.productId)),
        customerRead(data),
        db.select().from(orders).where(eq(orders.accessToken, accessToken)).limit(1),
        recentOrdersRead(data.phone),
        db.select().from(content).where(eq(content.key, 'notificationEmail')).limit(1),
      ])
      if (repeated) return { done: () => ({ orderNumber: repeated.orderNumber, total: repeated.total, orderId: repeated.id, calculated: repeated.items, notifyTo: '', isNew: false }) }
      checkOrderLimit(recent)
      // Solo se puede pedir lo que está a la venta.
      const inventory = toInventory(productRows.filter((row) => row.active && !row.deletedAt), lotRows)
      // Cada línea se amarra a su producto y a su opción (color/diseño). El
      // precio y el nombre siempre salen de la base de datos, nunca del
      // navegador del cliente.
      const lines = cart.map((item) => {
        const product = inventory.products.get(item.productId)
        if (!product) throw new Error(`El producto ${String(item.name || '').slice(0, 80) || 'que elegiste'} ya no está disponible.`)
        const option = resolveOption(product, item.option, item.name)
        if (parseOptions(product.options).length > 0 && !option) throw new Error(`Elige una opción (color/diseño) de ${product.name} antes de enviar el pedido.`)
        return { product, productId: product.id, option, quantity: item.quantity }
      })
      // Un mismo producto puede venir en varias líneas (una por opción): se
      // revisa todo junto antes de sacar nada del inventario.
      checkAvailability(inventory, lines)
      const calculated: OrderItem[] = lines.map(({ product, productId, option, quantity }) => {
        const name = lineName(product.name, option)
        const taken = takeStock(inventory, productId, option, quantity, name)
        return withSources({ id: productId, name, price: optionPrice(product, option), quantity, cost: 0, option, ...(product.warranty ? { warranty: product.warranty } : {}) }, taken)
      })
      const total = calculated.reduce((sum, item) => sum + item.price * item.quantity, 0)
      const orderNumber = makeFolio('PED')
      const customer = customerFor(customerRows, data)
      return {
        inventory,
        writes: [...customer.writes, db.insert(orders).values({ orderNumber, customerId: customer.customerId, customerName: data.name, email: data.email, phone: data.phone, address: data.address, items: calculated, total, createdAt, accessToken }).returning({ id: orders.id })],
        done: (rows) => ({ orderNumber, total, orderId: (rows as Array<{ id: number }>)[0].id, calculated, notifyTo: notifyRow?.value ?? '', isNew: true }),
      }
    })
    const { orderNumber, total, orderId } = saved
    // Los avisos a la dueña salen después de responderle al cliente: no lo
    // hacen esperar y, si fallan, su pedido ya quedó guardado.
    if (saved.isNew) waitUntil(announceOrder(data, { ...saved, createdAt }))
    return { orderNumber, total, orderId, token: accessToken }
  })

/** Correo (si hay uno para avisos) y aviso al teléfono de la dueña. */
async function announceOrder(customer: { name: string; phone: string; email: string; address: string }, order: { orderNumber: string; total: number; createdAt: Date; calculated: OrderItem[]; notifyTo: string }) {
  const { orderNumber, total, createdAt, calculated, notifyTo } = order
  const email = async () => {
    if (notifyTo) await sendOrderNotificationEmail(env, notifyTo, { orderNumber, createdAt, customerName: customer.name, email: customer.email, phone: customer.phone, address: customer.address, total, items: calculated })
  }
  const push = async () => {
    const units = calculated.reduce((sum, item) => sum + item.quantity, 0)
    const names = calculated.map((item) => `${item.quantity}× ${item.name}`).join(', ')
    await notifyAdmins({
      title: `🛒 Nuevo pedido · ${formatMoney(total)}`,
      body: `${customer.name} pidió ${units} ${units === 1 ? 'artículo' : 'artículos'}: ${names}`.slice(0, 220),
      url: '/admin?tab=pedidos',
      tag: orderNumber,
    })
  }
  await Promise.allSettled([email(), push()])
}

// ───────────────────────────────────────────────────────────────────────
// MIS PEDIDOS — el teléfono del cliente guarda el número de cada pedido con
// su clave secreta. Con eso ve cómo va (sin contraseña) y, mientras siga
// pendiente y sin pagar, lo puede cancelar o corregir (vuelve al carrito).
// ───────────────────────────────────────────────────────────────────────
function newAccessToken() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

type OrderKey = { orderNumber: string; token: string }
const cleanKeys = (list: unknown): OrderKey[] => (Array.isArray(list) ? list : [])
  .map((item) => ({ orderNumber: String((item as OrderKey)?.orderNumber || '').slice(0, 40), token: String((item as OrderKey)?.token || '').slice(0, 64) }))
  .filter((item) => item.orderNumber && item.token.length >= 32)
  .slice(0, 30)

const canCustomerEdit = (order: { status: string; paymentStatus: string }) => order.status === 'Pendiente' && order.paymentStatus === 'Pendiente'

export const getMyOrders = createServerFn({ method: 'POST' })
  .validator((data: { orders: OrderKey[] }) => ({ orders: cleanKeys(data?.orders) }))
  .handler(async ({ data }) => {
    if (!data.orders.length) return []
    await ensureSchema()
    const rows = await db.select().from(orders).where(and(inArray(orders.orderNumber, data.orders.map((item) => item.orderNumber)), isNull(orders.deletedAt)))
    const productRows = await db.select({ id: products.id, image: products.image, variantImages: products.variantImages }).from(products).where(inArray(products.id, [...new Set(rows.flatMap((row) => row.items.map((item) => item.id)))].concat(0)))
    return rows
      .filter((row) => data.orders.some((key) => key.orderNumber === row.orderNumber && row.accessToken && key.token === row.accessToken))
      .sort((a, b) => +b.createdAt - +a.createdAt)
      .map((row) => ({
        orderNumber: row.orderNumber,
        createdAt: row.createdAt.toISOString(),
        status: row.status,
        paymentStatus: row.paymentStatus,
        discount: row.discount,
        total: row.total,
        canEdit: canCustomerEdit(row),
        // Al cliente nunca se le manda el costo.
        items: row.items.map((item) => {
          const product = productRows.find((entry) => entry.id === item.id)
          const variant = (product?.variantImages || []).find((entry) => entry.option === item.option)
          return { productId: item.id, name: item.name, option: item.option ?? '', price: item.price, quantity: item.quantity, image: variant?.image || product?.image || '', warranty: item.warranty ?? '' }
        }),
      }))
  })

/** El cliente cancela su pedido (para corregirlo o porque ya no lo quiere).
 * Solo si sigue pendiente y sin pagar. Sus unidades vuelven al inventario. */
export const cancelMyOrder = createServerFn({ method: 'POST' })
  .validator((data: OrderKey) => cleanKeys([data])[0] ?? { orderNumber: '', token: '' })
  .handler(async ({ data }) => {
    if (!data.orderNumber) throw new Error('No encontramos ese pedido.')
    await ensureSchema()
    const stamp = new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date())
    const order = await saveTogether(async () => {
      const [row] = await db.select().from(orders).where(and(eq(orders.orderNumber, data.orderNumber), isNull(orders.deletedAt))).limit(1)
      if (!row || !row.accessToken || row.accessToken !== data.token) throw new Error('No encontramos ese pedido.')
      if (!canCustomerEdit(row)) throw new Error(row.status === 'Cancelado' ? 'Este pedido ya está cancelado.' : 'Este pedido ya fue confirmado, así que no se puede cambiar desde aquí. Escríbenos por WhatsApp y lo corregimos.')
      const inventory = await loadInventory(row.items.map((item) => item.id))
      releaseOrderStock(inventory, row.items)
      return {
        inventory, order: row, done: () => row,
        writes: [db.update(orders).set({ status: 'Cancelado', notes: `${row.notes ? `${row.notes}\n` : ''}Cancelado por el cliente desde la tienda (${stamp}).` }).where(eq(orders.id, row.id))],
      }
    })
    waitUntil(notifyAdmins({ title: `↩️ Pedido cancelado por el cliente`, body: `${order.customerName} canceló el pedido ${order.orderNumber} (${formatMoney(order.total)}). Sus unidades volvieron al inventario.`.slice(0, 220), url: '/admin?tab=pedidos', tag: `${order.orderNumber}-cancel` }).catch(() => { /* sin aviso */ }))
    return { items: order.items.map((item) => ({ productId: item.id, name: item.name, option: item.option ?? '', quantity: item.quantity })) }
  })

// ───────────────────────────────────────────────────────────────────────
// ADMIN — lectura
// ───────────────────────────────────────────────────────────────────────
export const getAdminData = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin()
  await ensureSchema()
  await ensureSeededThrottled()
  await cleanupThrottled()
  const partnerRows = await db.select().from(partners).orderBy(partners.createdAt, partners.id)
  const [productRows, orderRows, customerRows, contentRows, purchaseRows, expenseRows, trashedProducts, trashedOrders, trashedCustomers, trashedImages] = await Promise.all([
    db.select().from(products).where(isNull(products.deletedAt)).orderBy(desc(products.createdAt)),
    db.select().from(orders).where(isNull(orders.deletedAt)).orderBy(desc(orders.createdAt)),
    db.select().from(customers).where(isNull(customers.deletedAt)).orderBy(desc(customers.createdAt)),
    db.select().from(content),
    db.select().from(purchases).orderBy(desc(purchases.createdAt)),
    db.select().from(expenses).orderBy(desc(expenses.createdAt)),
    db.select().from(products).where(isNotNull(products.deletedAt)).orderBy(desc(products.deletedAt)),
    db.select().from(orders).where(isNotNull(orders.deletedAt)).orderBy(desc(orders.deletedAt)),
    db.select().from(customers).where(isNotNull(customers.deletedAt)).orderBy(desc(customers.deletedAt)),
    db.select().from(imageTrash).orderBy(desc(imageTrash.deletedAt)),
  ])
  return {
    products: productRows,
    orders: orderRows,
    customers: customerRows,
    content: Object.fromEntries(contentRows.filter((item) => !isServerOnly(item.key)).map((item) => [item.key, item.value])),
    purchases: purchaseRows,
    expenses: expenseRows,
    partners: partnerRows,
    trash: { products: trashedProducts, orders: trashedOrders, customers: trashedCustomers, images: trashedImages },
  }
})

// ───────────────────────────────────────────────────────────────────────
// ADMIN — catálogo
// ───────────────────────────────────────────────────────────────────────

/** Al guardar un producto, las cantidades que NO se tocaron en el formulario
 * se quedan como estén ahora en la base de datos. Sin esto, si entraba un
 * pedido con el formulario abierto, al guardar (por ejemplo, para cambiar el
 * precio) volvía la cantidad de antes y esas unidades se vendían dos veces.
 * `seen` es lo que decía el formulario al abrirse. */
function untouchedStock(
  row: typeof products.$inferSelect,
  values: { stock: number; optionStock: boolean; variantImages: ProductVariant[] },
  seen: { stock: number; optionStock: boolean; options: Record<string, number> } | undefined,
  renames: Array<{ from: string; to: string }>,
): { stock: number; variantImages: ProductVariant[] } {
  const typed = { stock: values.stock, variantImages: values.variantImages }
  if (!seen || seen.optionStock !== values.optionStock || row.optionStock !== values.optionStock) return typed
  if (!values.optionStock) return { ...typed, stock: values.stock === seen.stock ? row.stock : values.stock }
  const variantImages = values.variantImages.map((entry) => {
    const before = renames.find((rename) => rename.to === entry.option)?.from ?? entry.option
    const now = row.variantImages.find((item) => item.option === before)
    return now && seen.options[entry.option] === entry.stock ? { ...entry, stock: Math.max(0, Math.round(Number(now.stock || 0))) } : entry
  })
  return { variantImages, stock: variantImages.reduce((sum, entry) => sum + (entry.stock ?? 0), 0) }
}

export const saveProduct = createServerFn({ method: 'POST' })
  .validator((data: { id?: number; name: string; category: string; description: string; options: string; price: number; originalPrice: number; stock: number; image: string; variantImages: ProductVariant[]; optionStock?: boolean; seen?: { stock: number; optionStock: boolean; options: Record<string, number> }; renames?: Array<{ from: string; to: string }>; featured: boolean; isNew: boolean; bestSeller: boolean; active: boolean; warranty?: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    const name = data.name.trim()
    if (!name) throw new Error('El nombre del producto es obligatorio.')
    const optionNames = parseOptions(data.options)
    const typedNames = String(data.options || '').split(',').map((item) => item.trim()).filter(Boolean)
    if (typedNames.length !== optionNames.length) throw new Error('Hay dos opciones con el mismo nombre. Cámbiale el nombre a una de ellas.')
    const isNew = !data.id
    const trackOptions = Boolean(data.optionStock) && optionNames.length > 0
    // Una entrada por cada opción vigente (foto, descripción, precio propio y
    // cantidad). Lo de opciones que ya se borraron no se guarda. Un producto
    // nuevo siempre empieza en 0: las unidades se suman con «Reponer», así
    // queda registrado lo que costaron.
    const variantImages: ProductVariant[] = optionNames.map((option) => {
      const entry = (data.variantImages || []).find((item) => item.option === option)
      return {
        option,
        image: String(entry?.image || ''),
        description: String(entry?.description || '').trim(),
        price: Math.max(0, Math.round(Number(entry?.price || 0))),
        stock: isNew ? 0 : Math.max(0, Math.round(Number(entry?.stock || 0))),
      }
    })
    const stock = isNew ? 0 : trackOptions ? variantImages.reduce((sum, entry) => sum + (entry.stock ?? 0), 0) : Math.max(0, Math.round(Number(data.stock) || 0))
    const values = { name, category: data.category || 'Otros', description: data.description.trim(), options: optionNames.join(', '), price: Math.max(0, Math.round(data.price)), originalPrice: Math.max(0, Math.round(data.originalPrice)), stock, image: data.image, variantImages, optionStock: trackOptions, featured: data.featured, isNew: data.isNew, bestSeller: data.bestSeller, active: data.active, warranty: cleanWarranty(data.warranty) }
    if (data.id) {
      const id = data.id
      // Si se le cambió el nombre a una opción, sus lotes de compra la siguen.
      const renames = (data.renames || []).map((rename) => ({ from: String(rename.from || '').trim(), to: String(rename.to || '').trim() }))
        .filter(({ from, to }) => from && to && from !== to && optionNames.includes(to) && !optionNames.includes(from))
      const previous = await saveTogether(async () => {
        const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1)
        if (!row) throw new Error('Ese producto ya no existe.')
        return {
          product: row, done: () => row,
          writes: [
            ...renames.map(({ from, to }) => db.update(purchases).set({ option: to }).where(and(eq(purchases.productId, id), eq(purchases.option, from)))),
            db.update(products).set({ ...values, ...untouchedStock(row, values, data.seen, renames) }).where(eq(products.id, id)),
          ],
        }
      })
      if (previous.image && previous.image !== data.image) await trashImage(previous.image, 'Imagen reemplazada')
      const keptUrls = new Set(variantImages.map((entry) => entry.image).filter(Boolean))
      for (const old of previous.variantImages || []) {
        if (old.image && !keptUrls.has(old.image)) await trashImage(old.image, 'Imagen de opción reemplazada')
      }
      return id
    }
    const [created] = await db.insert(products).values(values).returning({ id: products.id })
    return created.id
  })

export const deleteProduct = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  await db.update(products).set({ deletedAt: new Date() }).where(eq(products.id, data))
  return true
})

export const restoreProduct = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  await db.update(products).set({ deletedAt: null }).where(eq(products.id, data))
  return true
})

export const purgeProduct = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  const [product] = await db.select({ image: products.image, variantImages: products.variantImages }).from(products).where(eq(products.id, data)).limit(1)
  await db.delete(products).where(eq(products.id, data))
  if (product?.image) await trashImage(product.image, 'Producto eliminado definitivamente desde la papelera')
  for (const variant of product?.variantImages || []) {
    if (variant.image) await trashImage(variant.image, 'Producto eliminado definitivamente desde la papelera')
  }
  return true
})

// ───────────────────────────────────────────────────────────────────────
// ADMIN — pedidos
// ───────────────────────────────────────────────────────────────────────
/** Un pedido tal como está ahora, o un aviso claro si ya no se puede tocar. */
async function readOrder(id: number) {
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1)
  if (!order) throw new Error('Ese pedido ya no existe.')
  if (order.deletedAt) throw new Error('Ese pedido está en la papelera. Restáuralo primero.')
  return order
}

/** Lo que el panel quiso, sobre lo que el pedido tiene AHORA. `visto` es lo que mostraba la pantalla: lo que no se tocó se
 * queda como esté (marcar «Enviado» no le quita el «Pagado» que se puso desde otro teléfono), y si se quiso cambiar algo que
 * ya es otra cosa, se avisa. Un panel abierto desde antes no manda `visto`: se guarda lo que pidió. */
function sobreLoDeAhora(pedido: string, visto: string | undefined, ahora: string) {
  if (visto === undefined || ahora === visto || ahora === pedido) return pedido
  if (pedido === visto) return ahora
  throw new Error(`Este pedido cambió mientras lo veías: ahora está «${ahora}». Recarga la página y, si hace falta, cámbialo otra vez.`)
}

export const updateOrderStatus = createServerFn({ method: 'POST' })
  .validator((data: { id: number; status: string; paymentStatus: string; notes?: string; visto?: { status: string; paymentStatus: string } }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    if (!ORDER_STATUSES.includes(data.status) || !PAYMENT_STATUSES.includes(data.paymentStatus)) throw new Error('Estado inválido.')
    return saveTogether(async () => {
      const order = await readOrder(data.id)
      const wasCancelled = order.status === 'Cancelado'
      const status = sobreLoDeAhora(data.status, data.visto?.status, order.status)
      const paymentStatus = sobreLoDeAhora(data.paymentStatus, data.visto?.paymentStatus, order.paymentStatus)
      const willBeCancelled = status === 'Cancelado'
      // Cancelar un pedido devuelve sus unidades al inventario (el cliente no
      // se lo llevó). Quitarle el "Cancelado" las vuelve a sacar — si todavía
      // hay stock suficiente; si no, avisa y no cambia nada.
      const inventory = wasCancelled === willBeCancelled ? undefined : await loadInventory(order.items.map((item) => item.id))
      if (inventory && willBeCancelled) releaseOrderStock(inventory, order.items)
      const items = inventory && wasCancelled ? retakeOrderStock(inventory, order.items) : order.items
      return {
        inventory, order, done: () => true,
        writes: [db.update(orders).set({ status, paymentStatus, items, ...(data.notes !== undefined ? { notes: data.notes } : {}) }).where(eq(orders.id, data.id))],
      }
    })
  })

export const updateOrder = createServerFn({ method: 'POST' })
  .validator((data: { id: number; customerName: string; email: string; phone: string; address: string; notes: string; items: OrderItem[]; discount?: number; visto?: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    const customerName = data.customerName.trim()
    if (!customerName) throw new Error('El nombre del cliente es obligatorio.')
    if (!data.items.length) throw new Error('El pedido debe tener al menos un producto.')
    return saveTogether(async () => {
      const previous = await readOrder(data.id)
      if (data.visto && data.visto !== comoEstaba(previous)) throw new Error('Este pedido cambió mientras lo editabas. Recarga la página y haz tus cambios sobre lo que tiene ahora. No se guardó nada.')
      const inventory = await loadInventory([...previous.items, ...data.items].map((item) => Number(item.id)))
      // Del navegador solo se toman nombre, cantidad y precio. El costo (y de
      // qué dinero salió) se calcula aquí, a partir del pedido anterior.
      const items: OrderItem[] = data.items.map((item) => {
        const clean = { id: Number(item.id), name: String(item.name || '').trim().slice(0, 200) || 'Producto', price: Math.max(0, Math.round(Number(item.price) || 0)), quantity: Math.max(1, Math.round(Number(item.quantity) || 1)), cost: 0, option: String(item.option || '') }
        // La garantía de cada línea se puede cambiar al editar el pedido.
        const warranty = cleanWarranty(item.warranty)
        return { ...clean, option: itemOption(inventory, clean), ...(warranty ? { warranty } : {}) }
      })
      // Se cuenta por producto Y por opción: de qué lotes salieron las unidades
      // que tenía el pedido y qué cajas las habían pagado.
      const keyOf = (item: { id: number; option?: string }) => `${item.id}::${item.option || ''}`
      const before = new Map<string, Origen[]>()
      for (const item of previous.items) {
        const key = keyOf({ id: item.id, option: itemOption(inventory, item) })
        before.set(key, [...(before.get(key) ?? []), ...lineSources(item)])
      }
      const unitsOf = (sources: Origen[]) => sources.reduce((sum, source) => sum + source.qty, 0)
      const after = new Map<string, number>()
      for (const item of items) after.set(keyOf(item), (after.get(keyOf(item)) ?? 0) + item.quantity)
      const changes = [...new Set([...before.keys(), ...after.keys()])].map((key) => {
        const [id, ...rest] = key.split('::')
        const pool = before.get(key) ?? []
        return { key, productId: Number(id), option: rest.join('::'), pool, extra: (after.get(key) ?? 0) - unitsOf(pool) }
      })
      // Si cambió la cantidad de algún producto (o se quitó uno), el
      // inventario se ajusta solo: menos unidades = vuelven al stock (y a su
      // lote); más unidades = se sacan del stock. Un pedido cancelado no toca
      // el stock.
      const active = previous.status !== 'Cancelado'
      const increases = changes.filter((change) => change.extra > 0 && inventory.products.has(change.productId))
      if (active) checkAvailability(inventory, increases.map((change) => ({ productId: change.productId, option: change.option, quantity: change.extra })))
      const pools = new Map<string, Origen[]>()
      for (const change of changes) {
        if (change.extra >= 0) continue
        // Menos unidades: vuelven a sus lotes, con el dinero de cada caja.
        const { kept, removed } = removeUnits(change.pool, -change.extra)
        if (active) returnStock(inventory, change.productId, change.option, removed)
        pools.set(change.key, kept)
      }
      for (const change of changes) {
        if (change.extra < 0) continue
        const pool = [...change.pool]
        if (change.extra > 0) {
          if (active && increases.includes(change)) {
            // Más unidades: se suman las que se sacan ahora.
            const target = items.find((item) => keyOf(item) === change.key)
            pool.push(...takeStock(inventory, change.productId, change.option, change.extra, target?.name ?? 'un producto'))
          } else {
            // Pedido cancelado (no saca del inventario) o producto que ya no
            // existe: las unidades nuevas toman el costo promedio que ya tenía.
            const units = unitsOf(pool)
            const cost = pool.reduce((sum, source) => sum + source.parts.reduce((acc, part) => acc + part.amount, 0), 0)
            const unitCost = units > 0 ? cost / units : inventory.products.get(change.productId)?.cost ?? 0
            pool.push({ lot: 0, qty: change.extra, parts: [{ fund: 'capital', amount: Math.round(unitCost * change.extra) }] })
          }
        }
        pools.set(change.key, pool)
      }
      // Cada grupo se reparte entre sus líneas (normalmente es una sola).
      for (const [key, pool] of pools) {
        const positions = items.flatMap((item, index) => (keyOf(item) === key ? [index] : []))
        const parts = dealSources(pool, positions.map((position) => items[position].quantity))
        positions.forEach((position, index) => { items[position] = withSources(items[position], parts[index]) })
      }
      const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
      // El descuento nunca puede ser negativo ni superar el subtotal, para
      // que el total del pedido jamás quede en números rojos.
      const discount = Math.min(subtotal, Math.max(0, Math.round(data.discount ?? 0)))
      const total = subtotal - discount
      return {
        inventory, order: previous, done: () => true,
        writes: [db.update(orders).set({ customerName, email: data.email.trim(), phone: data.phone.trim(), address: data.address.trim(), notes: data.notes.trim(), items, discount, total }).where(eq(orders.id, data.id))],
      }
    })
  })

// Mandar un pedido a la papelera devuelve sus unidades al inventario (y a
// su lote), igual que cancelarlo; así el stock nunca queda más bajo de lo
// que hay de verdad. Restaurarlo las vuelve a sacar (si todavía hay). Un
// pedido cancelado ya las devolvió, así que no toca el stock.
export const deleteOrder = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  return saveTogether(async () => {
    const [order] = await db.select().from(orders).where(eq(orders.id, data)).limit(1)
    if (!order || order.deletedAt) return { done: () => true }
    const inventory = await loadInventory(order.items.map((item) => item.id))
    if (order.status !== 'Cancelado') releaseOrderStock(inventory, order.items)
    return { inventory, order, done: () => true, writes: [db.update(orders).set({ deletedAt: new Date() }).where(eq(orders.id, data))] }
  })
})

export const restoreOrder = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  return saveTogether(async () => {
    const [order] = await db.select().from(orders).where(eq(orders.id, data)).limit(1)
    if (!order || !order.deletedAt) return { done: () => true }
    const inventory = await loadInventory(order.items.map((item) => item.id))
    const items = order.status !== 'Cancelado' ? retakeOrderStock(inventory, order.items) : order.items
    return { inventory, order, done: () => true, writes: [db.update(orders).set({ deletedAt: null, items }).where(eq(orders.id, data))] }
  })
})

export const purgeOrder = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  await db.delete(orders).where(eq(orders.id, data))
  return true
})

// Venta hecha POR FUERA de la web (en persona, por WhatsApp, etc.). Se
// registra como un pedido normal —ya entregado y pagado— para que salga en
// Pedidos, descuente el stock (FIFO) y cuente solo en Finanzas. El precio
// por unidad lo pone quien registra la venta (puede ser más bajo que el de
// la tienda, ej. una venta al por mayor).
export const recordManualSale = createServerFn({ method: 'POST' })
  .validator((data: { customerName: string; phone: string; notes: string; paymentStatus: string; token?: string; items: Array<{ productId: number; option: string; quantity: number; price: number }> }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    if (!Array.isArray(data.items) || !data.items.length) throw new Error('Agrega al menos un producto.')
    const lines = data.items.map((item) => ({ productId: Number(item.productId), option: String(item.option || '').trim(), quantity: Math.round(Number(item.quantity)), price: Math.max(0, Math.round(Number(item.price))) }))
    for (const line of lines) {
      if (!line.productId) throw new Error('Elige el producto de cada línea.')
      if (!Number.isFinite(line.quantity) || line.quantity < 1) throw new Error('La cantidad debe ser 1 o más.')
      if (!Number.isFinite(line.price)) throw new Error('El precio no es válido.')
    }
    const customerName = String(data.customerName || '').trim().slice(0, 80) || 'Venta en tienda'
    const phone = String(data.phone || '').trim().slice(0, 30)
    // Clave del envío: la misma venta mandada dos veces (doble toque, o se fue la señal) se registra una sola.
    const accessToken = /^[0-9a-f]{32}$/.test(data.token || '') ? data.token! : ''
    return saveTogether(async () => {
      const [productRows, lotRows, customerRows, [repeated]] = await db.batch([
        ...inventoryReads(lines.map((line) => line.productId)), customerRead({ name: customerName, phone }),
        db.select({ orderNumber: orders.orderNumber, total: orders.total }).from(orders).where(accessToken ? eq(orders.accessToken, accessToken) : sql`false`).limit(1),
      ])
      if (repeated) return { done: () => repeated }
      const inventory = toInventory(productRows, lotRows)
      for (const line of lines) {
        const row = inventory.products.get(line.productId)
        if (!row) throw new Error('Uno de los productos ya no existe.')
        line.option = resolveOption(row, line.option)
        if (parseOptions(row.options).length > 0 && !line.option) throw new Error(`Elige la opción (color/diseño) de ${row.name}.`)
      }
      try {
        checkAvailability(inventory, lines)
      } catch (caught) {
        throw new Error(`${caught instanceof Error ? caught.message : 'No hay suficientes unidades.'} Si tienes más, regístralas primero con «Reponer».`)
      }
      const items: OrderItem[] = lines.map((line) => {
        const row = inventory.products.get(line.productId)!
        const name = lineName(row.name, line.option)
        const taken = takeStock(inventory, row.id, line.option, line.quantity, name)
        return withSources({ id: row.id, name, price: line.price, quantity: line.quantity, cost: 0, option: line.option, ...(row.warranty ? { warranty: row.warranty } : {}) }, taken)
      })
      const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
      const customer = phone ? customerFor(customerRows, { name: customerName, phone }) : { customerId: null, writes: [] }
      const orderNumber = makeFolio('VTA')
      return {
        inventory, done: () => ({ orderNumber, total }),
        writes: [...customer.writes, db.insert(orders).values({
          orderNumber, customerId: customer.customerId, customerName, email: '', phone, address: '', items, total, accessToken,
          status: 'Entregado', paymentStatus: PAYMENT_STATUSES.includes(data.paymentStatus) ? data.paymentStatus : 'Pagado',
          notes: ['Venta por fuera', String(data.notes || '').trim()].filter(Boolean).join(' · ').slice(0, 500),
        })],
      }
    })
  })

// ───────────────────────────────────────────────────────────────────────
// ADMIN — contenido del sitio
// ───────────────────────────────────────────────────────────────────────
export const saveContent = createServerFn({ method: 'POST' }).validator((data: Record<string, string>) => data).handler(async ({ data }) => {
  await requireAdmin()
  // Todo en UNA sola consulta (antes era una consulta por cada campo,
  // ~40 viajes a Neon uno tras otro: por eso "Guardar" tardaba tanto).
  const rows = Object.entries(data || {})
    // El capital inicial y el % de reinversión solo se cambian en Finanzas:
    // «Textos» manda todo lo que cargó al abrirse y podría traerlos viejos.
    .filter(([key]) => typeof key === 'string' && key.length > 0 && key.length <= 64 && !isServerOnly(key) && !FINANCE_KEYS.includes(key))
    // Los correos de avisos se guardan limpios: "a@x.com, b@y.com".
    .map(([key, value]) => ({ key, value: key === 'notificationEmail' ? parseEmailList(String(value ?? '')).join(', ') : String(value ?? '') }))
  if (rows.length) await db.insert(content).values(rows).onConflictDoUpdate({ target: content.key, set: { value: sql`excluded.value` } })
  return true
})

// Capital inicial y % que se reinvierte. Al cambiar el %, los pedidos que ya
// estaban pagados se marcan con el % de antes: lo ganado hasta hoy se queda
// repartido como estaba y el nuevo solo cuenta para lo que se pague después.
export const saveFinanceSettings = createServerFn({ method: 'POST' })
  .validator((data: { capitalInicial: number; reinvestPercent: number }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    const capitalInicial = Math.round(Number(data.capitalInicial))
    if (!Number.isFinite(capitalInicial) || capitalInicial < 0) throw new Error('El capital inicial no puede ser negativo.')
    const percent = Math.round(Number(data.reinvestPercent))
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new Error('El % que se reinvierte debe ser de 0 a 100.')
    return saveTogether(async () => {
      const money = await leerDinero()
      const after = money.capitalDisponible + capitalInicial - money.capitalInicial
      if (after < 0 && after < money.capitalDisponible) throw new Error(`No se puede: con ese capital inicial, el dinero del negocio quedaría en ${pesos(after)}.`)
      const [row] = await db.select().from(content).where(eq(content.key, 'reinvestPercent')).limit(1)
      const before = porcentajeGuardado(row?.value)
      return {
        locks: [candadoDinero()], done: () => ({ changed: before !== percent }),
        checks: [money.sigueIgual, sql`coalesce((select ${content.value} from ${content} where ${content.key} = 'reinvestPercent'), '') = ${row?.value ?? ''}`],
        writes: [
          ...(before !== percent ? [db.update(orders).set({ reinvestPercent: before }).where(and(eq(orders.paymentStatus, 'Pagado'), isNull(orders.reinvestPercent)))] : []),
          db.insert(content).values([{ key: 'capitalInicial', value: String(capitalInicial) }, { key: 'reinvestPercent', value: String(percent) }]).onConflictDoUpdate({ target: content.key, set: { value: sql`excluded.value` } }),
        ],
      }
    })
  })

// ───────────────────────────────────────────────────────────────────────
// ADMIN — clientes
// ───────────────────────────────────────────────────────────────────────
export const saveCustomer = createServerFn({ method: 'POST' })
  .validator((data: { id?: number; name: string; email: string; phone: string; address: string; notes: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    const name = data.name.trim()
    if (!name) throw new Error('El nombre es obligatorio.')
    const values = { name, email: data.email.trim(), phone: data.phone.trim(), address: data.address.trim(), notes: data.notes.trim() }
    if (data.id) {
      await db.update(customers).set(values).where(eq(customers.id, data.id))
      return data.id
    }
    const [created] = await db.insert(customers).values(values).returning({ id: customers.id })
    return created.id
  })

export const deleteCustomer = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  await db.update(customers).set({ deletedAt: new Date() }).where(eq(customers.id, data))
  return true
})

export const restoreCustomer = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  await db.update(customers).set({ deletedAt: null }).where(eq(customers.id, data))
  return true
})

export const purgeCustomer = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  await db.delete(customers).where(eq(customers.id, data))
  return true
})

// ───────────────────────────────────────────────────────────────────────
// ADMIN — Finanzas (compras y gastos)
// ───────────────────────────────────────────────────────────────────────

// Registra una compra/reposición de inventario: suma el stock del
// producto y crea un lote nuevo (las ventas consumen primero el lote más
// viejo — FIFO). Si se registró mal, se puede borrar (ver deletePurchase).
// La compra se puede pagar con varias cajas (`funds`: cuánto pone cada una) y
// hasta una sola unidad puede llevar dinero de varias. Cada lote guarda lo que
// puso cada caja y, al vender, a cada una le vuelve lo suyo. Los montos tienen
// que sumar exactamente la compra y ninguna caja puede quedar en negativo: el
// saldo se comprueba aquí, al guardar, y no con lo que decía la pantalla.
// `token` es la clave del envío: repetirlo (por ejemplo, porque se fue la
// señal) no registra la compra dos veces.
type LotLine = { option: string; quantity: number; unitCost: number }
const cleanLotLines = (list: unknown): LotLine[] => (Array.isArray(list) ? list as LotLine[] : [])
  .map((line) => ({ option: String(line?.option || '').trim(), quantity: Math.round(Number(line?.quantity)), unitCost: Math.max(0, Math.round(Number(line?.unitCost))) }))
  .filter((line) => Number.isFinite(line.quantity) && line.quantity > 0)

/** Cómo se guarda en un lote quién lo pagó: una caja sola va en `fund` (igual
 * que siempre) y varias, en `funding`. */
function lotFunding(parts: Aporte[]) {
  if (parts.length > 1) return { fund: 'mixto', partnerId: null, funding: parts.map((part) => ({ ...part, left: part.amount })) }
  const { fund } = parts[0]
  return { fund: fund.split(':')[0], partnerId: socioDeCaja(fund) || null, funding: null }
}

export const recordPurchase = createServerFn({ method: 'POST' })
  .validator((data: { productId: number; notes: string; token?: string; lines: LotLine[]; funds: Aporte[] }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    const productId = Number(data.productId)
    const notes = String(data.notes || '').trim().slice(0, 300)
    const requestKey = /^[0-9a-f]{32}$/.test(data.token || '') ? data.token! : ''
    const bought = cleanLotLines(data.lines)
    if (!bought.length) throw new Error('Pon cuántas unidades compraste (al menos 1).')
    if (bought.some((line) => !Number.isFinite(line.unitCost))) throw new Error('El costo no es válido.')
    // Un panel que quedó abierto desde antes de esta versión no manda las cajas.
    if (!Array.isArray(data.funds)) throw new Error('El panel se actualizó. Recarga la página y registra la compra otra vez.')
    const total = costoDeLineas(bought)
    const amounts = new Map<string, number>()
    for (const part of data.funds) {
      const amount = Math.round(Number(part?.amount))
      if (!Number.isFinite(amount) || amount < 0) throw new Error('El monto que sale de cada dinero no es válido.')
      if (amount > 0 || total === 0) amounts.set(String(part?.fund || ''), (amounts.get(String(part?.fund || '')) ?? 0) + amount)
    }
    const parts = [...amounts].map(([fund, amount]) => ({ fund, amount }))
    if (!parts.length) throw new Error('Elige con qué dinero se hizo la compra.')
    if (parts.reduce((sum, part) => sum + part.amount, 0) !== total) throw new Error(`Lo que sale de cada dinero tiene que sumar ${pesos(total)}. No se guardó nada.`)
    return saveTogether(async () => {
      const money = await leerDinero()
      const saved = requestKey ? money.purchases.filter((lot) => lot.requestKey === requestKey) : []
      if (saved.length) return { done: () => ({ lots: saved.length, total: saved.reduce((sum, lot) => sum + lot.totalCost, 0), funds: [...new Set(saved.flatMap((lot) => aportesDelLote(lot).map((part) => part.fund)))], repeated: true }) }

      for (const { fund, amount } of parts) {
        const partner = money.partnerStats.find((stat) => stat.partner.id === socioDeCaja(fund))?.partner
        if (!['capital', 'reinversion', 'retirar'].includes(fund) && !partner?.active) throw new Error('Elige el socio con cuyo dinero se hizo la compra.')
        const balance = money.saldo(fund)
        if (amount > 0 && amount > balance) throw new Error(`No alcanza: en ${cajaEnFrase(fund, partner?.name)} hay ${pesos(balance)} y esta compra necesita ${pesos(amount)}. No se guardó nada.`)
      }

      const inventory = await loadInventory([productId])
      const product = inventory.products.get(productId)
      if (!product) throw new Error('Ese producto ya no existe.')
      const tracking = tracksOptionStock(product)
      const options = parseOptions(product.options)
      if (tracking && bought.some((line) => !options.includes(line.option))) throw new Error('Elige la opción de cada compra.')
      // Cada línea es un lote (en un producto con cantidad por opción, uno por
      // cada opción que se compró) y guarda lo que puso cada caja en él.
      const paid = pagarLineas(bought, parts)
      const lots = bought.map((line, index) => ({
        productId: product.id, productName: product.name, option: tracking ? line.option : '', ...lotFunding(paid[index]),
        quantity: line.quantity, unitCost: line.unitCost, totalCost: line.quantity * line.unitCost, remainingQuantity: line.quantity, notes, requestKey,
      }))
      // FIFO: este lote nuevo solo se vuelve "el costo actual" si ya no
      // queda stock de lotes anteriores (o sea, si es el próximo que se va a
      // consumir). Si todavía hay stock viejo, el costo mostrado no cambia
      // hasta que ese stock se agote.
      if (product.stock <= 0) product.cost = lots[0].unitCost
      for (const lot of lots) changeStock(inventory, product.id, lot.option, lot.quantity)
      return {
        inventory, locks: [candadoDinero()], checks: [money.sigueIgual],
        done: () => ({ lots: lots.length, total, funds: parts.map((part) => part.fund), repeated: false }),
        writes: [db.insert(purchases).values(lots)],
      }
    })
  })

// Elimina una compra registrada por error (ej. una de prueba). Solo
// resta del stock la parte de ese lote que TODAVÍA no se ha vendido
// (remainingQuantity) — lo que ya se vendió de ese lote se queda como
// está, porque esas ventas ya guardaron su propio costo y no se tocan.
// Al bajar su totalCost, ese dinero vuelve solo en Finanzas a la caja con
// que se pagó (Dinero del negocio, Dinero para reinvertir o el de un socio).
export const deletePurchase = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  return saveTogether(async () => {
    const { inventory, lot } = await loadLot(Number(data))
    const left = lot.remainingQuantity
    if (left <= 0) throw new Error('Ese lote ya se vendió completo: no queda nada que quitar.')
    const sold = lot.quantity - left
    const product = inventory.products.get(lot.productId)
    const soldParts = soldFunding(lot)
    takeFromLot(lot, left)
    // Lote general (de antes de separar por opción): no se sabe de cuál
    // opción eran esas unidades, así que las cantidades no se tocan; el
    // panel avisa para corregirlas a mano en «Editar».
    const adjustByHand = Boolean(product && tracksOptionStock(product) && !lot.option)
    if (!adjustByHand) changeStock(inventory, lot.productId, lot.option, -left)
    syncCurrentCost(inventory, lot.productId)
    return {
      inventory, done: () => ({ adjustByHand }),
      writes: [sold > 0
        // Ya se vendieron unidades de este lote: esas ventas guardaron este
        // costo, así que el lote no se puede borrar entero sin descuadrar las
        // Finanzas (el Capital disponible subiría de más). En vez de borrarlo,
        // se reduce a lo que ya se vendió y solo se quita lo que queda.
        ? db.update(purchases).set({ quantity: sold, totalCost: sold * lot.unitCost, funding: soldParts, notes: `${lot.notes ? `${lot.notes} · ` : ''}ajustada: se quitaron ${left} sin vender` }).where(eq(purchases.id, lot.id))
        : db.delete(purchases).where(eq(purchases.id, lot.id))],
    }
  })
})

/** De un lote pagado con varias cajas, lo que puso cada una en lo ya vendido
 * (para cuando se quita del lote lo que quedaba). */
const soldFunding = (lot: PurchaseRow) => lot.funding?.length ? lot.funding.map((part) => ({ fund: part.fund, amount: part.amount - part.left, left: 0 })) : null

/** Un lote con el inventario de su producto. */
async function loadLot(id: number) {
  const [row] = await db.select({ productId: purchases.productId }).from(purchases).where(eq(purchases.id, id)).limit(1)
  const inventory = row ? await loadInventory([row.productId]) : undefined
  const lot = inventory?.lots.find((item) => item.id === id)
  if (!inventory || !lot) throw new Error('Esa compra ya no existe.')
  return { inventory, lot }
}

// Reparte un lote "general" (sin opción, ej. una compra registrada antes de
// separar por opción) entre las opciones del producto: "de estos 8 a 26,
// 3 son negro/amarillo y 5 son azul MagSafe". No cambia cuántas unidades
// hay ni el dinero gastado: solo deja claro de qué opción es cada unidad
// para que, al vender, cada opción salga con SU costo. Los lotes nuevos
// conservan la fecha del original, así siguen en su mismo turno (FIFO).
export const splitPurchase = createServerFn({ method: 'POST' })
  .validator((data: { id: number; parts: Array<{ option: string; quantity: number }> }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    return saveTogether(async () => {
      const { inventory, lot } = await loadLot(Number(data.id))
      if (lot.option) throw new Error('Este lote ya pertenece a una opción.')
      const left = lot.remainingQuantity
      if (left <= 0) throw new Error('De este lote ya no queda nada por repartir.')
      const product = inventory.products.get(lot.productId)
      if (!product) throw new Error('El producto de esta compra ya no existe.')
      const options = parseOptions(product.options)
      if (!options.length) throw new Error('Este producto no tiene opciones para repartir.')
      const byOption = new Map<string, number>()
      for (const part of Array.isArray(data.parts) ? data.parts : []) {
        const quantity = Math.round(Number(part.quantity))
        if (!Number.isFinite(quantity) || quantity <= 0) continue
        const option = String(part.option || '').trim()
        if (!options.includes(option)) throw new Error(`La opción «${option}» ya no existe en este producto.`)
        byOption.set(option, (byOption.get(option) ?? 0) + quantity)
      }
      const total = [...byOption.values()].reduce((sum, quantity) => sum + quantity, 0)
      if (total !== left) throw new Error(`Tienes que repartir exactamente ${left} (llevas ${total}).`)
      syncCurrentCost(inventory, lot.productId)
      const sold = lot.quantity - left
      // Cada opción se lleva su parte de lo que puso cada caja.
      const soldParts = soldFunding(lot)
      const newLots = [...byOption.entries()].map(([option, quantity]) => ({
        productId: lot.productId, productName: lot.productName, option, requestKey: lot.requestKey, quantity, unitCost: lot.unitCost,
        ...(lot.funding?.length ? lotFunding(takeFromLot(lot, quantity)) : { fund: lot.fund, partnerId: lot.partnerId, funding: null }),
        totalCost: quantity * lot.unitCost, remainingQuantity: quantity, notes: lot.notes, createdAt: lot.createdAt,
      }))
      lot.remainingQuantity = 0
      return {
        inventory, done: () => true,
        writes: [
          db.insert(purchases).values(newLots),
          sold > 0
            ? db.update(purchases).set({ quantity: sold, totalCost: sold * lot.unitCost, funding: soldParts }).where(eq(purchases.id, lot.id))
            : db.delete(purchases).where(eq(purchases.id, lot.id)),
        ],
      }
    })
  })

// ───────────────────────────────────────────────────────────────────────
// ADMIN — socios (personas que ponen dinero para comprar mercancía)
// ───────────────────────────────────────────────────────────────────────
export const savePartner = createServerFn({ method: 'POST' })
  .validator((data: { id?: number; name: string; capital: number; percent: number; notes?: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    await ensureSchema()
    const name = String(data.name || '').trim().slice(0, 80)
    if (!name) throw new Error('Escribe el nombre del socio.')
    const capital = Math.round(Number(data.capital))
    if (!Number.isFinite(capital) || capital < 0) throw new Error('Lo que invirtió no puede ser negativo.')
    const percent = Math.round(Number(data.percent))
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new Error('El porcentaje debe ser de 0 a 100.')
    const values = { name, capital, percent, notes: String(data.notes || '').trim().slice(0, 300) }
    if (data.id) {
      const id = Number(data.id)
      return saveTogether(async () => {
        const money = await leerDinero()
        const stat = money.partnerStats.find((item) => item.partner.id === id)
        if (!stat) throw new Error('Ese socio ya no existe.')
        // Bajar lo que invirtió, o mover su %, no puede dejar en negativo su
        // dinero ni el de la dueña: ya se gastó.
        const moved = Math.round((stat.ganancia * percent) / 100) - stat.parteSocio
        const his = stat.caja + capital - stat.partner.capital + moved
        if (his < 0 && his < stat.caja) throw new Error(`No se puede: el dinero de ${stat.partner.name} quedaría en ${pesos(his)}. Parte de lo que invirtió ya está en mercancía o se le entregó.`)
        const yours = money.disponibleRetirar - moved
        if (yours < 0 && moved > 0) throw new Error(`No se puede: con ese porcentaje «Puedes retirar» quedaría en ${pesos(yours)}, porque ya sacaste parte de esa ganancia.`)
        return { locks: [candadoDinero()], checks: [money.sigueIgual], done: () => id, writes: [db.update(partners).set({ ...values, active: true }).where(eq(partners.id, id))] }
      })
    }
    const [created] = await db.insert(partners).values(values).returning({ id: partners.id })
    return created.id
  })

// Quitar un socio: si nunca se compró nada con su dinero ni se le pagó, se
// borra. Si ya tiene historial, solo se oculta (deja de salir en «Reponer»)
// para que las cuentas de lo que ya se vendió no cambien.
export const removePartner = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  await ensureSchema()
  const id = Number(data)
  const [lot] = await db.select({ id: purchases.id }).from(purchases).where(or(eq(purchases.partnerId, id), sql`${purchases.funding} @> ${JSON.stringify([{ fund: `socio:${id}` }])}::jsonb`, sql`${purchases.funding} @> ${JSON.stringify([{ fund: `ganancia:${id}` }])}::jsonb`)).limit(1)
  const [paid] = await db.select({ id: expenses.id }).from(expenses).where(eq(expenses.partnerId, id)).limit(1)
  if (lot || paid) {
    await db.update(partners).set({ active: false }).where(eq(partners.id, id))
    return { archived: true }
  }
  await db.delete(partners).where(eq(partners.id, id))
  return { archived: false }
})

// Pasa la ganancia pendiente de un socio a su capital (como si reinvirtiera
// lo que le toca): sube `capital` y anota un movimiento `toCapital` por lo
// mismo, así baja su ganancia, sube su capital y todo su dinero junto no cambia. Las dos cosas se guardan
// juntas o no se guarda ninguna, y nunca más de lo que se le debe ahora: tocar
// dos veces no lo pasa dos veces.
export const capitalizePartnerProfit = createServerFn({ method: 'POST' })
  .validator((data: { partnerId: number; amount: number }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    const amount = Math.round(Number(data.amount))
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('No hay ganancia pendiente para pasar a capital.')
    return saveTogether(async () => {
      const money = await leerDinero()
      const stat = money.partnerStats.find((item) => item.partner.id === Number(data.partnerId))
      if (!stat || !stat.partner.active) throw new Error('Ese socio ya no existe.')
      const { partner, leQueda } = stat
      if (amount > leQueda) throw new Error(leQueda > 0 ? `A ${partner.name} ahora le quedan ${pesos(leQueda)} de ganancia, menos de lo que ibas a pasar. No se guardó nada.` : `A ${partner.name} ya no le queda ganancia por pasar a su capital.`)
      return {
        locks: [candadoDinero()], checks: [money.sigueIgual], done: () => ({ name: partner.name, amount }),
        writes: [
          db.update(partners).set({ capital: partner.capital + amount }).where(eq(partners.id, partner.id)),
          db.insert(expenses).values({ type: 'socio', description: `Ganancia pasada a capital de ${partner.name}`, amount, partnerId: partner.id, toCapital: true }),
        ],
      }
    })
  })

// Registra un gasto del negocio, un gasto/retiro personal o un pago a un
// socio. `type` 'negocio' sale del Capital disponible (no toca la ganancia a
// repartir); 'personal' se resta de lo que ya le corresponde a Yeilin, sin
// tocar la ganancia del negocio; 'socio' sale de la caja de ese socio
// (`partnerId`): es dinero que se le entregó.
// Un retiro personal: «Puedes retirar» es lo de Yeilin + su parte de la
// ganancia con los socios («Te toca a ti»). Primero sale de lo suyo; lo que no
// alcance sale de su parte con un socio: `partnerAmount` (de `partnerId`), que
// se resta en Socios. El dinero del socio no se toca. El panel calcula el reparto.
// Ninguno puede sacar más de lo que hay: el saldo se comprueba al guardar.
export const recordExpense = createServerFn({ method: 'POST' })
  .validator((data: { type: 'negocio' | 'personal' | 'socio'; description: string; amount: number; partnerId?: number; partnerAmount?: number }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    await ensureSchema()
    const description = data.description.trim()
    const amount = Math.max(0, Math.round(data.amount))
    if (!description) throw new Error('Escribe una descripción del gasto.')
    if (amount <= 0) throw new Error('El monto debe ser mayor a 0.')
    const type = data.type === 'socio' || data.type === 'personal' ? data.type : 'negocio'
    const partnerAmount = type === 'personal' ? Math.round(Number(data.partnerAmount) || 0) : 0
    if (partnerAmount < 0 || partnerAmount > amount) throw new Error('Lo que sale de tu parte con el socio no puede ser más que el retiro.')
    return saveTogether(async () => {
      const money = await leerDinero()
      const stat = type === 'socio' || partnerAmount > 0 ? money.partnerStats.find((item) => item.partner.id === Number(data.partnerId)) : undefined
      if ((type === 'socio' || partnerAmount > 0) && !stat) throw new Error('Ese socio ya no existe.')
      // El mismo gasto otra vez en menos de dos minutos es un doble toque, o que se fue la señal y no se vio que ya quedó.
      const [repetido] = await db.select({ id: expenses.id }).from(expenses).where(and(eq(expenses.type, type), eq(expenses.description, description), eq(expenses.amount, amount), sql`${expenses.partnerId} is not distinct from ${stat?.partner.id ?? null}::int`, sql`${expenses.createdAt} > now() - interval '2 minutes'`)).limit(1)
      if (repetido) throw new Error(`Ya guardaste «${description}» por ${pesos(amount)} hace un momento: míralo en la lista de gastos. Si de verdad es otro gasto igual, ponle otra descripción.`)
      const balance = type === 'socio' ? stat!.caja : type === 'personal' ? money.disponibleRetirar : money.capitalDisponible
      const place = type === 'socio' ? `el dinero de ${stat!.partner.name}` : type === 'personal' ? '«Puedes retirar»' : 'el dinero del negocio'
      if (amount > balance) throw new Error(`No alcanza: en ${place} hay ${pesos(balance)}. No se guardó nada.`)
      if (partnerAmount > 0 && partnerAmount > stat!.restante) throw new Error(`De tu parte con ${stat!.partner.name} solo quedan ${pesos(stat!.restante)}. No se guardó nada.`)
      return {
        locks: [candadoDinero()], checks: [money.sigueIgual], done: () => true,
        writes: [db.insert(expenses).values({ type, description, amount, partnerId: stat?.partner.id ?? null, partnerAmount })],
      }
    })
  })

// Para retiros de antes de la regla: ya usaron parte de lo que a Yeilin le
// toca con un socio, pero no quedó anotado. Anota esa parte (`amount`, que
// calcula el panel) en los retiros personales, del más nuevo al más viejo,
// sin pasar del monto de cada uno, para que se reste en Socios.
export const coverWithdrawalsWithPartner = createServerFn({ method: 'POST' })
  .validator((data: { partnerId: number; amount: number }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    await ensureSchema()
    let left = Math.round(Number(data.amount) || 0)
    if (left <= 0) throw new Error('No hay nada que anotar en Socios.')
    const [partner] = await db.select({ id: partners.id }).from(partners).where(eq(partners.id, Number(data.partnerId))).limit(1)
    if (!partner) throw new Error('Ese socio ya no existe.')
    const rows = await db.select().from(expenses).where(eq(expenses.type, 'personal')).orderBy(desc(expenses.createdAt), desc(expenses.id))
    let covered = 0
    for (const row of rows) {
      if (left <= 0) break
      // Un retiro que ya tiene parte de OTRO socio no se toca.
      if (row.partnerId && row.partnerId !== partner.id && row.partnerAmount > 0) continue
      const room = row.amount - Math.max(0, row.partnerAmount)
      if (room <= 0) continue
      const take = Math.min(room, left)
      await db.update(expenses).set({ partnerId: partner.id, partnerAmount: Math.max(0, row.partnerAmount) + take }).where(eq(expenses.id, row.id))
      left -= take
      covered += take
    }
    if (!covered) throw new Error('No hay retiros personales donde anotarlo.')
    return { covered }
  })

export const deleteExpense = createServerFn({ method: 'POST' }).validator((id: number) => id).handler(async ({ data }) => {
  await requireAdmin()
  return saveTogether(async () => {
    const [expense] = await db.select().from(expenses).where(eq(expenses.id, Number(data))).limit(1)
    if (!expense) return { done: () => true }
    const remove = db.delete(expenses).where(eq(expenses.id, expense.id))
    const [partner] = expense.toCapital && expense.partnerId ? await db.select().from(partners).where(eq(partners.id, expense.partnerId)).limit(1) : []
    if (!partner) return { done: () => true, writes: [remove] }
    // Ganancia pasada a capital: al deshacerlo, el capital vuelve a bajar lo
    // mismo. Si no, el socio tendría ese dinero dos veces.
    if (partner.capital < expense.amount) throw new Error(`No se puede deshacer: lo que invirtió ${partner.name} se cambió a mano y ahora es menos que esos ${pesos(expense.amount)}. Corrígelo primero en Socios.`)
    return {
      locks: [candadoDinero()], done: () => true,
      checks: [sql`exists (select 1 from ${expenses} where ${expenses.id} = ${expense.id})`, sql`exists (select 1 from ${partners} where ${partners.id} = ${partner.id} and ${partners.capital} = ${partner.capital})`],
      writes: [db.update(partners).set({ capital: partner.capital - expense.amount }).where(eq(partners.id, partner.id)), remove],
    }
  })
})

// ───────────────────────────────────────────────────────────────────────
// NOTIFICACIONES AL TELÉFONO (app del panel admin) — ver src/lib/push.ts
// ───────────────────────────────────────────────────────────────────────
const PUSH_SUBJECT = 'https://jbtechstore.com'

function formatMoney(cents: number) {
  return `${cents < 0 ? '-' : ''}RD$${Math.round(Math.abs(cents) / 100).toLocaleString('en-US')}`
}

/** Claves VAPID de la tienda: se crean solas la primera vez y se guardan
 * (juntas, en una sola fila) en la tabla de contenido. Nunca se mandan a
 * la tienda pública ni al panel. */
async function getVapidKeys(): Promise<VapidKeys> {
  const read = async () => {
    const [row] = await db.select().from(content).where(eq(content.key, 'vapidKeys')).limit(1)
    if (!row?.value) return null
    try { return JSON.parse(row.value) as VapidKeys } catch { return null }
  }
  const existing = await read()
  if (existing?.publicKey && existing.privateJwk) return existing
  const fresh = await generateVapidKeys()
  await db.insert(content).values({ key: 'vapidKeys', value: JSON.stringify(fresh) }).onConflictDoNothing()
  return (await read()) ?? fresh
}

async function sendToSubscriptions(rows: Array<{ id: number; endpoint: string; p256dh: string; auth: string }>, message: PushMessage) {
  if (!rows.length) return { sent: 0, failed: 0, problem: '' }
  const keys = await getVapidKeys()
  const results = await Promise.all(rows.map((row) => sendPush(row, message, keys, PUSH_SUBJECT)))
  // Si Google/Microsoft/Apple fallaron un momento (sin conexión, "muy
  // ocupado" o error de su lado), se intenta una vez más antes de rendirse.
  const retry = rows.map((_, index) => index).filter((index) => results[index].result === 'error' && (results[index].status === 0 || results[index].status === 429 || results[index].status >= 500))
  if (retry.length) {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await Promise.all(retry.map(async (index) => { results[index] = await sendPush(rows[index], message, keys, PUSH_SUBJECT) }))
  }
  // Aparatos que ya no existen (app desinstalada o permiso quitado): fuera.
  const gone = rows.filter((_, index) => results[index].result === 'gone').map((row) => row.id)
  if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone))
  const firstProblem = results.find((item) => item.result !== 'ok')
  return {
    sent: results.filter((item) => item.result === 'ok').length,
    failed: results.filter((item) => item.result !== 'ok').length,
    problem: firstProblem ? `${firstProblem.result === 'gone' ? 'el aparato ya no acepta avisos' : 'error'} (código ${firstProblem.status || 'sin respuesta'}${firstProblem.detail ? `: ${firstProblem.detail}` : ''})` : '',
  }
}

async function notifyAdmins(message: PushMessage) {
  await ensureSchema()
  const rows = await db.select().from(pushSubscriptions)
  return sendToSubscriptions(rows, message)
}

/** Lo que la app necesita para activar las notificaciones en un aparato. */
export const getPushSetup = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin()
  const keys = await getVapidKeys()
  const rows = await db.select({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint, label: pushSubscriptions.label, createdAt: pushSubscriptions.createdAt }).from(pushSubscriptions).orderBy(desc(pushSubscriptions.createdAt))
  return { publicKey: keys.publicKey, devices: rows.map((row) => ({ id: row.id, endpoint: row.endpoint, label: row.label, createdAt: row.createdAt })) }
})

export const savePushSubscription = createServerFn({ method: 'POST' })
  .validator((data: { endpoint: string; p256dh: string; auth: string; label: string }) => data)
  .handler(async ({ data }) => {
    await requireAdmin()
    const endpoint = String(data.endpoint || '')
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) throw new Error('La suscripción del navegador no es válida.')
    if (!data.p256dh || !data.auth) throw new Error('Faltan las claves de la suscripción.')
    const values = { endpoint, p256dh: String(data.p256dh).slice(0, 200), auth: String(data.auth).slice(0, 100), label: String(data.label || '').slice(0, 80) }
    await db.insert(pushSubscriptions).values(values).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh: values.p256dh, auth: values.auth, label: values.label } })
    return true
  })

export const removePushSubscription = createServerFn({ method: 'POST' }).validator((endpoint: string) => endpoint).handler(async ({ data }) => {
  await requireAdmin()
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, String(data || '')))
  return true
})

/** Manda un aviso de prueba (a este aparato o, sin endpoint, a todos). */
export const sendTestPush = createServerFn({ method: 'POST' }).validator((endpoint: string) => endpoint).handler(async ({ data }) => {
  await requireAdmin()
  const rows = data
    ? await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, String(data)))
    : await db.select().from(pushSubscriptions)
  if (!rows.length) throw new Error('Este aparato todavía no tiene las notificaciones activadas.')
  const result = await sendToSubscriptions(rows, { title: '🔔 Notificaciones activadas', body: 'Así te va a llegar cada pedido nuevo de la tienda.', url: '/admin?tab=pedidos', tag: 'prueba' })
  if (!result.sent) throw new Error(`No se pudo entregar la prueba: ${result.problem}. Toca «Activar notificaciones» otra vez.`)
  return result
})
