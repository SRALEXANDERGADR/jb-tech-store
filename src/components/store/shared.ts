// Tipos y funciones que comparten las piezas de la tienda. La lógica viene
// tal cual de la versión anterior de Storefront.tsx: aquí solo se ordenó.
import { useEffect } from 'react'
import type { ComponentType } from 'react'
import { BatteryCharging, Gamepad2, Headphones, Laptop, LayoutGrid, Package, ShieldCheck, Smartphone, Watch } from 'lucide-react'
import { getMyOrders, type CartLine } from '@/lib/store'
import { hasOwnPrice, optionStock, parseOptions as parseOptionList, priceRange, tracksOptionStock, variantFor } from '@/lib/variants'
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

export type GalleryItem = { image: string; option: string | null }

/** Fotos que se pueden deslizar (como en Temu): primero la foto general
 * del producto y después la foto propia de cada opción, en el mismo orden
 * de las opciones y sin repetir la misma foto dos veces. */
export function buildGallery(product: Product, options: string[]): GalleryItem[] {
  const items: GalleryItem[] = []
  const seen = new Set<string>()
  if (product.image) { items.push({ image: product.image, option: null }); seen.add(product.image) }
  for (const option of options) {
    const image = variantFor(product, option)?.image
    if (image && !seen.has(image)) { items.push({ image, option }); seen.add(image) }
  }
  if (!items.length) items.push({ image: product.image, option: null })
  return items
}

export function galleryIndexFor(gallery: GalleryItem[], option: string) {
  return gallery.findIndex((item) => item.option === option)
}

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

/** Arma el enlace de una red social a partir de lo que se escribió en el
 * panel: si ya es un enlace completo se usa tal cual; si es un usuario
 * (@jb_tech.store) se arma la URL; si tiene espacios (ej. "JB TECH STORE",
 * que no es un usuario válido) se abre la búsqueda para no dar un enlace roto. */
export function socialUrl(network: 'instagram' | 'facebook', raw: string) {
  const value = (raw || '').trim()
  if (/^https?:\/\//i.test(value)) return value
  const handle = value.replace(/^@/, '')
  if (!handle) return network === 'instagram' ? 'https://instagram.com' : 'https://facebook.com'
  if (/\s/.test(handle)) return network === 'instagram' ? `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(handle)}` : `https://www.facebook.com/search/top?q=${encodeURIComponent(handle)}`
  return network === 'instagram' ? `https://instagram.com/${encodeURIComponent(handle)}` : `https://facebook.com/${encodeURIComponent(handle)}`
}

/** El saludo de bienvenida (voz o audio) se reproduce solo una vez al día
 * por visitante, no en cada visita: a un cliente que entra varias veces a
 * ver productos le molestaría escucharlo siempre. */
export const WELCOME_KEY = 'jb-welcome-played'
export function welcomeAlreadyPlayedToday() {
  try { return localStorage.getItem(WELCOME_KEY) === new Date().toDateString() } catch { return false }
}
export function markWelcomePlayed() {
  try { localStorage.setItem(WELCOME_KEY, new Date().toDateString()) } catch { /* sin almacenamiento: no pasa nada */ }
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
      script.onload = () => resolve((window as any).html2canvas)
      script.onerror = () => reject(new Error('No se pudo cargar el generador de imagen.'))
      document.head.appendChild(script)
    })
  }
  return html2canvasPromise
}

export type VoiceSegment = { text: string; pauseAfter: number }

/** Divide el texto en fragmentos que se leen uno tras otro con pequeñas
 * pausas entre sí. Usa "..." en el texto para marcar dónde quieres una
 * pausa (el primer "..." deja una pausa un poco más larga, tipo respiro
 * inicial; los siguientes son más cortos). Los puntos y comas normales
 * también generan una pausa breve de forma natural. */
export function splitIntoVoiceSegments(text: string): VoiceSegment[] {
  const parts = text.split(/(\.\.\.|[.!?]+|,)/).filter((part) => part.trim() !== '')
  const segments: VoiceSegment[] = []
  let buffer = ''
  let ellipsisCount = 0
  for (const part of parts) {
    if (part === '...') {
      ellipsisCount++
      if (buffer.trim()) segments.push({ text: buffer.trim(), pauseAfter: ellipsisCount === 1 ? 520 : 320 })
      buffer = ''
    } else if (/^[.!?]+$/.test(part)) {
      buffer += part
      segments.push({ text: buffer.trim(), pauseAfter: 400 })
      buffer = ''
    } else if (part === ',') {
      buffer += part
      segments.push({ text: buffer.trim(), pauseAfter: 220 })
      buffer = ''
    } else {
      buffer += part
    }
  }
  if (buffer.trim()) segments.push({ text: buffer.trim(), pauseAfter: 0 })
  return segments
}

