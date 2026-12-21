// Tipos, textos y funciones puras del panel. Aquí no hay interfaz: solo los
// datos con los que trabajan las pantallas (borradores de formularios, lotes
// de compra, factura en PDF, subida de fotos).
import { CATEGORIES } from '@/lib/store'
import { normalizeVariants, optionPrice, optionStock, parseOptions, tracksOptionStock } from '@/lib/variants'
import type { ProductVariant } from '@/lib/variants'
import { warrantyLabel } from '@/lib/invoiceImage'
import { money } from '@/components/ui'

export { money }

export const dateFmt = (value: string) => new Intl.DateTimeFormat('es-DO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
export const shortDate = (value: string) => new Intl.DateTimeFormat('es-DO', { day: '2-digit', month: 'short' }).format(new Date(value))

export type Product = { id: number; name: string; category: string; description: string; options: string; price: number; originalPrice: number; stock: number; cost: number; image: string; variantImages: ProductVariant[]; optionStock: boolean; featured: boolean; isNew: boolean; bestSeller: boolean; active: boolean; warranty: string; createdAt: string; deletedAt: string | null }
export type OrderItem = { id: number; name: string; price: number; quantity: number; cost: number; option?: string; warranty?: string; reinvCost?: number; reinvQty?: number; partnerShares?: Array<{ partnerId: number; qty: number; cost: number }> }
export type Order = { id: number; orderNumber: string; customerName: string; email: string; phone: string; address: string; items: OrderItem[]; discount: number; total: number; status: string; paymentStatus: string; notes: string; createdAt: string; deletedAt: string | null }
export type Customer = { id: number; name: string; email: string; phone: string; address: string; notes: string; createdAt: string; deletedAt: string | null }
export type ImageTrashRow = { id: number; path: string; url: string; reason: string; deletedAt: string }
export type Fund = 'capital' | 'reinversion' | 'socio'
/** Caja elegida al reponer: 'capital', 'reinversion' o 'socio:<id>'. */
export type FundChoice = string
export type Purchase = { id: number; productId: number; productName: string; option: string; fund: Fund; partnerId: number | null; quantity: number; unitCost: number; totalCost: number; remainingQuantity: number; notes: string; createdAt: string }
export type ExpenseType = 'negocio' | 'personal' | 'socio'
export type Expense = { id: number; type: ExpenseType; description: string; amount: number; partnerId: number | null; partnerAmount?: number; createdAt: string }
export type Partner = { id: number; name: string; capital: number; percent: number; notes: string; active: boolean; createdAt: string }
export type AdminData = { products: Product[]; orders: Order[]; customers: Customer[]; content: Record<string, string>; purchases: Purchase[]; expenses: Expense[]; partners: Partner[]; trash: { products: Product[]; orders: Order[]; customers: Customer[]; images: ImageTrashRow[] } }

/** Una opción (color/diseño/modelo) mientras se edita el producto. `key`
 * no cambia aunque se le cambie el nombre, y `originalName` es el nombre
 * que tenía guardado — así sus compras la siguen si se renombra. */
export type OptionDraft = { key: string; name: string; originalName: string; image: string; description: string; price: string; stock: string; /** Lo que decía al abrir el formulario. */ seenStock?: number }
export type ProductDraft = { id?: number; seen?: { stock: number; optionStock: boolean }; name: string; category: string; description: string; price: string; originalPrice: string; stock: string; image: string; optionStock: boolean; options: OptionDraft[]; featured: boolean; isNew: boolean; bestSeller: boolean; active: boolean; warranty: string }
export type CustomerDraft = { id?: number; name: string; email: string; phone: string; address: string; notes: string }
export type OrderDraft = { id: number; customerName: string; email: string; phone: string; address: string; notes: string; items: OrderItem[]; discount: number }
export type PurchaseLine = { option: string; quantity: string; unitCost: string }
export type PurchaseDraft = { productId: string; notes: string; lines: PurchaseLine[]; sameCost: string; fund: FundChoice; extraFunds: FundChoice[]; computedAllocations?: FundAllocation[] }
/** `partnerId`: a qué socio se le paga, o (en un retiro) de qué socio sale lo
 * que no alcance en «Puedes retirar». */
export type ExpenseDraft = { type: ExpenseType; description: string; amount: string; partnerId: string }
export type PartnerDraft = { id?: number; name: string; capital: string; percent: string; notes: string }
export type SaleLine = { productId: string; option: string; quantity: string; price: string }
export type SaleDraft = { customerName: string; phone: string; notes: string; paymentStatus: string; lines: SaleLine[] }
export type SplitDraft = { purchase: Purchase; parts: Record<string, string> }
export type LotStatus = 'ahora' | 'espera' | 'vendido'

export type CatalogFilter = 'todos' | 'bajo' | 'agotados' | 'ocultos' | 'oferta' | 'sincosto'
export const CATALOG_FILTERS: Array<{ id: CatalogFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'bajo', label: 'Con pocas unidades' },
  { id: 'agotados', label: 'Agotados' },
  { id: 'ocultos', label: 'Ocultos' },
  { id: 'oferta', label: 'En oferta' },
  { id: 'sincosto', label: 'Sin costo' },
]

