// Tipos y funciones que comparten las piezas de la tienda. La lógica viene
// tal cual de la versión anterior de Storefront.tsx: aquí solo se ordenó.
import type { ComponentType } from 'react'
import { BatteryCharging, Gamepad2, Headphones, Laptop, LayoutGrid, Package, ShieldCheck, Smartphone, Watch } from 'lucide-react'
import { getMyOrders, type CartLine } from '@/lib/store'
import { hasOwnPrice, optionStock, parseOptions as parseOptionList, priceRange, tracksOptionStock } from '@/lib/variants'
import type { ProductVariant } from '@/lib/variants'
import { money } from '../ui'

export type Product = {
  id: number
  name: string
  category: string
  description: string
  options: string
  price: number
  originalPrice: number
  stock: number
  image: string
  variantImages: ProductVariant[]
  optionStock: boolean
  featured: boolean
  isNew: boolean
  bestSeller: boolean
  warranty?: string
}
export type StoreData = { products: Product[]; content: Record<string, string> }

/** Comparte un artículo con su enlace propio (/p/<id>), que abre la tienda
 * con ese artículo y sale con su foto en WhatsApp. En el teléfono abre el
 * menú de compartir (WhatsApp, Instagram, Messenger…); si no hay, copia el
 * enlace. */
export async function shareProduct(product: Product, onCopied: () => void) {
  const url = `${window.location.origin}/p/${product.id}`
  const range = priceRange(product)
  const text = `Mira este artículo en JB Tech Store: ${product.name} · ${range.min !== range.max ? 'desde ' : ''}${money(range.min)}`
  if (navigator.share) {
    try { await navigator.share({ title: product.name, text, url }) } catch { /* cerró el menú */ }
    return
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); onCopied() } catch { /* sin portapapeles */ }
}

// ─── Mis pedidos ───────────────────────────────────────────────────────
// El teléfono guarda el número de cada pedido con su clave secreta (y los
// datos del cliente para no escribirlos otra vez). Con eso el cliente ve
// cómo va su pedido y lo corrige o cancela mientras esté pendiente.
export const MY_ORDERS_KEY = 'jb-mis-pedidos'
export const CUSTOMER_KEY = 'jb-cliente'
export type OrderKey = { orderNumber: string; token: string }
export type MyOrder = Awaited<ReturnType<typeof getMyOrders>>[number]
export type SavedCustomer = { name: string; phone: string; email: string; address: string }

export function readMyOrders(): OrderKey[] {
  try { const list = JSON.parse(localStorage.getItem(MY_ORDERS_KEY) || '[]'); return Array.isArray(list) ? list.filter((item) => item?.orderNumber && item?.token) : [] } catch { return [] }
}
export function rememberOrder(key: OrderKey) {
  try { localStorage.setItem(MY_ORDERS_KEY, JSON.stringify([key, ...readMyOrders().filter((item) => item.orderNumber !== key.orderNumber)].slice(0, 30))) } catch { /* sin almacenamiento */ }
}
/** Clave secreta de un pedido nuevo: 32 letras y números al azar. */
export function newOrderToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
export function readCustomer(): SavedCustomer | null {
  try { const value = JSON.parse(localStorage.getItem(CUSTOMER_KEY) || 'null'); return value && typeof value === 'object' ? value : null } catch { return null }
}

export const ORDER_STEPS = ['Pendiente', 'Confirmado', 'Preparando', 'Enviado', 'Entregado']
export const STEP_LABEL: Record<string, string> = { Pendiente: 'Recibido', Confirmado: 'Confirmado', Preparando: 'Preparando', Enviado: 'En camino', Entregado: 'Entregado', Cancelado: 'Cancelado' }

// La foto/descripción/precio/cantidad propios de cada opción (color,
// diseño, modelo…) salen de src/lib/variants.ts (variantFor, optionPrice,
// optionStock…), el mismo archivo que usa el servidor para cobrar y
// descontar, así la tienda y el pedido nunca calculan distinto.
export function parseOptions(product: Product) {
  return parseOptionList(product.options)
}

