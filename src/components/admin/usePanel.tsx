// Estado y acciones del panel: sesión, datos, formularios abiertos y cada
// llamada al servidor. La interfaz está en las pantallas; aquí vive lo que
// hacen los botones.
import { useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import {
  capitalizePartnerProfit as capitalizePartnerProfitRpc, checkSession, coverWithdrawalsWithPartner, deleteCustomer, deleteExpense, deleteOrder, deleteProduct, deletePurchase,
  getAdminData, login, logout, purgeCustomer, purgeOrder, purgeProduct, recordExpense, recordManualSale, recordPurchase, removePartner,
  restoreCustomer, restoreOrder, restoreProduct, saveContent, saveCustomer, savePartner, saveProduct, splitPurchase, updateOrder, updateOrderStatus,
} from '@/lib/store'
import { errorText } from '@/lib/errores'
import { invoiceImage } from '@/lib/invoiceImage'
import { optionFromName } from '@/lib/variants'
import { textosAlDia } from '@/lib/textosTienda'
import { trasCerrarCapas } from '@/components/atras'
import { useConfirm, useToast } from '@/components/ui'
import { ensurePushActive, setAdminManifest } from './AppAvisos'
import {
  TAB_IDS, buildInvoiceDoc, cents, emptyDraft, emptyExpenseDraft, emptySaleLine, fundNameFor, loadJsPdf, lotFund, money, purchaseDraftFor, toDraft, toMoneyInput, uploadFile,
} from './modelo'
import type {
  AdminData, CatalogFilter, Customer, CustomerDraft, Expense, ExpenseDraft, ExpenseSplit, FundAllocation, OptionDraft, Order, OrderDraft, OrderFilter, Partner, PartnerDraft,
  Product, ProductDraft, Purchase, PurchaseDraft, PurchaseLine, SaleDraft, SaleLine, SplitDraft, Tab,
} from './modelo'

const PAGE = { products: 24, orders: 20, customers: 30 }

export function usePanel() {
  const confirm = useConfirm()
  const toast = useToast()
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)
  const [password, setPassword] = useState('')
  const [data, setData] = useState<AdminData | null>(null)
  const [tab, setTab] = useState<Tab>('resumen')
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadingVariant, setUploadingVariant] = useState<string | null>(null)
  const [editing, setEditing] = useState<ProductDraft | null>(null)
  const [editingCustomer, setEditingCustomer] = useState<CustomerDraft | null>(null)
  const [contentDraft, setContentDraft] = useState<Record<string, string>>({})
  const [editingPurchase, setEditingPurchase] = useState<PurchaseDraft | null>(null)
  const [editingExpense, setEditingExpense] = useState<ExpenseDraft | null>(null)
  const [editingPartner, setEditingPartner] = useState<PartnerDraft | null>(null)
  const [editingOrder, setEditingOrder] = useState<OrderDraft | null>(null)
  const [financeSettings, setFinanceSettings] = useState({ capitalInicial: '0', reinvestPercent: '70' })
  const [browserVoices, setBrowserVoices] = useState<string[] | null>(null)
  const [purchaseQuery, setPurchaseQuery] = useState('')
  const [purchaseLimit, setPurchaseLimit] = useState(15)
  const [expenseLimit, setExpenseLimit] = useState(15)
  const [financeView, setFinanceView] = useState<'compras' | 'gastos'>('compras')
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('todos')
  const [catalogCategory, setCatalogCategory] = useState('')
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('todos')
  const [productLimit, setProductLimit] = useState(PAGE.products)
  const [orderLimit, setOrderLimit] = useState(PAGE.orders)
  const [customerLimit, setCustomerLimit] = useState(PAGE.customers)
  const [saleDraft, setSaleDraft] = useState<SaleDraft | null>(null)
  const [lotsProductId, setLotsProductId] = useState<number | null>(null)
  const [splitDraft, setSplitDraft] = useState<SplitDraft | null>(null)
  const [pendingRestock, setPendingRestock] = useState<number | null>(null)
  const [notice, setNotice] = useState('')

  async function refresh() {
    const adminData = await getAdminData()
    const loaded = adminData as unknown as AdminData
    const content = textosAlDia(adminData.content)
    setData({ ...loaded, content, partners: loaded.partners ?? [] })
    setContentDraft(content)
    setFinanceSettings({
      capitalInicial: String(Number(adminData.content.capitalInicial || 0) / 100),
      reinvestPercent: String(Number(adminData.content.reinvestPercent ?? 70)),
    })
  }

  useEffect(() => {
    checkSession().then(async (ok) => {
      setAuthenticated(ok)
      if (ok) await refresh().catch((caught) => setError(errorText(caught, 'No pudimos cargar los datos.')))
    }).catch(() => {
      // Sin conexión no se sabe si la sesión sigue abierta: se pide entrar de nuevo.
      setAuthenticated(false)
      setError('No pudimos comprobar tu sesión. Revisa el internet e intenta de nuevo.')
    })
  }, [])

  // Solo con la sesión abierta se ofrece instalar el panel como app.
  useEffect(() => { setAdminManifest(authenticated === true) }, [authenticated])

  // Con la sesión abierta, cada vez que se abre o se vuelve al panel se
  // revisa que los avisos sigan encendidos en este aparato (ver ensurePushActive).
  useEffect(() => {
    if (authenticated !== true) return
    void ensurePushActive(true)
    const onVisible = () => { if (document.visibilityState === 'visible') void ensurePushActive() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [authenticated])

  // La notificación de un pedido abre /admin?tab=pedidos. Y al abrir o
  // volver a la app se quitan el punto del ícono y las notificaciones ya vistas.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab')
    if (wanted && (TAB_IDS as string[]).includes(wanted)) setTab(wanted as Tab)
    const clearBadge = () => {
      if (document.visibilityState !== 'visible') return
      try { (navigator as any).clearAppBadge?.()?.catch?.(() => {}) } catch { /* sin soporte */ }
      navigator.serviceWorker?.getRegistration('/admin').then((registration) => registration?.getNotifications().then((list) => list.forEach((item) => item.close()))).catch(() => {})
    }
    clearBadge()
    document.addEventListener('visibilitychange', clearBadge)
    return () => document.removeEventListener('visibilitychange', clearBadge)
  }, [])

  // Recién creado un producto, se abre de una vez «Reponer» para registrar
  // cuántas unidades se compraron y a cuánto (un producto nuevo empieza en 0).
  useEffect(() => {
    if (!pendingRestock || !data) return
    const product = data.products.find((item) => item.id === pendingRestock)
    if (product) {
      setEditingPurchase(purchaseDraftFor(product))
      setNotice(`«${product.name}» quedó guardado. Ahora registra cuántas compraste y a cuánto cada una.`)
    }
    setPendingRestock(null)
  }, [pendingRestock, data])

  // Muestra qué voces en español expone de verdad el navegador donde se
  // abre este panel (no las del visitante). Sirve para entender por qué
  // "Mujer/Hombre" a veces suena igual: muchos Android/Chrome solo traen
  // UNA voz en español instalada, así que no hay entre qué elegir todavía.
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const readVoices = () => {
      const names = window.speechSynthesis.getVoices()
        .filter((voice) => voice.lang.toLowerCase().startsWith('es'))
        .map((voice) => `${voice.name} (${voice.lang})`)
      setBrowserVoices(names)
    }
    readVoices()
    window.speechSynthesis.addEventListener('voiceschanged', readVoices)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', readVoices)
  }, [])

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login({ data: { password } })
      setPassword('')
      setAuthenticated(true)
      await refresh()
    } catch (caught) {
      setError(errorText(caught, 'No pudimos iniciar sesión.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    await logout()
    setAuthenticated(false)
    setData(null)
    setError('')
    setNotice('')
  }

  /** Vuelve a pedir los datos cuando la primera carga falló. */
  async function retryLoad() {
    setBusy(true)
    setError('')
    try { await refresh() } catch (caught) { setError(errorText(caught, 'No pudimos cargar los datos.')) } finally { setBusy(false) }
  }

  /** Ejecuta una acción del servidor y vuelve a cargar los datos. `done` es
   * el aviso corto que confirma que salió bien. */
  async function withBusy(action: () => Promise<unknown>, done?: string) {
    setBusy(true)
    setError('')
    try {
      await action()
      await refresh()
      if (done) toast.notify({ title: done, tone: 'success' })
    } catch (caught) {
      setError(errorText(caught, 'Ocurrió un error inesperado.'))
    } finally {
      setBusy(false)
    }
  }

  /** Cambia de sección. La dirección queda con ?tab=… para que al recargar
   * (o al volver a la app) se abra la misma sección. */
  // «Atrás» en el teléfono: desde cualquier sección vuelve a Inicio, y desde
  // Inicio sale del panel, como en una app.
  useEffect(() => {
    const onPop = () => {
      if (window.location.pathname !== '/admin') return
      const wanted = new URLSearchParams(window.location.search).get('tab')
      const next = wanted && (TAB_IDS as string[]).includes(wanted) ? (wanted as Tab) : 'resumen'
      setTab((current) => { if (current !== next) { setQuery(''); setNotice(''); setError('') } return next })
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  function goTab(id: Tab, options: { catalog?: CatalogFilter; orders?: OrderFilter } = {}) {
    const desdeInicio = tab === 'resumen' && id !== 'resumen'
    setTab(id)
    setQuery('')
    setCatalogFilter(options.catalog ?? 'todos')
    setCatalogCategory('')
    setOrderFilter(options.orders ?? 'todos')
    setProductLimit(PAGE.products)
    setOrderLimit(PAGE.orders)
    setCustomerLimit(PAGE.customers)
    setNotice('')
    setError('')
    trasCerrarCapas((abiertas) => {
      if (window.location.pathname !== '/admin') return
      const url = id === 'resumen' ? '/admin' : `/admin?tab=${id}`
      try {
        if (desdeInicio && abiertas === 0) {
          const state = window.history.state ?? {}
          window.history.pushState({ ...state, __TSR_index: (Number(state.__TSR_index) || 0) + 1 }, '', url)
        } else window.history.replaceState(window.history.state, '', url)
      } catch { /* la sección cambia igual */ }
    })
    window.scrollTo({ top: 0 })
  }

  // ─── Producto: guardar y opciones ───
  function openProduct(product?: Product) {
    setError('')
    setEditing(product ? toDraft(product) : emptyDraft())
  }

  function updateOption(key: string, patch: Partial<OptionDraft>) {
    setEditing((current) => current && { ...current, options: current.options.map((option) => (option.key === key ? { ...option, ...patch } : option)) })
  }

  function removeOption(key: string) {
    setEditing((current) => current && { ...current, options: current.options.filter((option) => option.key !== key) })
  }

  async function confirmRemoveOption(option: OptionDraft) {
    if (option.originalName) {
      const ok = await confirm({ title: `¿Quitar la opción «${option.originalName}»?`, message: 'Se quita al guardar el producto. Si te equivocas, toca «Cancelar» en el formulario y no se guarda nada.', confirmLabel: 'Quitar opción', danger: true })
      if (!ok) return
    }
    removeOption(option.key)
  }

  async function handleSaveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    // Las opciones se guardan separadas por coma, así que una coma dentro
    // del nombre lo partiría en dos: se cambia por "/".
    const names = editing.options.map((option) => option.name.replace(/,/g, '/').trim())
    if (names.some((name) => !name)) { setError('Ponle nombre a cada opción (o bórrala con la X).'); return }
    if (new Set(names).size !== names.length) { setError('Hay dos opciones con el mismo nombre. Cámbiale el nombre a una de ellas.'); return }
    const draft = editing
    let createdId = 0
    await withBusy(async () => {
      const id = await saveProduct({ data: {
        id: draft.id,
        name: draft.name,
        category: draft.category,
        description: draft.description,
        options: names.join(', '),
        price: cents(draft.price),
        originalPrice: cents(draft.originalPrice),
        stock: Math.round(Number(draft.stock || 0)),
        image: draft.image,
        variantImages: draft.options.map((option, index) => ({ option: names[index], image: option.image, description: option.description, price: cents(option.price), stock: Math.round(Number(option.stock || 0)) })),
        optionStock: draft.optionStock && names.length > 0,
        // Lo que decía el formulario al abrirse: si la cantidad no se tocó, el
        // servidor respeta la de ahora (pudo entrar un pedido mientras tanto).
        seen: draft.seen && { ...draft.seen, options: Object.fromEntries(draft.options.flatMap((option, index) => (option.seenStock === undefined ? [] : [[names[index], option.seenStock]]))) },
        renames: draft.options.map((option, index) => ({ from: option.originalName, to: names[index] })).filter((rename) => rename.from && rename.from !== rename.to),
        featured: draft.featured,
        isNew: draft.isNew,
        bestSeller: draft.bestSeller,
        active: draft.active,
        warranty: draft.warranty,
      } })
      if (!draft.id) createdId = Number(id)
      setEditing(null)
    }, draft.id ? 'Producto guardado' : undefined)
    if (createdId) setPendingRestock(createdId)
  }

  async function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file || !editing) return
    setUploading(true)
    setError('')
    try {
      const url = await uploadFile(file)
      setEditing((current) => (current ? { ...current, image: url } : current))
    } catch (caught) {
      setError(errorText(caught, 'No pudimos subir la imagen.'))
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  async function handleVariantImageChange(key: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file || !editing) return
    setUploadingVariant(key)
    setError('')
    try {
      const url = await uploadFile(file)
      updateOption(key, { image: url })
    } catch (caught) {
      setError(errorText(caught, 'No pudimos subir la imagen.'))
    } finally {
      setUploadingVariant(null)
      event.target.value = ''
    }
  }

  async function confirmDeleteProduct(product: Product) {
    const ok = await confirm({ title: `¿Enviar «${product.name}» a la papelera?`, message: 'Deja de verse en la tienda. Lo puedes restaurar desde la Papelera durante 30 días.', confirmLabel: 'Enviar a la papelera' })
    if (ok) await withBusy(() => deleteProduct({ data: product.id }), 'Producto enviado a la papelera')
  }

  // ─── Clientes ───
  function openCustomer(customer?: Customer) {
    setError('')
    setEditingCustomer(customer ? { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone, address: customer.address, notes: customer.notes } : { name: '', email: '', phone: '', address: '', notes: '' })
  }

  async function handleSaveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingCustomer) return
    await withBusy(async () => {
      await saveCustomer({ data: editingCustomer })
      setEditingCustomer(null)
    }, 'Cliente guardado')
  }

  /** Va a la papelera sin preguntar, pero con «Deshacer» a la mano. */
  async function trashCustomer(customer: Customer) {
    setBusy(true)
    setError('')
    try {
      await deleteCustomer({ data: customer.id })
      await refresh()
      toast.notify({ title: 'Cliente enviado a la papelera', text: customer.name, actionLabel: 'Deshacer', duration: 6000, onAction: () => { void withBusy(() => restoreCustomer({ data: customer.id }), 'Cliente restaurado') } })
    } catch (caught) {
      setError(errorText(caught, 'Ocurrió un error inesperado.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveContent() {
    await withBusy(() => saveContent({ data: contentDraft }), 'Textos guardados')
  }

  // ─── Compras (reponer) ───
  function openPurchase(product?: Product, fund?: string) {
    setNotice('')
    setError('')
    setEditingPurchase({ ...purchaseDraftFor(product), ...(fund ? { fund } : {}) })
  }

  function updatePurchaseLine(index: number, patch: Partial<PurchaseLine>) {
    setEditingPurchase((current) => current && { ...current, lines: current.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)) })
  }

  async function handleSavePurchase(event: FormEvent<HTMLFormElement>, preAllocations?: FundAllocation[]) {
    event.preventDefault()
    if (!editingPurchase) return
    const lines = editingPurchase.lines
      .map((line) => ({ ...line, unitCost: line.unitCost !== '' ? line.unitCost : editingPurchase.sameCost }))
      .filter((line) => Number(line.quantity) > 0)
    if (!lines.length) { setError('Pon cuántas unidades compraste (al menos 1).'); return }
    if (lines.some((line) => line.unitCost === '' || Number(line.unitCost) < 0)) { setError('Pon el costo por unidad de cada compra.'); return }
    const draft = editingPurchase
    await withBusy(async () => {
      const fundToServer = (f: string) => {
        const pid = f.startsWith('socio:') ? Number(f.slice(6)) : undefined
        const fund: 'capital' | 'reinversion' | 'socio' = pid ? 'socio' : f === 'reinversion' ? 'reinversion' : 'capital'
        return { fund, partnerId: pid }
      }
      const parsedLines = lines.map((line) => ({ option: line.option, quantity: Math.round(Number(line.quantity)), unitCost: cents(line.unitCost) }))
      let result: any
      if (preAllocations && preAllocations.length > 1) {
        const allocations = preAllocations.map((a) => ({ ...fundToServer(a.fund), lines: a.lines }))
        result = await recordPurchase({ data: { productId: Number(draft.productId), notes: draft.notes, allocations } })
      } else {
        const { fund, partnerId } = fundToServer(draft.fund)
        result = await recordPurchase({ data: { productId: Number(draft.productId), notes: draft.notes, fund, partnerId, lines: parsedLines } })
      }
      setEditingPurchase(null)
      if (preAllocations && preAllocations.length > 1 && result.fundNames?.length > 1) {
        setNotice(`Listo: compra de ${money(result.total)} repartida entre ${result.fundNames.length} cajas.`)
      } else {
        const paidWith = result.fund === 'reinversion' ? ' con el dinero para reinvertir' : result.fund === 'socio' ? ` con el dinero de ${result.partnerName}` : ''
        setNotice(result.lots > 1 ? `Listo: se registraron ${result.lots} compras (una por opción) por ${money(result.total)}${paidWith}.` : `Listo: compra registrada por ${money(result.total)}${paidWith}.`)
      }
    })
  }

  async function confirmDeletePurchase(purchase: Purchase) {
    const sold = purchase.quantity - purchase.remainingQuantity
    const partnerNames = new Map((data?.partners ?? []).map((partner) => [partner.id, partner.name]))
    const pocket = fundNameFor(lotFund(purchase), partnerNames).replace(/^Dinero/, 'dinero')
    const ok = await confirm(sold > 0
      ? {
          title: `¿Quitar las ${purchase.remainingQuantity} que quedan de este lote?`,
          message: `De este lote ya se vendieron ${sold}. No se puede borrar entero sin descuadrar las Finanzas, así que se quitarán solo las ${purchase.remainingQuantity} que quedan: salen del inventario y ${money(purchase.remainingQuantity * purchase.unitCost)} vuelven al ${pocket}.`,
          confirmLabel: `Quitar las ${purchase.remainingQuantity} que quedan`,
          danger: true,
        }
      : {
          title: '¿Borrar esta compra?',
          message: `Se restan ${purchase.remainingQuantity} unidades del inventario y ${money(purchase.totalCost)} vuelven al ${pocket}.`,
          confirmLabel: 'Borrar compra',
          danger: true,
        })
    if (!ok) return
    await withBusy(async () => {
      const result = await deletePurchase({ data: purchase.id })
      if (result.adjustByHand) setNotice('Compra borrada. Como era una compra sin opción, revisa en «Editar» cuántas quedan de cada opción.')
    }, 'Compra borrada')
  }

  async function handleSplit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!splitDraft) return
    const draft = splitDraft
    await withBusy(async () => {
      await splitPurchase({ data: { id: draft.purchase.id, parts: Object.entries(draft.parts).map(([option, quantity]) => ({ option, quantity: Math.round(Number(quantity || 0)) })) } })
      setSplitDraft(null)
      setNotice('Listo: la compra quedó repartida. Ahora cada opción sale con su propio costo.')
    })
  }

  // ─── Pedidos ───
  function openOrder(order: Order) {
    setError('')
    setEditingOrder({ id: order.id, customerName: order.customerName, email: order.email, phone: order.phone, address: order.address, notes: order.notes, items: order.items.map((item) => ({ ...item, option: item.option ?? optionFromName(item.name) })), discount: order.discount })
  }

  async function handleSaveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingOrder) return
    await withBusy(async () => {
      await updateOrder({ data: {
        id: editingOrder.id,
        customerName: editingOrder.customerName,
        email: editingOrder.email,
        phone: editingOrder.phone,
        address: editingOrder.address,
        notes: editingOrder.notes,
        items: editingOrder.items,
        discount: editingOrder.discount,
      } })
      setEditingOrder(null)
    }, 'Pedido guardado')
  }

  async function changeOrderStatus(order: Order, next: string) {
    const units = order.items.reduce((sum, item) => sum + item.quantity, 0)
    if (next === 'Cancelado') {
      const ok = await confirm({ title: `¿Cancelar el pedido ${order.orderNumber}?`, message: `Sus ${units} unidades vuelven al inventario. Si después lo reactivas, se vuelven a sacar.`, confirmLabel: 'Cancelar pedido', cancelLabel: 'No, dejarlo como está', danger: true })
      if (!ok) return
    }
    if (order.status === 'Cancelado' && next !== 'Cancelado') {
      const ok = await confirm({ title: `¿Reactivar el pedido ${order.orderNumber}?`, message: `Se vuelven a sacar ${units} unidades del inventario.`, confirmLabel: 'Reactivar pedido' })
      if (!ok) return
    }
    await withBusy(() => updateOrderStatus({ data: { id: order.id, status: next, paymentStatus: order.paymentStatus } }), `Pedido ${order.orderNumber}: ${next}`)
  }

  async function changeOrderPayment(order: Order, next: string) {
    await withBusy(() => updateOrderStatus({ data: { id: order.id, status: order.status, paymentStatus: next } }), next === 'Pagado' ? `Pedido ${order.orderNumber} marcado como pagado` : `Pedido ${order.orderNumber}: pago pendiente`)
  }

  async function confirmDeleteOrder(order: Order) {
    const units = order.items.reduce((sum, item) => sum + item.quantity, 0)
    const ok = await confirm({
      title: `¿Enviar el pedido ${order.orderNumber} a la papelera?`,
      message: order.status === 'Cancelado'
        ? 'Lo puedes restaurar desde la Papelera durante 30 días.'
        : `Sus ${units} unidades vuelven al inventario y deja de contar en Finanzas. Si lo restauras desde la Papelera, se vuelven a sacar.`,
      confirmLabel: 'Enviar a la papelera',
    })
    if (ok) await withBusy(() => deleteOrder({ data: order.id }), 'Pedido enviado a la papelera')
  }

  async function handleDownloadInvoice(order: Order) {
    await withBusy(async () => {
      const JsPDF = await loadJsPdf()
      buildInvoiceDoc(JsPDF, order, data?.content.warrantyTerms ?? '').save(`Factura-${order.orderNumber}.pdf`)
    })
  }

  // Compartir la factura (WhatsApp…) va en IMAGEN, con los colores y el logo
  // de la tienda. El PDF queda en «Descargar factura».
  async function handleShareInvoice(order: Order) {
    await withBusy(async () => {
      const blob = await invoiceImage({ ...order, warrantyTerms: data?.content.warrantyTerms ?? '', whatsapp: data?.content.whatsapp ?? '' })
      const file = new File([blob], `Factura-${order.orderNumber}.png`, { type: 'image/png' })
      const nav = navigator as any
      const download = () => {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url; link.download = file.name; link.click()
        setTimeout(() => URL.revokeObjectURL(url), 2000)
      }
      if (nav.canShare && nav.canShare({ files: [file] })) {
        try { await nav.share({ files: [file], title: `Factura ${order.orderNumber}` }) }
        catch (err) { if ((err as Error)?.name !== 'AbortError') download() }
      } else {
        download()
      }
    })
  }

  // ─── Venta por fuera ───
  function openSale(product?: Product) {
    setNotice('')
    setError('')
    setSaleDraft({ customerName: '', phone: '', notes: '', paymentStatus: 'Pagado', lines: [emptySaleLine(product)] })
  }

  function updateSaleLine(index: number, patch: Partial<SaleLine>) {
    setSaleDraft((current) => current && { ...current, lines: current.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)) })
  }

  async function handleSaveSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!saleDraft) return
    await withBusy(async () => {
      const result = await recordManualSale({ data: {
        customerName: saleDraft.customerName,
        phone: saleDraft.phone,
        notes: saleDraft.notes,
        paymentStatus: saleDraft.paymentStatus,
        items: saleDraft.lines.map((line) => ({ productId: Number(line.productId), option: line.option, quantity: Math.round(Number(line.quantity || 0)), price: cents(line.price) })),
      } })
      setSaleDraft(null)
      setNotice(`Venta ${result.orderNumber} registrada por ${money(result.total)}. Ya se descontó del inventario y cuenta en Finanzas.`)
    })
  }

  // ─── Gastos ───
  function openExpense(draft?: ExpenseDraft) {
    setError('')
    setEditingExpense(draft ?? emptyExpenseDraft())
  }

  async function handleSaveExpense(event: FormEvent<HTMLFormElement>, split: ExpenseSplit | null) {
    event.preventDefault()
    if (!editingExpense) return
    if (split && split.short > 0) { setError(`No te alcanza: te faltan ${money(split.short)}. Pon una cantidad que sí tengas.`); return }
    if (split?.blocked) { setError(split.blocked); return }
    const covered = split && split.fromPartner > 0 ? split : null
    await withBusy(async () => {
      if (editingExpense.type === 'socio' && !editingExpense.partnerId) throw new Error('Elige a cuál socio le pagaste.')
      await recordExpense({ data: {
        type: editingExpense.type,
        description: editingExpense.description,
        amount: cents(editingExpense.amount),
        partnerId: editingExpense.type === 'socio' ? Number(editingExpense.partnerId) : covered ? covered.partnerId : undefined,
        partnerAmount: covered ? covered.fromPartner : undefined,
      } })
      setEditingExpense(null)
      if (covered) setNotice(`Listo. Salieron ${money(covered.own)} de lo tuyo y ${money(covered.fromPartner)} de la parte de socios.`)
    }, editingExpense.type === 'socio' ? 'Pago registrado' : 'Gasto registrado')
  }

  async function confirmDeleteExpense(expense: Expense) {
    const ok = await confirm({ title: '¿Borrar este gasto?', message: `«${expense.description}» por ${money(expense.amount)}. Ese dinero vuelve a contar donde estaba.`, confirmLabel: 'Borrar gasto', danger: true })
    if (ok) await withBusy(() => deleteExpense({ data: expense.id }), 'Gasto borrado')
  }

  // ─── Socios ───
  function openPartner(partner?: Partner) {
    setError('')
    setEditingPartner(partner ? { id: partner.id, name: partner.name, capital: toMoneyInput(partner.capital), percent: String(partner.percent), notes: partner.notes } : { name: '', capital: '', percent: '50', notes: '' })
  }

  async function handleSavePartner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingPartner) return
    const draft = editingPartner
    await withBusy(async () => {
      await savePartner({ data: { id: draft.id, name: draft.name, capital: cents(draft.capital), percent: Math.round(Number(draft.percent || 0)), notes: draft.notes } })
      setEditingPartner(null)
      setNotice(draft.id ? `Listo: se guardaron los cambios de ${draft.name.trim()}.` : `Listo: ${draft.name.trim()} ya sale en «Reponer» como otra opción de dinero.`)
    })
  }

  async function confirmRemovePartner(partner: Partner) {
    const ok = await confirm({ title: `¿Quitar a ${partner.name}?`, message: 'Si ya se compró algo con su dinero, sus cuentas se guardan y solo deja de salir en «Reponer».', confirmLabel: 'Quitar socio', danger: true })
    if (!ok) return
    await withBusy(async () => {
      const result = await removePartner({ data: partner.id })
      setNotice(result.archived ? `${partner.name} ya no sale en «Reponer». Sus cuentas se guardan abajo en «Socios quitados».` : `${partner.name} se quitó.`)
    })
  }

  async function handleCapitalizePartnerProfit(partner: Partner, amount: number) {
    const ok = await confirm({ title: `¿Pasar ${money(amount)} de la ganancia de ${partner.name} a su capital?`, message: 'Lo que le toca se suma a lo que invirtió. «Su dinero ahora» no cambia, pero ahora tiene más capital para comprar mercancía.', confirmLabel: 'Pasar a capital' })
    if (!ok) return
    await withBusy(async () => {
      const result = await capitalizePartnerProfitRpc({ data: { partnerId: partner.id, amount } })
      setNotice(`Listo: se pasaron ${money(result.amount)} de la ganancia de ${result.name} a su capital.`)
    })
  }

  // Retiros de antes de la regla: lo que ya usaron de tu parte con el socio
  // («Te toca a ti») se anota para que se reste en Socios.
  async function confirmCoverWithPartner(partner: Partner, amount: number) {
    const ok = await confirm({ title: `¿Restar ${money(amount)} de la parte de socios?`, message: `Es lo que tus retiros ya usaron de esa parte. «Puedes retirar» no cambia y el dinero de ${partner.name} no se toca.`, confirmLabel: 'Restarlo en Socios' })
    if (!ok) return
    await withBusy(async () => {
      const result = await coverWithdrawalsWithPartner({ data: { partnerId: partner.id, amount } })
      setNotice(`Listo. En Socios se restaron ${money(result.covered)} de la parte de socios.`)
    })
  }

  async function handleSaveFinanceSettings(currentReinversion?: number, currentGananciaNegocio?: number) {
    const newPercent = Math.min(100, Math.max(0, Math.round(Number(financeSettings.reinvestPercent || 0))))
    const oldPercent = Number(data?.content.reinvestPercent ?? 70)
    const contentUpdate: Record<string, string> = {
      capitalInicial: String(cents(financeSettings.capitalInicial)),
      reinvestPercent: String(newPercent),
    }
    if (newPercent !== oldPercent && currentReinversion != null && currentGananciaNegocio != null) {
      contentUpdate.reinvestFrozen = String(currentReinversion)
      contentUpdate.reinvestFrozenProfit = String(currentGananciaNegocio)
    }
    await withBusy(() => saveContent({ data: contentUpdate }), 'Configuración guardada')
  }

  // ─── Papelera ───
  const restoreFromTrash = (kind: 'producto' | 'pedido' | 'cliente', id: number) => withBusy(
    () => (kind === 'producto' ? restoreProduct({ data: id }) : kind === 'pedido' ? restoreOrder({ data: id }) : restoreCustomer({ data: id })),
    kind === 'producto' ? 'Producto restaurado' : kind === 'pedido' ? 'Pedido restaurado' : 'Cliente restaurado',
  )

  async function confirmPurge(kind: 'producto' | 'pedido' | 'cliente', id: number, name: string) {
    const ok = await confirm({ title: `¿Eliminar «${name}» para siempre?`, message: 'Se borra definitivamente y no se puede deshacer.', confirmLabel: 'Eliminar para siempre', danger: true })
    if (!ok) return
    await withBusy(
      () => (kind === 'producto' ? purgeProduct({ data: id }) : kind === 'pedido' ? purgeOrder({ data: id }) : purgeCustomer({ data: id })),
      'Eliminado para siempre',
    )
  }

  return {
    authenticated, password, setPassword, data, tab, query, setQuery, error, setError, busy, uploading, uploadingVariant,
    editing, setEditing, editingCustomer, setEditingCustomer, contentDraft, setContentDraft, editingPurchase, setEditingPurchase,
    editingExpense, setEditingExpense, editingPartner, setEditingPartner, editingOrder, setEditingOrder, financeSettings, setFinanceSettings,
    browserVoices, purchaseQuery, setPurchaseQuery, purchaseLimit, setPurchaseLimit, expenseLimit, setExpenseLimit, financeView, setFinanceView,
    catalogFilter, setCatalogFilter, catalogCategory, setCatalogCategory, orderFilter, setOrderFilter,
    productLimit, setProductLimit, orderLimit, setOrderLimit, customerLimit, setCustomerLimit,
    saleDraft, setSaleDraft, lotsProductId, setLotsProductId, splitDraft, setSplitDraft, notice, setNotice,
    handleLogin, handleLogout, retryLoad, withBusy, goTab,
    openProduct, updateOption, confirmRemoveOption, handleSaveProduct, handleImageChange, handleVariantImageChange, confirmDeleteProduct,
    openCustomer, handleSaveCustomer, trashCustomer, handleSaveContent,
    openPurchase, updatePurchaseLine, handleSavePurchase, confirmDeletePurchase, handleSplit,
    openOrder, handleSaveOrder, changeOrderStatus, changeOrderPayment, confirmDeleteOrder, handleDownloadInvoice, handleShareInvoice,
    openSale, updateSaleLine, handleSaveSale,
    openExpense, handleSaveExpense, confirmDeleteExpense,
    openPartner, handleSavePartner, confirmRemovePartner, confirmCoverWithPartner, capitalizePartnerProfit: handleCapitalizePartnerProfit, handleSaveFinanceSettings,
    restoreFromTrash, confirmPurge,
    PAGE,
  }
}

export type PanelState = ReturnType<typeof usePanel>