export type OrderFilter = 'todos' | 'sinpagar' | 'pendientes' | 'proceso' | 'entregados' | 'cancelados'
export const ORDER_FILTERS: Array<{ id: OrderFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'sinpagar', label: 'Sin pagar' },
  { id: 'pendientes', label: 'Pendientes' },
  { id: 'proceso', label: 'En proceso' },
  { id: 'entregados', label: 'Entregados' },
  { id: 'cancelados', label: 'Cancelados' },
]

export type Tab = 'resumen' | 'finanzas' | 'socios' | 'catalogo' | 'pedidos' | 'clientes' | 'contenido' | 'papelera'
export const TAB_IDS: Tab[] = ['resumen', 'finanzas', 'socios', 'catalogo', 'pedidos', 'clientes', 'contenido', 'papelera']

export const ORDER_STATUSES = ['Pendiente', 'Confirmado', 'Preparando', 'Enviado', 'Entregado', 'Cancelado']
export const PAYMENT_STATUSES = ['Pendiente', 'Pagado']

/** Color de cada estado de pedido (siempre acompañado del texto del estado). */
export function statusTone(status: string): 'warning' | 'info' | 'violet' | 'success' | 'neutral' {
  if (status === 'Pendiente') return 'warning'
  if (status === 'Confirmado' || status === 'Enviado') return 'info'
  if (status === 'Preparando') return 'violet'
  if (status === 'Entregado') return 'success'
  return 'neutral'
}

let keySeq = 0
export const newKey = () => `op-${Date.now().toString(36)}-${(keySeq++).toString(36)}`
export const cents = (value: string) => Math.round(Number(value || 0) * 100)
export const toMoneyInput = (value: number) => (value ? String(value / 100) : '')

export function emptyOption(): OptionDraft {
  return { key: newKey(), name: '', originalName: '', image: '', description: '', price: '', stock: '0' }
}

export function emptyDraft(): ProductDraft {
  return { name: '', category: CATEGORIES[0], description: '', price: '', originalPrice: '', stock: '0', image: '', optionStock: true, options: [], featured: false, isNew: false, bestSeller: false, active: true, warranty: '' }
}

export function toDraft(product: Product): ProductDraft {
  return {
    id: product.id, name: product.name, category: product.category, description: product.description,
    price: String(product.price / 100), originalPrice: toMoneyInput(product.originalPrice), stock: String(product.stock), image: product.image,
    seen: { stock: product.stock, optionStock: Boolean(product.optionStock) },
    optionStock: Boolean(product.optionStock),
    options: normalizeVariants(product).map((entry) => ({ key: newKey(), name: entry.option, originalName: entry.option, image: entry.image, description: entry.description, price: toMoneyInput(entry.price ?? 0), stock: String(entry.stock ?? 0), seenStock: entry.stock ?? 0 })),
    featured: product.featured, isNew: product.isNew, bestSeller: product.bestSeller, active: product.active, warranty: product.warranty ?? '',
  }
}