/** Opción que se muestra elegida al abrir: la pedida si todavía se puede
 * comprar; si no, la primera que tenga unidades. */
export function defaultOption(product: Product, preferred?: string) {
  const options = parseOptions(product)
  if (preferred && options.includes(preferred) && optionStock(product, preferred) > 0) return preferred
  if (tracksOptionStock(product)) return options.find((option) => optionStock(product, option) > 0) ?? preferred ?? options[0] ?? ''
  return preferred && options.includes(preferred) ? preferred : options[0] ?? ''
}

/** Quita mayúsculas y acentos, para que «audifono» encuentre «Audífonos». */
export const normalizeText = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** ¿El producto coincide con lo que se escribió en el buscador? Tienen que
 * aparecer todas las palabras, en el nombre, la descripción, las opciones o
 * la categoría. */
export function matchesQuery(product: Product, query: string) {
  const words = normalizeText(query).split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const haystack = normalizeText(`${product.name} ${product.description} ${product.options} ${product.category}`)
  return words.every((word) => haystack.includes(word))
}

export { buildGallery, firstGalleryIndex, galleryIndexFor } from '@/lib/variants'
export type { GalleryItem } from '@/lib/variants'

/** % de descuento. Solo aplica al precio general: una opción con precio
 * propio no se muestra tachada contra el precio anterior del producto. */
export function discountPercent(product: Product, option?: string) {
  if (option && hasOwnPrice(product, option)) return 0
  return product.originalPrice > product.price ? Math.round((1 - product.price / product.originalPrice) * 100) : 0
}

export const CATEGORY_ICONS: Record<string, ComponentType<{ size?: number }>> = {
  'Teléfonos': Smartphone,
  'Laptops': Laptop,
  'Accesorios': Package,
  'Cargadores y Cables': BatteryCharging,
  'Covers y Protectores': ShieldCheck,
  'Audífonos y Bocinas': Headphones,
  'Relojes Inteligentes': Watch,
  'Gaming': Gamepad2,
}
export function categoryIcon(name: string) {
  return CATEGORY_ICONS[name] || LayoutGrid
}

/** Enlace de Instagram a partir de lo que se escribió en el panel: un enlace
 * completo se usa tal cual; con un usuario (@jb_tech.store) se arma la URL; si
 * tiene espacios se abre la búsqueda. El de Facebook está en lib/textosTienda. */
export function instagramUrl(raw: string) {
  const value = (raw || '').trim()
  if (/^https?:\/\//i.test(value)) return value
  const handle = value.replace(/^@/, '')
  if (!handle) return 'https://instagram.com'
  if (/\s/.test(handle)) return `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(handle)}`
  return `https://instagram.com/${encodeURIComponent(handle)}`
}

export function buildWhatsAppText(orderNumber: string, items: CartLine[], total: number) {
  const lines = items.map((item) => `• ${item.quantity}x ${item.name} — ${money(item.price * item.quantity)}`).join('\n')
  return `Hola JB Tech Store! Acabo de hacer el pedido ${orderNumber}:\n\n${lines}\n\nTotal: ${money(total)}`
}

/** Carga html2canvas desde CDN la primera vez que hace falta (al
 * compartir un pedido), en vez de instalarlo como dependencia local —
 * así se evita el problema ya conocido de `pnpm add` con workerd en
 * Termux. Si ya está cargado (segunda vez que se comparte), no vuelve
 * a pedirlo. */
let html2canvasPromise: Promise<any> | null = null
export function loadHtml2Canvas(): Promise<any> {
  const existing = (window as any).html2canvas
  if (existing) return Promise.resolve(existing)
  if (!html2canvasPromise) {
    html2canvasPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'
      // Huella del archivo oficial: si alguien lo cambiara en esa web, el navegador no lo ejecuta. Al cambiar de versión, cambia la huella.
      script.integrity = 'sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H'
      script.crossOrigin = 'anonymous'
      script.onload = () => resolve((window as any).html2canvas)
      script.onerror = () => reject(new Error('No se pudo cargar el generador de imagen.'))
      document.head.appendChild(script)
    })
  }
  return html2canvasPromise
}
