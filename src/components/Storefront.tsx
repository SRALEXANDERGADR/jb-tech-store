import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import {
  ChevronRight, ClipboardList, Clock, Facebook, Home, Instagram, LayoutGrid, MapPin, Menu, MessageCircle,
  Search, Share2, ShieldCheck, ShoppingCart, SlidersHorizontal, Store, Truck, Wallet, X,
} from 'lucide-react'
import { cancelMyOrder, createOrder, getMyOrders, type CartLine } from '@/lib/store'
import { errorText } from '@/lib/errores'
import { optionPrice, optionStock, priceRange, resolveOption, tracksOptionStock, variantFor, lineName } from '@/lib/variants'
import { IconoInstalar, useInstalarTienda } from './instalar'
import { ShareButton } from './ShareButton'
import { ConfirmProvider, Layer, LayerHead, ToastProvider, WhatsAppIcon, money, useConfirm, useToast } from './ui'
import { CartPanel, CheckoutForm, OrderConfirmation, OrderReceipt, lineKey } from './store/Checkout'
import { useAparecer } from './store/aparecer'
import { Foto } from './store/Foto'
import { MyOrders } from './store/MyOrders'
import { ProductCard } from './store/ProductCard'
import { ProductSheet } from './store/ProductSheet'
import { Rail } from './store/Rail'
import { SearchPanel } from './store/Search'
import {
  CUSTOMER_KEY, buildWhatsAppText, categoryIcon, defaultOption, discountPercent, loadHtml2Canvas, matchesQuery, newOrderToken, normalizeText, parseOptions, readCustomer, readMyOrders,
  rememberOrder, shareProduct, instagramUrl, useWelcomeAudio, useWelcomeVoice,
} from './store/shared'
import type { MyOrder, Product, SavedCustomer, StoreData } from './store/shared'
import { PAGE_SIZE, useVista } from './store/vista'
import type { SortMode } from './store/vista'
import { BotonTema, SelectorTema } from './tema'
import { GARANTIA_VARIA, enlaceFacebook, textosAlDia } from '@/lib/textosTienda'

type Props = { data: StoreData; initialProductId?: number }
type OffersTab = 'deals' | 'featured' | 'new' | 'bestSeller'

const SORT_LABELS: Record<SortMode, string> = { recommended: 'Recomendados', 'price-asc': 'Precio: de menor a mayor', 'price-desc': 'Precio: de mayor a menor', new: 'Lo más nuevo' }

/** Devuelve siempre la misma función, que por dentro usa la versión más nueva.
 * Así abrir el menú o el carrito no vuelve a dibujar todas las tarjetas. */
function useEstable<Args extends unknown[], Result>(fn: (...args: Args) => Result) {
  const ref = useRef(fn)
  ref.current = fn
  return useCallback((...args: Args) => ref.current(...args), [])
}

function BrandMark({ name }: { name: string }) {
  return (
    <span className="jb-brand">
      <img src="/logo-96.webp" srcSet="/logo-96.webp 96w, /logo-192.webp 192w" sizes="56px" alt="" width={56} height={56} decoding="async" />
      <span className="jb-brand-word">{name}</span>
    </span>
  )
}

export function Storefront(props: Props) {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <StorefrontView {...props} />
      </ConfirmProvider>
    </ToastProvider>
  )
}