export function purchaseDraftFor(product?: Product): PurchaseDraft {
  const lines = product && tracksOptionStock(product)
    ? parseOptions(product.options).map((option) => ({ option, quantity: '', unitCost: '' }))
    : [{ option: '', quantity: '1', unitCost: '' }]
  return { productId: product ? String(product.id) : '', notes: '', lines, sameCost: '', fund: 'capital', extraFunds: [] }
}

export const FUND_LABEL: Record<'capital' | 'reinversion', string> = { capital: 'Dinero del negocio', reinversion: 'Dinero para reinvertir' }

/** Nombre de una caja de dinero: del negocio, para reinvertir o de un socio. */
export function fundNameFor(fund: FundChoice, partnerNames: Map<number, string>) {
  if (fund === 'reinversion') return FUND_LABEL.reinversion
  if (fund.startsWith('socio:')) return `Dinero de ${partnerNames.get(Number(fund.slice(6))) ?? 'un socio'}`
  return FUND_LABEL.capital
}

export function emptyExpenseDraft(): ExpenseDraft {
  return { type: 'negocio', description: '', amount: '', partnerId: '' }
}

/** Cómo se reparte un retiro personal: `own` sale de lo tuyo y `fromPartner`
 * de tu parte de la ganancia con el socio `partnerId` («Te toca a ti»).
 * `short` > 0 = pide más de lo que hay en «Puedes retirar»: no se deja guardar. */
export type ExpenseSplit = { own: number; fromPartner: number; short: number; total: number; partnerId: number; partnerName: string; partnerLeft: number; blocked: string }

/** Parte de un retiro personal que salió de tu parte con un socio («Te toca a
 * ti»), porque lo tuyo no alcanzaba. 0 en cualquier otro gasto. */
export function fromPartner(expense: Expense) {
  if (expense.type !== 'personal' || !expense.partnerId) return 0
  return Math.min(expense.amount, Math.max(0, expense.partnerAmount ?? 0))
}

/** Caja de un lote: 'capital', 'reinversion' o 'socio:<id>'. */
export function lotFund(lot: Pick<Purchase, 'fund' | 'partnerId'>): FundChoice {
  if (lot.fund === 'reinversion') return 'reinversion'
  if (lot.fund === 'socio' && lot.partnerId) return `socio:${lot.partnerId}`
  return 'capital'
}

/** Primera opción que se puede vender (si lleva cantidad por opción, la
 * primera que tenga unidades). */
export function firstSellableOption(product: Product) {
  const options = parseOptions(product.options)
  if (!tracksOptionStock(product)) return options[0] ?? ''
  return options.find((option) => optionStock(product, option) > 0) ?? options[0] ?? ''
}

export function emptySaleLine(product?: Product): SaleLine {
  const option = product ? firstSellableOption(product) : ''
  return { productId: product ? String(product.id) : '', option, quantity: '1', price: product ? String(optionPrice(product, option) / 100) : '' }
}

export const byFifo = (a: Purchase, b: Purchase) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id

/** En qué turno está cada lote: "ahora" = el próximo del que va a salir
 * una venta; "espera" = le toca después; "vendido" = ya no le queda nada.
 * En un producto con cantidad por opción, cada opción tiene su propia fila
 * (sus lotes + los lotes generales sin opción). */
export function lotStatuses(lots: Purchase[], product: Product | undefined): Map<number, LotStatus> {
  const statuses = new Map<number, LotStatus>()
  const tracking = product ? tracksOptionStock(product) : false
  for (const lot of lots) {
    if (lot.remainingQuantity <= 0) { statuses.set(lot.id, 'vendido'); continue }
    const pool = lots
      .filter((other) => other.remainingQuantity > 0 && (!tracking || (lot.option ? other.option === lot.option || other.option === '' : other.option === '')))
      .sort(byFifo)
    statuses.set(lot.id, pool[0]?.id === lot.id ? 'ahora' : 'espera')
  }
  return statuses
}

/** Costo del próximo lote que va a salir para esa opción (o del producto). */
export function nextLotFor(lots: Purchase[], product: Product, option: string): Purchase | undefined {
  const tracking = tracksOptionStock(product)
  return lots
    .filter((lot) => lot.remainingQuantity > 0 && (!tracking || !option || lot.option === option || lot.option === ''))
    .sort(byFifo)[0]
}