export const MALE_VOICE_HINTS = ['male', 'hombre', 'jorge', 'diego', 'carlos', 'pablo', 'miguel', 'enrique', 'juan', 'fernando', 'andrés', 'andres', 'raúl', 'raul', 'alonso', 'antonio']
export const FEMALE_VOICE_HINTS = ['female', 'mujer', 'mónica', 'monica', 'paulina', 'lucía', 'lucia', 'esperanza', 'sabina', 'elvira', 'conchita', 'lupe', 'maría', 'maria', 'isabela', 'camila', 'valentina']

/** Dice en voz alta un mensaje de bienvenida apenas se carga la tienda,
 * usando la voz nativa del navegador del visitante (no requiere subir
 * ningún archivo de audio). Busca una voz de hombre o de mujer según
 * `gender`, habla más despacio, y respeta las pausas marcadas con "..."
 * en el texto para sonar más natural. Los navegadores bloquean a veces
 * el audio automático sin interacción previa del usuario: si eso pasa,
 * se reintenta con cada toque/clic/tecla siguiente hasta que uno
 * funcione (no se queda pegado tras el primer intento fallido). */
export function useWelcomeVoice(text: string, gender: 'hombre' | 'mujer') {
  useEffect(() => {
    if (!text.trim()) return
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    if (welcomeAlreadyPlayedToday()) return

    let unlocked = false
    let cancelled = false

    const pickSpanishVoice = () => {
      const voices = window.speechSynthesis.getVoices()
      const spanish = voices.filter((voice) => voice.lang.toLowerCase().startsWith('es'))
      const hints = gender === 'mujer' ? FEMALE_VOICE_HINTS : MALE_VOICE_HINTS
      const match = spanish.find((voice) => hints.some((hint) => voice.name.toLowerCase().includes(hint)))
      return match || spanish[0] || voices[0]
    }

    const speakSegments = (segments: VoiceSegment[]) => {
      const voice = pickSpanishVoice()
      let i = 0
      const speakNext = () => {
        if (cancelled || i >= segments.length) return
        const segment = segments[i]
        const utterance = new SpeechSynthesisUtterance(segment.text)
        utterance.lang = 'es-DO'
        if (voice) utterance.voice = voice
        utterance.rate = 0.85 // un poco más lento, ritmo más natural
        utterance.pitch = gender === 'mujer' ? 1.05 : 0.85 // un poco más agudo o más grave según la voz
        utterance.onend = () => {
          i++
          if (segment.pauseAfter > 0) setTimeout(speakNext, segment.pauseAfter)
          else speakNext()
        }
        window.speechSynthesis.speak(utterance)
      }
      speakNext()
    }

    const start = () => {
      if (unlocked) return
      unlocked = true
      markWelcomePlayed()
      window.speechSynthesis.cancel()
      speakSegments(splitIntoVoiceSegments(text))
    }

    const tryAutoStart = () => {
      if (window.speechSynthesis.getVoices().length > 0) start()
      else window.speechSynthesis.addEventListener('voiceschanged', start, { once: true })
    }
    tryAutoStart()

    const cleanup = () => {
      window.removeEventListener('pointerdown', start)
      window.removeEventListener('keydown', start)
      window.removeEventListener('touchend', start)
    }

    window.addEventListener('pointerdown', start)
    window.addEventListener('keydown', start)
    window.addEventListener('touchend', start)

    return () => {
      cancelled = true
      window.speechSynthesis.removeEventListener('voiceschanged', start)
      cleanup()
    }
  }, [text, gender])
}

/** Reproduce un archivo de audio de bienvenida real apenas se carga la
 * tienda (alternativa a la voz sintetizada de arriba — solo una de las
 * dos está activa a la vez, según lo que se elija en el panel admin).
 * Si el navegador bloquea el autoplay por no haber interacción previa,
 * el audio se dispara con el primer toque/clic/tecla en la página. */
export function useWelcomeAudio(url: string) {
  useEffect(() => {
    if (!url) return
    if (typeof window === 'undefined') return
    if (welcomeAlreadyPlayedToday()) return

    const audio = new Audio(url)
    audio.preload = 'auto'
    let unlocked = false

    const cleanup = () => {
      window.removeEventListener('pointerdown', tryPlay)
      window.removeEventListener('keydown', tryPlay)
      window.removeEventListener('touchend', tryPlay)
    }

    // Reintenta en CADA interacción (no solo la primera) hasta que el
    // navegador realmente deje reproducir el audio. Antes, el listener se
    // quitaba tras el primer toque aunque play() fallara, así que un
    // segundo o tercer toque ya no volvía a intentarlo.
    const tryPlay = () => {
      if (unlocked) return
      audio.play().then(() => {
        unlocked = true
        markWelcomePlayed()
        cleanup()
      }).catch(() => {
        // el navegador lo bloqueó; se reintenta con la próxima interacción
      })
    }
    tryPlay()

    window.addEventListener('pointerdown', tryPlay)
    window.addEventListener('keydown', tryPlay)
    window.addEventListener('touchend', tryPlay)

    return () => {
      cleanup()
      audio.pause()
    }
  }, [url])
}