function StorefrontView({ data, initialProductId }: Props) {
  const { products } = data
  const copy = useMemo(() => textosAlDia(data.content), [data.content])
  const whatsappDigits = copy.whatsapp.replace(/\D/g, '')
  const whatsappUrl = `https://wa.me/${whatsappDigits}`
  const { notify, dismiss: dismissToast } = useToast()
  const confirm = useConfirm()
  useAparecer()

  const welcomeMode = copy.welcomeVoiceMode || 'desactivado'
  const welcomeAudioUrl = copy.welcomeVoiceGender === 'hombre' ? (copy.welcomeAudioUrlHombre || '') : (copy.welcomeAudioUrl || '')
  // Métodos de pago: se editan en el panel (Textos → Contacto y redes).
  const paymentMethods = [...new Set(String(copy.paymentMethods ?? 'Efectivo, Transferencia, Tarjeta').split(/[,\n]+/).map((item) => item.trim()).filter(Boolean))].slice(0, 12)
  const welcomeVoiceGenderTexto = copy.welcomeVoiceGenderTexto === 'mujer' ? 'mujer' : 'hombre'
  useWelcomeVoice(welcomeMode === 'texto' ? (copy.welcomeVoiceText || '') : '', welcomeVoiceGenderTexto)
  useWelcomeAudio(welcomeMode === 'audio' ? welcomeAudioUrl : '')

  const hasDeals = useMemo(() => products.some((product) => product.originalPrice > product.price), [products])
  const [menuOpen, setMenuOpen] = useState(false)
  const { instalada, instalar, hoja: hojaInstalar } = useInstalarTienda(() => notify({ title: 'Enlace de la tienda copiado', tone: 'success' }))
  const [cartOpen, setCartOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [cart, setCart] = useState<CartLine[]>([])
  const realCategories = useMemo(() => Array.from(new Set(products.map((product) => product.category))), [products])
  const { vista, cambiar, limpiar: clearFilters } = useVista(realCategories)
  const { query, category, maxPrice, onlyAvailable, onlyDeals, sort, limit } = vista
  // Mientras se escribe en el buscador, el catálogo de atrás se actualiza sin frenar el teclado.
  const catalogQuery = useDeferredValue(query)
  const [offersTab, setOffersTab] = useState<OffersTab>('deals')
  const [confirmation, setConfirmation] = useState<{ orderNumber: string; total: number; items: CartLine[] } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sharingImage, setSharingImage] = useState(false)
  const [error, setError] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [quickView, setQuickView] = useState<{ product: Product; option: string; index: number } | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const router = useRouter()
  const [ordersOpen, setOrdersOpen] = useState(false)
  const [myOrders, setMyOrders] = useState<MyOrder[]>([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [ordersError, setOrdersError] = useState('')
  const [ordersBusy, setOrdersBusy] = useState('')
  const [hasOrders, setHasOrders] = useState(false)
  const [savedCustomer, setSavedCustomer] = useState<SavedCustomer | null>(null)
  useEffect(() => { setHasOrders(readMyOrders().length > 0); setSavedCustomer(readCustomer()) }, [])

  const openProduct = useEstable((product: Product, option: string, index: number) => { setQuickView({ product, option, index }); setSheetOpen(true) })
  // Enlace de un artículo (/p/<id>): la ficha de ese artículo se abre sola.
  useEffect(() => {
    const product = initialProductId ? products.find((item) => item.id === initialProductId) : undefined
    if (product) openProduct(product, defaultOption(product), 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialProductId])

  const showToast = (next: { title: string; name: string; image: string; tone?: 'neutral' | 'success' | 'danger' }) =>
    notify({ title: next.title, text: next.name, image: next.image || undefined, tone: next.tone, actionLabel: 'Ver carrito', onAction: () => setCartOpen(true) })
  const onShareProduct = useEstable((product: Product) => void shareProduct(product, () => notify({ title: 'Enlace copiado', text: product.name, image: product.image || undefined })))

  async function loadMyOrders() {
    const keys = readMyOrders()
    setHasOrders(keys.length > 0)
    if (!keys.length) { setMyOrders([]); return }
    setOrdersLoading(true)
    setOrdersError('')
    try { setMyOrders(await getMyOrders({ data: { orders: keys } })) } catch { setOrdersError('No pudimos cargar tus pedidos. Revisa tu conexión e intenta de nuevo.') } finally { setOrdersLoading(false) }
  }
  function openMyOrders() { setMenuOpen(false); setOrdersOpen(true); void loadMyOrders() }

  /** Cancela el pedido (si sigue pendiente). Con `refill`, sus productos
   * vuelven al carrito para cambiar lo que haga falta y enviarlo otra vez. */
  async function cancelOrder(order: MyOrder, refill: boolean) {
    const ok = await confirm(refill
      ? { title: `Corregir el pedido ${order.orderNumber}`, message: 'Para corregirlo, el pedido se cancela y sus productos vuelven a tu carrito. Ahí cambias lo que necesites y lo envías otra vez.', confirmLabel: 'Corregir pedido', cancelLabel: 'Dejarlo como está' }
      : { title: `¿Cancelar el pedido ${order.orderNumber}?`, message: 'Esto no se puede deshacer. Si después lo quieres, tendrás que hacer un pedido nuevo.', confirmLabel: 'Cancelar pedido', cancelLabel: 'No cancelar', danger: true })
    if (!ok) return
    const key = readMyOrders().find((item) => item.orderNumber === order.orderNumber)
    if (!key) return
    setOrdersBusy(order.orderNumber + (refill ? ':fix' : ':cancel'))
    setOrdersError('')
    try {
      const result = await cancelMyOrder({ data: key })
      if (refill) {
        // Las unidades del pedido acaban de volver al inventario: se cuentan
        // como disponibles aunque la página todavía muestre el stock de antes.
        setCart((current) => {
          const next = [...current]
          for (const item of result.items) {
            const product = products.find((entry) => entry.id === item.productId)
            if (!product) continue
            const option = resolveOption(product, item.option, item.name)
            if (parseOptions(product).length > 0 && !option) continue
            const name = lineName(product.name, option)
            const inCart = next.filter((line) => sameBucket(line, product.id, option)).reduce((sum, line) => sum + line.quantity, 0)
            const room = optionStock(product, option) + item.quantity - inCart
            const quantity = Math.min(item.quantity, room)
            if (quantity <= 0) continue
            const at = next.findIndex((line) => line.productId === product.id && line.name === name)
            if (at >= 0) next[at] = { ...next[at], quantity: next[at].quantity + quantity }
            else next.push({ productId: product.id, name, price: optionPrice(product, option), quantity, image: variantFor(product, option)?.image || product.image, option })
          }
          return next
        })
        setOrdersOpen(false)
        setCartOpen(true)
        notify({ title: 'Tu pedido volvió al carrito', text: 'Cambia lo que necesites y envíalo otra vez', image: result.items.length ? (products.find((entry) => entry.id === result.items[0].productId)?.image || undefined) : undefined })
      } else {
        notify({ title: `Pedido ${order.orderNumber} cancelado`, tone: 'success' })
      }
      void router.invalidate() // el inventario de la tienda se pone al día
      await loadMyOrders()
    } catch (caught) {
      setOrdersError(errorText(caught, 'No pudimos cancelar el pedido.'))
    } finally {
      setOrdersBusy('')
    }
  }

  const categories = useMemo(() => ['Todos', ...realCategories], [realCategories])
  const maxPossiblePrice = useMemo(() => products.reduce((max, product) => Math.max(max, priceRange(product).max), 0) || 1000000, [products])
  const activeFilterCount = (maxPrice !== null ? 1 : 0) + (onlyAvailable ? 1 : 0) + (onlyDeals ? 1 : 0)
  const hasAnyFilter = category !== 'Todos' || activeFilterCount > 0 || query.trim() !== ''

  const visibleProducts = useMemo(() => {
    const list = products.filter((product) =>
      (category === 'Todos' || product.category === category) &&
      (maxPrice === null || priceRange(product).min <= maxPrice) &&
      (!onlyAvailable || product.stock > 0) &&
      (!onlyDeals || product.originalPrice > product.price) &&
      matchesQuery(product, catalogQuery),
    )
    // El orden «Recomendados» es el de la tienda, con los agotados al final.
    // Si hay una búsqueda, van primero los que llevan la palabra en el nombre.
    const words = normalizeText(catalogQuery).split(' ').filter(Boolean)
    const offName = (product: Product) => { if (!words.length) return 0; const name = normalizeText(product.name); return words.every((word) => name.includes(word)) ? 0 : 1 }
    if (sort === 'price-asc') list.sort((a, b) => priceRange(a).min - priceRange(b).min)
    else if (sort === 'price-desc') list.sort((a, b) => priceRange(b).min - priceRange(a).min)
    else if (sort === 'new') list.sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.id - a.id)
    else list.sort((a, b) => offName(a) - offName(b) || Number(a.stock <= 0) - Number(b.stock <= 0))
    return list
  }, [products, category, catalogQuery, maxPrice, onlyAvailable, onlyDeals, sort])
  const shownProducts = visibleProducts.slice(0, limit)

  // Pestañas de «Ofertas»: solo salen las que tienen productos marcados así en
  // el panel. Los disponibles van primero.
  const offerGroups = useMemo(() => {
    const group = (id: OffersTab, label: string, test: (product: Product) => boolean) => {
      const items = products.filter(test)
      return { id, label, total: items.length, items: [...items.filter((product) => product.stock > 0), ...items.filter((product) => product.stock <= 0)].slice(0, 8) }
    }
    return [
      group('deals', 'En oferta', (product) => product.originalPrice > product.price),
      group('featured', 'Destacados', (product) => product.featured),
      group('new', 'Nuevos', (product) => product.isNew),
      group('bestSeller', 'Más vendidos', (product) => product.bestSeller),
    ].filter((item) => item.total > 0)
  }, [products])
  const offers = offerGroups.find((item) => item.id === offersTab) ?? offerGroups[0]

  // Vitrina de la portada: hasta tres productos destacados con unidades y foto.
  const showcase = useMemo(() => {
    const ready = products.filter((product) => product.stock > 0 && product.image)
    const picked = [...ready.filter((product) => product.featured), ...ready.filter((product) => !product.featured && product.bestSeller), ...ready.filter((product) => !product.featured && !product.bestSeller)]
    return picked.slice(0, 3)
  }, [products])
  const categoryCards = useMemo(() => realCategories.map((name) => {
    const items = products.filter((product) => product.category === name)
    return { name, count: items.length, image: (items.find((product) => product.stock > 0 && product.image) ?? items.find((product) => product.image))?.image ?? '' }
  }), [products, realCategories])
  const categoryOf = (productId: number) => products.find((product) => product.id === productId)?.category ?? ''

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const subtotal = cart.reduce((sum, line) => sum + line.price * line.quantity, 0)

  /** Agrega sin abrir el carrito: solo sube el contador y muestra un
   * aviso con la foto y un botón "Ver carrito". Cada opción (color,
   * modelo…) es su propia línea en el carrito, y el total de unidades de
   * un mismo producto nunca pasa del stock disponible. Devuelve false si
   * no se pudo agregar nada (ya estaba al máximo). */
  const addToCart = useEstable((product: Product, option: string | undefined, quantity: number): boolean => {
    const chosen = resolveOption(product, option)
    const variant = variantFor(product, chosen)
    const name = lineName(product.name, chosen)
    const image = variant?.image || product.image
    const stockLimit = optionStock(product, chosen)
    const inCart = cart.filter((line) => sameBucket(line, product.id, chosen)).reduce((sum, line) => sum + line.quantity, 0)
    const addable = Math.min(quantity, Math.max(0, stockLimit - inCart))
    if (addable <= 0) {
      showToast({ title: stockLimit <= 0 ? 'Esa opción está agotada' : `Ya tienes todas las unidades disponibles (${stockLimit})`, name, image, tone: 'danger' })
      return false
    }
    setCart((current) => {
      const existing = current.find((line) => line.productId === product.id && line.name === name)
      if (existing) return current.map((line) => line === existing ? { ...line, quantity: line.quantity + addable } : line)
      return [...current, { productId: product.id, name, price: optionPrice(product, chosen), quantity: addable, image, option: chosen }]
    })
    showToast({ title: addable < quantity ? `Solo se agregaron ${addable}: es lo que queda` : addable > 1 ? `${addable} unidades en el carrito` : 'Agregado al carrito', name, image })
    return true
  })

  /** ¿Esta línea del carrito comparte las mismas unidades que esa opción?
   * Si el producto lleva cantidad por opción, solo la misma opción; si no,
   * todas las líneas del producto comparten la misma existencia. */
  function sameBucket(line: CartLine, productId: number, option: string) {
    if (line.productId !== productId) return false
    const product = products.find((item) => item.id === productId)
    if (!product || !tracksOptionStock(product)) return true
    return resolveOption(product, line.option, line.name) === option
  }

  /** Máximo de unidades que puede tener esa línea sin pasarse de lo que hay. */
  function maxForLine(line: CartLine, lines: CartLine[]) {
    const product = products.find((item) => item.id === line.productId)
    if (!product) return line.quantity
    const option = resolveOption(product, line.option, line.name)
    const others = lines.filter((other) => other !== line && sameBucket(other, product.id, option)).reduce((sum, other) => sum + other.quantity, 0)
    return Math.max(0, optionStock(product, option) - others)
  }

  // El carrito se guarda en el teléfono del cliente: si recarga la página
  // o vuelve más tarde, sus productos siguen ahí. Al cargarlo se corrige
  // contra el catálogo actual (precio al día, productos que ya no existen
  // se quitan, cantidades que pasan el stock se ajustan).
  const cartLoaded = useRef(false)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('jb-cart') || '[]') as CartLine[]
      if (Array.isArray(saved) && saved.length) {
        const used = new Map<string, number>()
        const fixed: CartLine[] = []
        for (const line of saved) {
          const product = products.find((item) => item.id === line.productId)
          if (!product || product.stock <= 0 || typeof line.name !== 'string') continue
          const option = resolveOption(product, line.option, line.name)
          if (parseOptions(product).length > 0 && !option) continue // esa opción ya no existe
          const bucket = tracksOptionStock(product) ? `${product.id}::${option}` : String(product.id)
          const room = optionStock(product, option) - (used.get(bucket) ?? 0)
          const quantity = Math.min(Math.max(1, Math.round(Number(line.quantity) || 1)), room)
          if (quantity <= 0) continue
          used.set(bucket, (used.get(bucket) ?? 0) + quantity)
          fixed.push({ productId: product.id, name: lineName(product.name, option), price: optionPrice(product, option), quantity, image: line.image || product.image, option })
        }
        setCart(fixed)
      }
    } catch { /* carrito guardado dañado o sin almacenamiento: se empieza vacío */ }
    cartLoaded.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!cartLoaded.current) return
    try { localStorage.setItem('jb-cart', JSON.stringify(cart)) } catch { /* sin almacenamiento */ }
  }, [cart])

  const changeQuantity = (key: string, delta: number) => setCart((current) => {
    const target = current.find((line) => lineKey(line) === key)
    if (!target) return current
    const max = maxForLine(target, current)
    const quantity = Math.min(target.quantity + delta, max)
    return quantity > 0 ? current.map((line) => (line === target ? { ...line, quantity } : line)) : current.filter((line) => line !== target)
  })

  /** Quita una línea y deja unos segundos para arrepentirse. */
  const removeLine = (key: string) => {
    const at = cart.findIndex((line) => lineKey(line) === key)
    if (at < 0) return
    const line = cart[at]
    setCart((current) => current.filter((item) => lineKey(item) !== key))
    notify({
      title: 'Quitado del carrito', text: line.name, image: line.image || undefined, actionLabel: 'Deshacer', duration: 5000,
      onAction: () => setCart((current) => (current.some((item) => lineKey(item) === key) ? current : [...current.slice(0, at), line, ...current.slice(at)])),
    })
  }

  const openCart = () => { dismissToast(); setCartOpen(true) }
  const openCheckout = () => {
    setConfirmation(null)
    setError('')
    setPhoneError('')
    setCartOpen(false)
    setSheetOpen(false)
    setCheckoutOpen(true)
  }

  // Clave del envío. Si se va la señal y el cliente toca «Enviar» otra vez con
  // lo mismo, va con la misma clave: el servidor sabe que es el mismo pedido y
  // no hace dos. Si cambió algo, es un pedido distinto y lleva otra.
  const sending = useRef({ content: '', token: '' })

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setError('')
    setPhoneError('')
    const phoneDigits = String(form.get('phone') || '').replace(/\D/g, '')
    if (phoneDigits.length < 10) {
      // El error va junto al campo y el cursor vuelve a él.
      setPhoneError('Escribe un teléfono válido de 10 dígitos (por ejemplo, 809 555 1234).')
      formElement.querySelector<HTMLInputElement>('input[name="phone"]')?.focus()
      return
    }
    setSubmitting(true)
    try {
      const customer = { name: String(form.get('name') || ''), phone: String(form.get('phone') || ''), email: String(form.get('email') || ''), address: String(form.get('address') || '') }
      const content = JSON.stringify([customer, cart])
      if (sending.current.content !== content) sending.current = { content, token: newOrderToken() }
      const result = await createOrder({ data: { ...customer, website: String(form.get('website') || ''), token: sending.current.token, items: cart } })
      sending.current = { content: '', token: '' }
      if (result.token) {
        rememberOrder({ orderNumber: result.orderNumber, token: result.token })
        setHasOrders(true)
        try { localStorage.setItem(CUSTOMER_KEY, JSON.stringify(customer)) } catch { /* sin almacenamiento */ }
        setSavedCustomer(customer)
      }
      setConfirmation({ orderNumber: result.orderNumber, total: result.total, items: [...cart] })
      setCart([])
    } catch (caught) {
      setError(errorText(caught, 'No pudimos enviar el pedido.'))
    } finally {
      setSubmitting(false)
    }
  }

  const receiptRef = useRef<HTMLDivElement>(null)

  // Esta es la acción principal: abre WhatsApp directo en el chat de la
  // tienda (tu número), con el pedido ya escrito. No depende de que el
  // cliente tenga tu número guardado ni de que sepa a quién compartirle
  // algo — el link wa.me ya lleva el número adentro.
  function sendOrderText() {
    if (!confirmation) return
    window.open(`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(buildWhatsAppText(confirmation.orderNumber, confirmation.items, confirmation.total))}`, '_blank', 'noreferrer')
  }

  // Esta es la opción secundaria (opcional): comparte la imagen bonita
  // del recibo por el selector nativo del teléfono. A diferencia del
  // botón principal, aquí SÍ depende de que la persona escoja a quién
  // mandársela — por eso ya no es la acción por defecto.
  async function shareOrderImage() {
    if (!confirmation || sharingImage) return
    setSharingImage(true)
    try {
      const html2canvas = await loadHtml2Canvas()
      const node = receiptRef.current
      if (!node) throw new Error('no-node')
      const canvas = await html2canvas(node, { backgroundColor: '#0a1020', scale: 2, useCORS: true })
      const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('no-blob')
      const file = new File([blob], `pedido-${confirmation.orderNumber}.png`, { type: 'image/png' })
      const caption = `Pedido ${confirmation.orderNumber} — JB Tech Store`

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: caption })
        return
      }
      // Respaldo (navegador de escritorio u otro sin share de archivos):
      // simplemente descarga la imagen para que la persona la adjunte a mano.
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `pedido-${confirmation.orderNumber}.png`
      link.click()
      URL.revokeObjectURL(url)
    } catch (caught) {
      if (caught instanceof Error && caught.name === 'AbortError') return // el usuario cerró el menú de compartir
      notify({ title: 'No pudimos preparar la imagen', text: 'Envía el pedido por WhatsApp con el botón verde', tone: 'danger' })
    } finally {
      setSharingImage(false)
    }
  }

  const goToCatalog = () => requestAnimationFrame(() => document.getElementById('tienda')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  const pickCategory = (name: string) => { cambiar({ category: name }); setMenuOpen(false); setSearchOpen(false); goToCatalog() }
  const seeAllDeals = () => { cambiar({ query: '', category: 'Todos', maxPrice: null, onlyAvailable: false, onlyDeals: true }); goToCatalog() }
  const shareStore = async () => {
    const url = window.location.origin
    if (navigator.share) { try { await navigator.share({ title: copy.brandName, text: copy.brandTagline || copy.brandName, url }) } catch { /* cerró el menú */ } return }
    try { await navigator.clipboard.writeText(url); notify({ title: 'Enlace de la tienda copiado', tone: 'success' }) } catch { /* sin portapapeles */ }
  }

  const related = useMemo(() => {
    const current = quickView?.product
    if (!current) return []
    const same = products.filter((product) => product.id !== current.id && product.category === current.category)
    return [...same.filter((product) => product.stock > 0), ...same.filter((product) => product.stock <= 0)].slice(0, 8)
  }, [products, quickView])

  const facebook = enlaceFacebook(copy.facebook)
  const benefitIcons = [ShieldCheck, MessageCircle, Truck]
  const faqs = [
    { q: '¿Cómo hago un pedido?', a: 'Agrega los productos al carrito, toca «Hacer el pedido» y escribe tu nombre, tu teléfono y la dirección de entrega. Después te contactamos por WhatsApp o por teléfono para confirmarlo.' },
    { q: '¿Tengo que pagar en la página?', a: `No. En la página solo se hace el pedido. El pago se coordina contigo después de confirmarlo${paymentMethods.length ? `. Métodos de pago: ${paymentMethods.join(', ')}` : ''}.` },
    { q: '¿Cómo es la entrega?', a: 'La entrega se coordina contigo al confirmar el pedido, según tu zona. Los detalles están en las políticas de la tienda.' },
    { q: '¿Cómo sé cómo va mi pedido?', a: 'En «Mis pedidos», desde el mismo teléfono con el que pediste, ves cada paso: recibido, confirmado, preparando, en camino y entregado.' },
    { q: '¿Puedo corregir o cancelar un pedido?', a: 'Sí, desde «Mis pedidos», mientras el pedido diga «Recibido» y no esté pagado. Si ya fue confirmado, escríbenos por WhatsApp.' },
    { q: '¿Los productos tienen garantía?', a: `${GARANTIA_VARIA} Si el artículo la tiene registrada, en su ficha ves cuánto dura. Si no aparece, consulta con nosotros las condiciones antes de pedirlo. En todos los casos conservas los derechos que te reconoce la ley dominicana.` },
  ]

  return <div className="store">
    <a className="skip-link" href="#tienda">Ir al catálogo</a>

    <header className="hdr on-ink">
      <div className="hdr-in">
        <button type="button" className="icon-btn hdr-menu" onClick={() => setMenuOpen(true)} aria-label="Abrir el menú"><Menu size={24} aria-hidden="true" /></button>
        <a className="hdr-brand" href="#inicio" aria-label={`${copy.brandName}, ir al inicio`}><BrandMark name={copy.brandName} /></a>
        <nav className="hdr-nav" aria-label="Secciones de la tienda">
          <a href="#tienda">{copy.navShop}</a>
          {offers && <a href="#ofertas">{copy.navOffers}</a>}
          <a href="#como-comprar">Cómo comprar</a>
          <a href="#contacto">{copy.navContact}</a>
        </nav>
        <button type="button" className="hdr-search" onClick={() => setSearchOpen(true)} aria-label={query.trim() ? `Buscar productos. Búsqueda actual: ${query.trim()}` : 'Buscar productos'}><Search size={20} aria-hidden="true" /><span>{query.trim() || '¿Qué estás buscando?'}</span></button>
        <div className="hdr-actions">
          <a className="icon-btn hdr-wa" href={whatsappUrl} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp" title="WhatsApp"><WhatsAppIcon size={21} /></a>
          <BotonTema className="hdr-tema" />
          <ShareButton title={copy.brandName} />
          {hasOrders && <button type="button" className="icon-btn hdr-orders" onClick={openMyOrders} aria-label="Mis pedidos" title="Mis pedidos"><ClipboardList size={22} aria-hidden="true" /></button>}
          <button type="button" className="icon-btn hdr-cart" onClick={openCart} aria-label={cartCount > 0 ? `Ver el carrito, ${cartCount} artículos` : 'Ver el carrito'}>
            <ShoppingCart size={22} aria-hidden="true" />
            {cartCount > 0 && <span className="count-dot" key={cartCount}>{cartCount}</span>}
          </button>
        </div>
      </div>
    </header>

    <main>
      <section className="hero on-ink" id="inicio">
        <div className="hero-in">
          <div className="hero-copy">
            {copy.heroBadge && <p className="hero-badge"><Truck size={15} aria-hidden="true" />{copy.heroBadge}</p>}
            <h1 className="display display-slant"><span className="sr-only">{copy.brandName}: </span>{copy.heroTitle}</h1>
            {copy.heroDescription && <p className="hero-desc">{copy.heroDescription}</p>}
            <button type="button" className="hero-search" onClick={() => setSearchOpen(true)}><Search size={20} aria-hidden="true" /><span>¿Qué estás buscando?</span></button>
            <div className="hero-cta">
              <a className="btn btn-lg btn-primary" href="#tienda">{copy.heroCta || 'Ver catálogo'}</a>
              <a className="btn btn-lg btn-on-ink" href={whatsappUrl} target="_blank" rel="noreferrer"><WhatsAppIcon size={19} />Escríbenos</a>
            </div>
          </div>
          {showcase.length > 0 && (
            <ul className="mos" data-n={showcase.length} aria-label="Productos destacados">
              {showcase.map((product, i) => {
                const range = priceRange(product)
                const percent = range.min === range.max ? discountPercent(product) : 0
                return (
                  <li key={product.id}>
                    <button type="button" className="mos-item" onClick={() => openProduct(product, defaultOption(product), 0)}>
                      <span className="mos-foto"><Foto src={product.image} category={product.category} size={360} eager priority={i === 0} />{percent > 0 && <span className="offer-tag"><span>-{percent}%</span></span>}</span>
                      <span className="mos-info">
                        <span className="mos-name">{product.name}</span>
                        <span className="mos-price num">{range.min !== range.max && <small>Desde</small>}<b>{money(range.min)}</b>{percent > 0 && <s><span className="sr-only">Antes </span>{money(product.originalPrice)}</s>}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>

      {categoryCards.length > 1 && (
        <section className="sec cats" aria-labelledby="cats-title">
          <div className="sec-head"><h2 id="cats-title">Compra por categoría</h2></div>
          <div className="cats-track">
            {categoryCards.map((item) => (
              <button type="button" className="cat" key={item.name} aria-pressed={category === item.name} onClick={() => pickCategory(item.name)}>
                <span className="cat-photo"><Foto src={item.image} category={item.name} size={96} /></span>
                <span className="cat-name">{item.name}<small>{item.count} {item.count === 1 ? 'producto' : 'productos'}</small></span>
              </button>
            ))}
          </div>
        </section>
      )}

      {offers && (
        <section className="sec offers" id="ofertas" aria-labelledby="offers-title">
          <div className="sec-head">
            <div><h2 id="offers-title">{copy.offersTitle}</h2>{copy.offersDescription && <p>{copy.offersDescription}</p>}</div>
            {offerGroups.length > 1 && (
              <div className="tabs" role="group" aria-label="Qué productos mostrar">
                {offerGroups.map((tab) => <button type="button" key={tab.id} className={offers.id === tab.id ? 'active' : ''} aria-pressed={offers.id === tab.id} onClick={() => setOffersTab(tab.id)}>{tab.label}</button>)}
              </div>
            )}
          </div>
          <Rail key={offers.id} label={offers.label}>
            {offers.items.map((product, i) => <ProductCard key={product.id} product={product} compact eager={i < 2} onAdd={addToCart} onOpen={openProduct} onShare={onShareProduct} />)}
          </Rail>
          {offers.id === 'deals' && offers.total > 4 && <button type="button" className="btn btn-ghost offers-all" onClick={seeAllDeals}>Ver las {offers.total} ofertas en el catálogo<ChevronRight size={17} aria-hidden="true" /></button>}
        </section>
      )}

      <section className="sec catalog" id="tienda" aria-labelledby="catalog-title">
        <div className="sec-head">
          <div><h2 id="catalog-title">{copy.catalogTitle}</h2>{copy.catalogDescription && <p>{copy.catalogDescription}</p>}</div>
        </div>
        <div className="cat-chips" role="group" aria-label="Filtrar por categoría">
          {categories.map((item) => {
            const Icon = item === 'Todos' ? LayoutGrid : categoryIcon(item)
            return <button type="button" className="chip" key={item} aria-pressed={category === item} onClick={() => cambiar({ category: item })}><Icon size={16} />{item}<small>{item === 'Todos' ? products.length : products.filter((product) => product.category === item).length}</small></button>
          })}
        </div>
        <div className="toolbar">
          <p className="toolbar-count" aria-live="polite"><strong className="num">{visibleProducts.length}</strong> {visibleProducts.length === 1 ? 'producto' : 'productos'}</p>
          <label className="toolbar-sort">
            <span className="sr-only">Ordenar por</span>
            <select className="select" value={sort} onChange={(event) => cambiar({ sort: event.target.value as SortMode })}>
              {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => <option key={mode} value={mode}>{SORT_LABELS[mode]}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-secondary toolbar-filter" onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={17} aria-hidden="true" />Filtros{activeFilterCount > 0 && <span className="toolbar-n num">{activeFilterCount}</span>}</button>
        </div>
        {hasAnyFilter && (
          <div className="applied" role="group" aria-label="Filtros aplicados">
            {query.trim() !== '' && <button type="button" onClick={() => cambiar({ query: '' })} aria-label={`Quitar la búsqueda ${query}`}>Búsqueda: «{query.trim()}»<X size={14} aria-hidden="true" /></button>}
            {category !== 'Todos' && <button type="button" onClick={() => cambiar({ category: 'Todos' })} aria-label={`Quitar la categoría ${category}`}>{category}<X size={14} aria-hidden="true" /></button>}
            {maxPrice !== null && <button type="button" onClick={() => cambiar({ maxPrice: null })} aria-label="Quitar el precio máximo">Hasta {money(maxPrice)}<X size={14} aria-hidden="true" /></button>}
            {onlyDeals && <button type="button" onClick={() => cambiar({ onlyDeals: false })} aria-label="Quitar el filtro de ofertas">En oferta<X size={14} aria-hidden="true" /></button>}
            {onlyAvailable && <button type="button" onClick={() => cambiar({ onlyAvailable: false })} aria-label="Quitar el filtro de disponibles">Solo disponibles<X size={14} aria-hidden="true" /></button>}
            <button type="button" className="applied-clear" onClick={clearFilters}>Borrar todo</button>
          </div>
        )}
        <div className="grid">
          {shownProducts.map((product) => <ProductCard key={product.id} product={product} onAdd={addToCart} onOpen={openProduct} onShare={onShareProduct} />)}
        </div>
        {visibleProducts.length === 0 && (
          <div className="empty catalog-empty">
            <Search aria-hidden="true" />
            <h3>No hay productos con esos filtros</h3>
            <p>Quita algún filtro o pregúntanos por WhatsApp por lo que buscas.</p>
            <button type="button" className="btn btn-primary" onClick={clearFilters}>Ver todos los productos</button>
            <a className="btn btn-ghost" href={whatsappUrl} target="_blank" rel="noreferrer"><WhatsAppIcon size={18} />Preguntar por WhatsApp</a>
          </div>
        )}
        {visibleProducts.length > 0 && (
          <div className="more">
            <p className="num">Viendo {shownProducts.length} de {visibleProducts.length}</p>
            <div className="more-bar" aria-hidden="true"><i style={{ width: `${Math.round((shownProducts.length / visibleProducts.length) * 100)}%` }} /></div>
            {visibleProducts.length > shownProducts.length && <button type="button" className="btn btn-secondary btn-lg" onClick={() => cambiar({ limit: limit + PAGE_SIZE })}>Ver más productos</button>}
          </div>
        )}
      </section>

      <section className="sec how" id="como-comprar" aria-labelledby="how-title">
        <div className="sec-head"><div><h2 id="how-title">Así se compra aquí</h2><p>Sin tarjetas ni pagos en la página: pides, y coordinamos contigo.</p></div></div>
        <ol className="how-steps">
          <li><span className="how-n num" aria-hidden="true">1</span><h3>Elige tus productos</h3><p>Agrégalos al carrito. Ahí ves el total antes de pedir.</p></li>
          <li><span className="how-n num" aria-hidden="true">2</span><h3>Envía tu pedido</h3><p>Escribe tu nombre, tu teléfono y la dirección de entrega.</p></li>
          <li><span className="how-n num" aria-hidden="true">3</span><h3>Coordinamos contigo</h3><p>Te contactamos por WhatsApp o por teléfono para confirmar el pago y la entrega.</p></li>
        </ol>
      </section>

      <section className="sec benefits" id="beneficios" aria-labelledby="benefits-title">
        <div className="sec-head"><h2 id="benefits-title">{copy.benefitsTitle}</h2></div>
        <ul className="benefits-list">
          {[1, 2, 3].map((number) => {
            const Icon = benefitIcons[number - 1]
            return <li key={number}><span className="benefit-icon" aria-hidden="true"><Icon size={22} /></span><div><h3>{copy[`benefit${number}Title`]}</h3><p>{copy[`benefit${number}Text`]}</p></div></li>
          })}
        </ul>
      </section>

      <section className="sec faq" id="preguntas" aria-labelledby="faq-title">
        <div className="sec-head"><h2 id="faq-title">Preguntas frecuentes</h2></div>
        <div className="faq-list">
          {faqs.map((item) => <details key={item.q}><summary>{item.q}<ChevronRight size={18} aria-hidden="true" /></summary><p>{item.a}</p></details>)}
        </div>
        <p className="faq-more">Las condiciones completas están en las <Link to="/politicas">políticas de la tienda</Link> y en los <Link to="/terminos">términos y condiciones</Link>.</p>
      </section>

      <section className="sec contact" id="contacto" aria-labelledby="contact-title">
        <div className="contact-card">
          <div className="contact-main">
            <h2 id="contact-title">¿Hablamos?</h2>
            <p>Escríbenos por WhatsApp para preguntar por un producto, por tu pedido o por la entrega.</p>
            <a className="btn btn-lg btn-whatsapp" href={whatsappUrl} target="_blank" rel="noreferrer"><WhatsAppIcon size={20} />Escribir por WhatsApp</a>
          </div>
          <dl className="contact-info">
            {copy.location && <div><dt><MapPin size={18} aria-hidden="true" />Ubicación</dt><dd>{copy.location}<a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(copy.location)}`} target="_blank" rel="noreferrer">Ver en el mapa</a></dd></div>}
            {copy.schedule && <div><dt><Clock size={18} aria-hidden="true" />Horario</dt><dd>{copy.schedule}</dd></div>}
            {paymentMethods.length > 0 && <div><dt><Wallet size={18} aria-hidden="true" />Métodos de pago</dt><dd className="contact-tags">{paymentMethods.map((method) => <span className="badge" key={method}>{method}</span>)}</dd></div>}
            <div><dt><Share2 size={18} aria-hidden="true" />Redes</dt><dd className="contact-social">
              <a href={instagramUrl(copy.instagram)} target="_blank" rel="noreferrer"><Instagram size={18} aria-hidden="true" />Instagram</a>
              {facebook.url && <a href={facebook.url} target="_blank" rel="noreferrer"><Facebook size={18} aria-hidden="true" />Facebook</a>}
            </dd></div>
          </dl>
        </div>
      </section>
    </main>

    <footer className="ftr on-ink">
      <div className="ftr-in">
        <div className="ftr-brand">
          <BrandMark name={copy.brandName} />
          <p>{copy.footerText}</p>
          <SelectorTema className="ftr-tema" />
        </div>
        <nav className="ftr-links" aria-label="Enlaces de la tienda">
          <a href="#tienda">Catálogo</a>
          {offers && <a href="#ofertas">{copy.navOffers}</a>}
          <a href="#como-comprar">Cómo comprar</a>
          <a href="#preguntas">Preguntas frecuentes</a>
          <Link to="/politicas">Políticas</Link>
          <Link to="/terminos">Términos y condiciones</Link>
        </nav>
      </div>
      <div className="ftr-bottom">
        {/* Crédito de GADR Net: es la insignia original de la marca. No se rediseña. */}
        <a className="gadr-credit" href="https://gadrnet.com" target="_blank" rel="noopener noreferrer">
          <span className="gadr-credit-text">Diseño y desarrollo de la tienda: GADR Net | gadrnet.com</span>
          <span className="gadr-mark" aria-hidden="true">
            <span className="gadr-mark-icon">&lt;/&gt;<i /></span>
            <span className="gadr-mark-word">GADR<small>Net</small></span>
          </span>
        </a>
        <p>© {new Date().getFullYear()} {copy.brandName}</p>
      </div>
    </footer>

    <nav className="tabbar" aria-label="Accesos rápidos">
      <a href="#inicio"><Home size={21} aria-hidden="true" /><span>Inicio</span></a>
      <a href="#tienda"><Store size={21} aria-hidden="true" /><span>Tienda</span></a>
      <button type="button" onClick={openCart} aria-label={cartCount > 0 ? `Carrito, ${cartCount} artículos` : 'Carrito'}><span className="tabbar-icon"><ShoppingCart size={21} aria-hidden="true" />{cartCount > 0 && <b className="num" key={cartCount}>{cartCount}</b>}</span><span>Carrito</span></button>
      {hasOrders && <button type="button" onClick={openMyOrders}><ClipboardList size={21} aria-hidden="true" /><span>Pedidos</span></button>}
      <a href={whatsappUrl} target="_blank" rel="noreferrer"><WhatsAppIcon size={21} /><span>WhatsApp</span></a>
    </nav>

    <Layer open={menuOpen} onClose={() => setMenuOpen(false)} side="left" label="Menú" className="st-menu">
      <LayerHead title={<BrandMark name={copy.brandName} />} onClose={() => setMenuOpen(false)} />
      <nav className="layer-body st-menu-body" aria-label="Menú">
        <h3>Categorías</h3>
        <ul>
          {realCategories.map((item) => {
            const Icon = categoryIcon(item)
            return <li key={item}><button type="button" onClick={() => pickCategory(item)}><Icon size={19} />{item}<ChevronRight size={17} aria-hidden="true" /></button></li>
          })}
        </ul>
        <h3>Tienda</h3>
        <ul>
          <li><a href="#tienda" onClick={() => { cambiar({ category: 'Todos' }); setMenuOpen(false) }}>Todo el catálogo<ChevronRight size={17} aria-hidden="true" /></a></li>
          {offers && <li><a href="#ofertas" onClick={() => setMenuOpen(false)}>{copy.navOffers}<ChevronRight size={17} aria-hidden="true" /></a></li>}
          <li><button type="button" onClick={openMyOrders}>Mis pedidos<ChevronRight size={17} aria-hidden="true" /></button></li>
          <li><a href="#como-comprar" onClick={() => setMenuOpen(false)}>Cómo comprar<ChevronRight size={17} aria-hidden="true" /></a></li>
          <li><a href="#preguntas" onClick={() => setMenuOpen(false)}>Preguntas frecuentes<ChevronRight size={17} aria-hidden="true" /></a></li>
          <li><a href="#contacto" onClick={() => setMenuOpen(false)}>{copy.navContact}<ChevronRight size={17} aria-hidden="true" /></a></li>
        </ul>
        <h3>Información</h3>
        <ul>
          <li><Link to="/politicas" onClick={() => setMenuOpen(false)}>Políticas<ChevronRight size={17} aria-hidden="true" /></Link></li>
          <li><Link to="/terminos" onClick={() => setMenuOpen(false)}>Términos y condiciones<ChevronRight size={17} aria-hidden="true" /></Link></li>
          <li><button type="button" onClick={() => void shareStore()}>Compartir la tienda<Share2 size={17} aria-hidden="true" /></button></li>
        </ul>
        <SelectorTema className="st-menu-tema" />
        {!instalada && <button type="button" className="btn btn-secondary btn-block st-menu-inst" onClick={() => { setMenuOpen(false); void instalar() }}><IconoInstalar size={19} aria-hidden="true" />Instalar la app</button>}
        <a className="btn btn-whatsapp btn-block st-menu-wa" href={whatsappUrl} target="_blank" rel="noreferrer"><WhatsAppIcon size={19} />Escribir por WhatsApp</a>
      </nav>
    </Layer>

    {hojaInstalar}

    <Layer open={searchOpen} onClose={() => setSearchOpen(false)} label="Buscar productos" full width={680} className="search-layer">
      <SearchPanel
        products={products} query={query} categories={realCategories} whatsapp={whatsappDigits} onQuery={(value) => cambiar({ query: value })}
        onOpen={(product) => { setSearchOpen(false); openProduct(product, defaultOption(product), 0) }}
        onCategory={(name) => { cambiar({ query: '' }); pickCategory(name) }}
        onSeeAll={() => { cambiar({ category: 'Todos' }); setSearchOpen(false); goToCatalog() }}
        onClose={() => setSearchOpen(false)}
      />
    </Layer>

    <Layer open={filtersOpen} onClose={() => setFiltersOpen(false)} label="Filtros" width={460}>
      <LayerHead title="Filtros" onClose={() => setFiltersOpen(false)} />
      <div className="layer-body st-filters">
        <div className="field">
          <label htmlFor="filter-price">Precio máximo: <strong className="num">{money(maxPrice ?? maxPossiblePrice)}</strong></label>
          <input id="filter-price" className="st-range" type="range" min={0} max={maxPossiblePrice} step={5000} value={maxPrice ?? maxPossiblePrice} onChange={(event) => cambiar({ maxPrice: Number(event.target.value) >= maxPossiblePrice ? null : Number(event.target.value) })} />
          <div className="st-range-ends num" aria-hidden="true"><span>{money(0)}</span><span>{money(maxPossiblePrice)}</span></div>
        </div>
        <label className="check"><input type="checkbox" checked={onlyAvailable} onChange={(event) => cambiar({ onlyAvailable: event.target.checked })} />Mostrar solo los disponibles</label>
        {hasDeals && <label className="check"><input type="checkbox" checked={onlyDeals} onChange={(event) => cambiar({ onlyDeals: event.target.checked })} />Mostrar solo los que están en oferta</label>}
        <div className="field">
          <label htmlFor="filter-sort">Ordenar por</label>
          <select id="filter-sort" className="select" value={sort} onChange={(event) => cambiar({ sort: event.target.value as SortMode })}>
            {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => <option key={mode} value={mode}>{SORT_LABELS[mode]}</option>)}
          </select>
        </div>
      </div>
      <footer className="layer-foot">
        <button type="button" className="btn btn-lg btn-primary btn-block" onClick={() => setFiltersOpen(false)}>Ver {visibleProducts.length} {visibleProducts.length === 1 ? 'producto' : 'productos'}</button>
        {activeFilterCount > 0 && <button type="button" className="btn btn-ghost btn-block" onClick={() => cambiar({ maxPrice: null, onlyAvailable: false, onlyDeals: false })}>Quitar estos filtros</button>}
      </footer>
    </Layer>

    <Layer open={sheetOpen && quickView !== null} onClose={() => setSheetOpen(false)} label={quickView?.product.name ?? 'Artículo'} full width={1080} className="pd">
      {quickView && <ProductSheet key={quickView.product.id} product={quickView.product} initialOption={quickView.option} initialIndex={quickView.index} copy={copy} cartCount={cartCount} whatsapp={whatsappDigits} related={related} onAdd={addToCart} onOpenCart={openCart} onOpenProduct={openProduct} onShare={onShareProduct} onClose={() => setSheetOpen(false)} />}
    </Layer>

    <Layer open={cartOpen} onClose={() => setCartOpen(false)} side="right" label={copy.cartTitle}>
      <CartPanel title={copy.cartTitle} cart={cart} cartCount={cartCount} subtotal={subtotal} maxForLine={maxForLine} onChange={changeQuantity} onRemove={removeLine} categoryOf={categoryOf} onCheckout={openCheckout} onClose={() => setCartOpen(false)} />
    </Layer>

    <Layer open={checkoutOpen} onClose={() => setCheckoutOpen(false)} label={confirmation ? 'Pedido recibido' : copy.checkoutTitle} full={!confirmation} width={confirmation ? 480 : 940} dismissible={!submitting} className="checkout-layer">
      {confirmation
        ? <OrderConfirmation orderNumber={confirmation.orderNumber} total={confirmation.total} sharingImage={sharingImage} onWhatsApp={sendOrderText} onShareImage={() => void shareOrderImage()} onOrders={() => { setCheckoutOpen(false); openMyOrders() }} onClose={() => setCheckoutOpen(false)} />
        : <CheckoutForm title={copy.checkoutTitle} cart={cart} categoryOf={categoryOf} onEdit={() => { setCheckoutOpen(false); setCartOpen(true) }} subtotal={subtotal} savedCustomer={savedCustomer} submitting={submitting} error={error} phoneError={phoneError} onSubmit={(event) => void submitOrder(event)} onClose={() => setCheckoutOpen(false)} />}
    </Layer>

    <Layer open={ordersOpen} onClose={() => setOrdersOpen(false)} label="Mis pedidos" full width={600}>
      <MyOrders list={myOrders} loading={ordersLoading} error={ordersError} busy={ordersBusy} whatsapp={whatsappDigits} onReload={() => void loadMyOrders()} onFix={(order) => void cancelOrder(order, true)} onCancel={(order) => void cancelOrder(order, false)} onClose={() => setOrdersOpen(false)} />
    </Layer>

    <div className="receipt-capture" ref={receiptRef} aria-hidden="true">
      {confirmation && <OrderReceipt orderNumber={confirmation.orderNumber} items={confirmation.items} total={confirmation.total} whatsapp={whatsappDigits} />}
    </div>
  </div>
}