export const STATUS_LABEL: Record<LotStatus, string> = { ahora: 'Se vende ahora', espera: 'En espera', vendido: 'Vendido completo' }

export function daysLeft(deletedAt: string) {
  const elapsed = Date.now() - new Date(deletedAt).getTime()
  return Math.max(0, 30 - Math.floor(elapsed / 86400000))
}

/** Solo los números de un teléfono. */
const digits = (phone: string) => phone.replace(/\D/g, '')
/** Enlace para llamar. */
export const telLink = (phone: string) => `tel:${digits(phone)}`
/** Enlace para escribirle por WhatsApp. Un número dominicano de 10 dígitos
 * (809, 829, 849) necesita el 1 delante. Vacío si no parece un teléfono. */
export function whatsappLink(phone: string) {
  const number = digits(phone)
  if (number.length < 10) return ''
  return `https://wa.me/${number.length === 10 ? `1${number}` : number}`
}

/** Carga jsPDF desde CDN la primera vez que hace falta (al ver/descargar
 * una factura), igual que el recibo del cliente carga html2canvas — así
 * no toca instalarlo como dependencia local. */
let jsPdfPromise: Promise<any> | null = null
export function loadJsPdf(): Promise<any> {
  const existing = (window as any).jspdf
  if (existing) return Promise.resolve(existing.jsPDF)
  if (!jsPdfPromise) {
    jsPdfPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'
      script.onload = () => resolve((window as any).jspdf.jsPDF)
      script.onerror = () => reject(new Error('No se pudo cargar el generador de PDF.'))
      document.head.appendChild(script)
    })
  }
  return jsPdfPromise
}

export function buildInvoiceDoc(JsPDF: any, order: Order, warrantyTerms = '') {
  const doc = new JsPDF({ unit: 'pt', format: 'a4' })
  const today = dateFmt(order.createdAt)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(15, 23, 42)
  doc.text('JB TECH STORE', 40, 50)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(100)
  doc.text('Factura de pedido', 40, 68)
  doc.setDrawColor(220); doc.line(40, 82, 555, 82)

  doc.setFontSize(11); doc.setTextColor(30)
  doc.text(`Pedido: ${order.orderNumber}`, 40, 104)
  doc.text(`Fecha: ${today}`, 40, 120)
  doc.text(`Cliente: ${order.customerName}`, 40, 142)
  doc.text(`Teléfono: ${order.phone || '-'}`, 40, 158)
  if (order.address) doc.text(`Dirección: ${order.address}`, 40, 174, { maxWidth: 400 })

  let y = 205
  doc.setFont('helvetica', 'bold')
  doc.text('Producto', 40, y); doc.text('Cant.', 400, y); doc.text('Precio', 555, y, { align: 'right' })
  y += 6; doc.setDrawColor(220); doc.line(40, y, 555, y); y += 18
  doc.setFont('helvetica', 'normal')
  for (const item of order.items) {
    doc.text(item.name, 40, y, { maxWidth: 330 })
    doc.text(String(item.quantity), 400, y)
    doc.text(money(item.price * item.quantity), 555, y, { align: 'right' })
    if (item.warranty) {
      y += 14
      doc.setFontSize(9); doc.setTextColor(37, 99, 235)
      doc.text(`Garantía: ${warrantyLabel(item.warranty, order.createdAt)}`, 40, y, { maxWidth: 330 })
      doc.setFontSize(11); doc.setTextColor(30)
    }
    y += 22
  }
  y += 8; doc.setDrawColor(220); doc.line(40, y, 555, y); y += 24
  if (order.discount > 0) {
    const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(30)
    doc.text('Subtotal', 40, y); doc.text(money(subtotal), 555, y, { align: 'right' }); y += 18
    doc.text('Descuento', 40, y); doc.text(`-${money(order.discount)}`, 555, y, { align: 'right' }); y += 22
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13)
  doc.text('Total', 40, y); doc.text(money(order.total), 555, y, { align: 'right' })

  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(140)
  if (warrantyTerms.trim() && order.items.some((item) => item.warranty)) {
    y += 40
    doc.setFont('helvetica', 'bold'); doc.text('Garantía', 40, y)
    doc.setFont('helvetica', 'normal')
    const lines = doc.splitTextToSize(warrantyTerms.trim(), 515)
    doc.text(lines, 40, y + 14)
    y += 14 + lines.length * 11
  }
  doc.text('Gracias por comprar en JB Tech Store.', 40, y + 40)
  return doc
}

// Garantías más usadas (botones rápidos en el formulario del producto).
export const WARRANTY_CHOICES = ['Sin registrar', '7 días', '15 días', '30 días', '3 meses', '6 meses', '1 año']

export type ContentField = { key: string; label: string; hint?: string; type?: 'textarea' | 'select'; options?: Array<{ value: string; label: string }>; showIf?: (draft: Record<string, string>) => boolean }
export const CONTENT_GROUPS: Array<{ id: string; title: string; fields: ContentField[] }> = [
  { id: 'marca', title: 'Marca', fields: [
    { key: 'brandName', label: 'Nombre de la marca' },
    { key: 'brandTagline', label: 'Eslogan' },
    { key: 'welcomeVoiceMode', label: 'Bienvenida al entrar a la tienda', type: 'select', options: [{ value: 'audio', label: 'Voz por audio' }, { value: 'texto', label: 'Voz por texto' }, { value: 'desactivado', label: 'Desactivado' }] },
    // Solo si arriba está en "Voz por audio": se reproduce un archivo mp3 real.
    { key: 'welcomeVoiceGender', label: 'Voz del audio', type: 'select', options: [{ value: 'mujer', label: 'Mujer' }, { value: 'hombre', label: 'Hombre' }], showIf: (d) => (d.welcomeVoiceMode || 'audio') === 'audio' },
    { key: 'welcomeAudioUrl', label: 'Archivo de audio con voz de mujer', showIf: (d) => (d.welcomeVoiceMode || 'audio') === 'audio' },
    { key: 'welcomeAudioUrlHombre', label: 'Archivo de audio con voz de hombre', showIf: (d) => (d.welcomeVoiceMode || 'audio') === 'audio' },
    // Solo si arriba está en "Voz por texto": lo lee el navegador (sin mp3).
    { key: 'welcomeVoiceGenderTexto', label: 'Voz del texto', type: 'select', options: [{ value: 'mujer', label: 'Mujer' }, { value: 'hombre', label: 'Hombre' }], showIf: (d) => d.welcomeVoiceMode === 'texto' },
    { key: 'welcomeVoiceText', label: 'Mensaje de bienvenida por voz', hint: 'Escribe «...» donde quieras una pausa.', showIf: (d) => d.welcomeVoiceMode === 'texto' },
  ] },
  { id: 'portada', title: 'Portada', fields: [
    { key: 'eyebrow', label: 'Texto pequeño sobre el título' },
    { key: 'heroTitle', label: 'Título principal', type: 'textarea' },
    { key: 'heroDescription', label: 'Descripción', type: 'textarea' },
    { key: 'heroCta', label: 'Texto del botón principal' },
    { key: 'heroBadge', label: 'Texto debajo de los botones' },
  ] },
  { id: 'catalogo', title: 'Catálogo y ofertas', fields: [
    { key: 'catalogTitle', label: 'Título del catálogo' },
    { key: 'catalogDescription', label: 'Descripción del catálogo' },
    { key: 'offersTitle', label: 'Título de ofertas' },
    { key: 'offersDescription', label: 'Descripción de ofertas' },
  ] },
  { id: 'beneficios', title: 'Beneficios', fields: [
    { key: 'benefitsTitle', label: 'Título de la sección' },
    { key: 'benefit1Title', label: 'Beneficio 1: título' },
    { key: 'benefit1Text', label: 'Beneficio 1: texto' },
    { key: 'benefit2Title', label: 'Beneficio 2: título' },
    { key: 'benefit2Text', label: 'Beneficio 2: texto' },
    { key: 'benefit3Title', label: 'Beneficio 3: título' },
    { key: 'benefit3Text', label: 'Beneficio 3: texto' },
  ] },
  { id: 'contacto', title: 'Contacto y redes', fields: [
    { key: 'whatsapp', label: 'WhatsApp', hint: 'Solo números, con el código del país. Ejemplo: 18095551234' },
    { key: 'location', label: 'Ubicación' },
    { key: 'instagram', label: 'Usuario de Instagram' },
    { key: 'facebook', label: 'Enlace de la página de Facebook', hint: 'Abre tu página en Facebook, copia la dirección completa y pégala aquí.' },
    { key: 'schedule', label: 'Horario' },
    { key: 'paymentMethods', label: 'Métodos de pago', hint: 'Sepáralos con coma. Ejemplo: Efectivo, Transferencia, Tarjeta. Déjalo vacío para no mostrarlos.' },
    { key: 'notificationEmail', label: 'Correos para avisos de pedidos', hint: 'Opcional. Si son varios, sepáralos con coma.' },
  ] },
  { id: 'factura', title: 'Factura y garantía', fields: [
    { key: 'warrantyTerms', label: 'Condiciones de la garantía', hint: 'Salen en la factura cuando algún producto tiene garantía.', type: 'textarea' },
  ] },
  { id: 'otros', title: 'Menú y otros textos', fields: [
    { key: 'navShop', label: 'Menú: Tienda' },
    { key: 'navOffers', label: 'Menú: Ofertas' },
    { key: 'navContact', label: 'Menú: Contacto' },
    { key: 'footerText', label: 'Texto del pie de página' },
    { key: 'cartTitle', label: 'Título del carrito' },
    { key: 'checkoutTitle', label: 'Título al completar el pedido' },
  ] },
]

/** ¿La foto tiene partes transparentes? (Se mira en pequeño.) */
function hasTransparency(canvas: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  small.width = small.height = 48
  const ctx = small.getContext('2d', { willReadFrequently: true })
  if (!ctx) return true
  ctx.drawImage(canvas, 0, 0, 48, 48)
  return ctx.getImageData(0, 0, 48, 48).data.some((value, index) => index % 4 === 3 && value < 250)
}

/** La foto achicada a `max` px de lado en WebP o, en los navegadores que no
 * saben crearlo (los iPhone), en JPG. Si así pesa más, se queda la original. */
async function shrinkPhoto(file: File, bitmap: ImageBitmap, max: number, quality: number): Promise<File> {
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
  let blob = await encode('image/webp')
  if (blob?.type !== 'image/webp') blob = await encode(hasTransparency(canvas) ? 'image/png' : 'image/jpeg')
  if (!blob || blob.size >= file.size) return file
  return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${blob.type.split('/')[1]}`, { type: blob.type })
}

/** Prepara una foto en el teléfono ANTES de subirla: la principal (máximo
 * 1600 px, ~200–400 KB en vez de los 4–6 MB de la cámara) y dos copias ligeras
 * (1280 y 640 px) para que la tienda abra rápido. Si el navegador no puede
 * procesarla, se usa tal cual. Un GIF no se toca: perdería el movimiento. */
async function preparePhoto(file: File): Promise<{ main: File; copies: Array<[name: string, file: File]> }> {
  const same = { main: file, copies: [['ancho-640', file], ['ancho-1280', file]] as Array<[string, File]> }
  if (file.type === 'image/gif') return same
  try {
    const bitmap = await createImageBitmap(file)
    const main = Math.max(bitmap.width, bitmap.height) <= 1600 && file.size < 400_000 ? file : await shrinkPhoto(file, bitmap, 1600, 0.85)
    const medium = await shrinkPhoto(main, bitmap, 1280, 0.82)
    const small = await shrinkPhoto(main, bitmap, 640, 0.8)
    bitmap.close()
    return { main, copies: [['ancho-640', small], ['ancho-1280', medium]] }
  } catch {
    return same
  }
}

async function sendPhoto(form: FormData): Promise<string> {
  const response = await fetch('/api/upload', { method: 'POST', body: form })
  const result = (await response.json().catch(() => ({}))) as { url?: string; error?: string }
  if (!response.ok || !result.url) throw new Error(result.error || 'No pudimos subir la imagen.')
  return result.url
}

/** Fotos de la tienda (nombre y dirección) que todavía no tienen sus copias ligeras. */
export async function photosWithoutCopies(products: Product[]): Promise<string[]> {
  const used = new Set(products.flatMap((product) => [product.image, ...(product.variantImages || []).map((entry) => entry.image)]).filter((url) => url?.startsWith('/fotos/')))
  if (!used.size) return []
  const response = await fetch('/api/upload')
  if (!response.ok) return []
  const { ready } = (await response.json()) as { ready: string[] }
  const done = new Set(ready.map((key) => `/fotos/${key}`))
  return [...used].filter((url) => !done.has(url))
}

/** Crea las copias ligeras de una foto que ya está en la tienda. La original no cambia. */
export async function createCopies(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('No pudimos leer la foto.')
  const blob = await response.blob()
  const key = url.slice('/fotos/'.length)
  const { copies } = await preparePhoto(new File([blob], key, { type: blob.type }))
  const form = new FormData()
  form.append('photo', key)
  for (const [name, file] of copies) form.append(name, file)
  await sendPhoto(form)
}

export async function uploadFile(original: File): Promise<string> {
  if (!original.type.startsWith('image/') || original.type.includes('svg')) throw new Error('Usa una foto JPG, PNG o WebP.')
  const { main, copies } = await preparePhoto(original)
  const form = new FormData()
  form.append('file', main)
  for (const [name, file] of copies) form.append(name, file)
  return sendPhoto(form)
}

// ─── Compras con varias cajas ───

export type FundAllocation = { fund: FundChoice; lines: Array<{ option: string; quantity: number; unitCost: number }> }

/** Reparte las unidades de una compra entre varias cajas, asignando
 * unidades enteras a cada una según su saldo disponible. */
export function allocatePurchase(
  lines: Array<{ option: string; quantity: number; unitCost: number }>,
  funds: Array<{ fund: FundChoice; balance: number }>,
): FundAllocation[] {
  const result: FundAllocation[] = []
  const remaining = lines.map((l) => ({ ...l, left: l.quantity }))
  const balances = funds.map((f) => ({ fund: f.fund, left: f.balance }))
  for (const fb of balances) {
    const fundLines: FundAllocation['lines'] = []
    for (const line of remaining) {
      if (line.left <= 0) continue
      if (line.unitCost <= 0) continue
      const canAfford = Math.min(line.left, Math.floor(fb.left / line.unitCost))
      if (canAfford > 0) {
        fundLines.push({ option: line.option, quantity: canAfford, unitCost: line.unitCost })
        line.left -= canAfford
        fb.left -= canAfford * line.unitCost
      }
    }
    if (fundLines.length > 0) result.push({ fund: fb.fund, lines: fundLines })
  }
  for (const line of remaining) {
    if (line.left > 0 && line.unitCost <= 0) {
      const target = result[0] ?? { fund: funds[0]?.fund ?? 'capital', lines: [] as FundAllocation['lines'] }
      if (!result.includes(target)) result.unshift(target)
      const existing = target.lines.find((l) => l.option === line.option)
      if (existing) existing.quantity += line.left
      else target.lines.push({ option: line.option, quantity: line.left, unitCost: 0 })
      line.left = 0
    }
  }
  return result
}

export function allocationCost(allocs: FundAllocation[]) {
  return allocs.reduce((sum, a) => sum + a.lines.reduce((s, l) => s + l.quantity * l.unitCost, 0), 0)
}

export function unallocatedLines(lines: Array<{ option: string; quantity: number }>, allocs: FundAllocation[]) {
  const allocated = new Map<string, number>()
  for (const a of allocs) for (const l of a.lines) allocated.set(l.option, (allocated.get(l.option) ?? 0) + l.quantity)
  return lines.filter((l) => l.quantity - (allocated.get(l.option) ?? 0) > 0).map((l) => ({ option: l.option, left: l.quantity - (allocated.get(l.option) ?? 0) }))
}
