// Todas las cuentas del panel (listas filtradas, Finanzas, Socios y los datos
// de las gráficas) a partir de lo que devuelve el servidor. Es una función
// pura: mismos datos, mismos números. Las fórmulas de Finanzas y Socios están
// en src/lib/dinero.ts.
import { tracksOptionStock } from '@/lib/variants'
import { calcularDinero, costoDeLineas, repartirCompra } from '@/lib/dinero'
import { byFifo, cents, fundNameFor, linesOfPurchase, lotStatuses, money } from './modelo'
import type {
  AdminData, CatalogFilter, ExpenseDraft, ExpenseSplit, FundChoice, LotStatus, Order, OrderFilter, Product, ProductDraft, Purchase, PurchaseDraft,
} from './modelo'

export type Filtros = {
  query: string
  purchaseQuery: string
  catalogFilter: CatalogFilter
  catalogCategory: string
  orderFilter: OrderFilter
  editing: ProductDraft | null
  editingPurchase: PurchaseDraft | null
  editingExpense: ExpenseDraft | null
  lotsProductId: number | null
}

export type DiaVentas = { fecha: Date; total: number; pedidos: number }
export type MesVentas = { fecha: Date; ventas: number; ganancia: number; pedidos: number }
export type MasVendido = { id: number; nombre: string; unidades: number; total: number }

const claveDia = (fecha: Date) => `${fecha.getFullYear()}-${fecha.getMonth()}-${fecha.getDate()}`
const claveMes = (fecha: Date) => `${fecha.getFullYear()}-${fecha.getMonth()}`

/** Lo vendido (ya pagado) en cada uno de los últimos días, incluido hoy. */
function ventasPorDia(paidOrders: Order[], dias: number): DiaVentas[] {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const lista: DiaVentas[] = []
  const porClave = new Map<string, DiaVentas>()
  for (let atras = dias - 1; atras >= 0; atras -= 1) {
    const fecha = new Date(hoy)
    fecha.setDate(hoy.getDate() - atras)
    const dia = { fecha, total: 0, pedidos: 0 }
    lista.push(dia)
    porClave.set(claveDia(fecha), dia)
  }
  for (const order of paidOrders) {
    const dia = porClave.get(claveDia(new Date(order.createdAt)))
    if (!dia) continue
    dia.total += order.total
    dia.pedidos += 1
  }
  return lista
}

/** Lo vendido y lo ganado (pagado) en cada uno de los últimos meses. La
 * ganancia de un pedido es su total menos lo que costó lo vendido, igual que
 * en Finanzas. */
function ventasPorMes(paidOrders: Order[], meses: number): MesVentas[] {
  const hoy = new Date()
  const lista: MesVentas[] = []
  const porClave = new Map<string, MesVentas>()
  for (let atras = meses - 1; atras >= 0; atras -= 1) {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth() - atras, 1)
    const mes = { fecha, ventas: 0, ganancia: 0, pedidos: 0 }
    lista.push(mes)
    porClave.set(claveMes(fecha), mes)
  }
  for (const order of paidOrders) {
    const mes = porClave.get(claveMes(new Date(order.createdAt)))
    if (!mes) continue
    mes.ventas += order.total
    mes.ganancia += order.total - order.items.reduce((sum, item) => sum + item.cost * item.quantity, 0)
    mes.pedidos += 1
  }
  return lista
}

/** Los productos con más unidades vendidas (pagadas) desde una fecha. */
function masVendidosDesde(paidOrders: Order[], productById: Map<number, Product>, desde: Date, cuantos: number): MasVendido[] {
  const porProducto = new Map<number, MasVendido>()
  for (const order of paidOrders) {
    if (new Date(order.createdAt) < desde) continue
    for (const item of order.items) {
      const fila = porProducto.get(item.id) ?? { id: item.id, nombre: productById.get(item.id)?.name ?? item.name, unidades: 0, total: 0 }
      fila.unidades += item.quantity
      fila.total += item.price * item.quantity
      porProducto.set(item.id, fila)
    }
  }
  return [...porProducto.values()].sort((a, b) => b.unidades - a.unidades || b.total - a.total).slice(0, cuantos)
}

export function derivar(data: AdminData, filtros: Filtros) {
  const { query, purchaseQuery, catalogFilter, catalogCategory, orderFilter, editing, editingPurchase, editingExpense, lotsProductId } = filtros

  const productById = new Map(data.products.map((product) => [product.id, product]))
  const partnerNames = new Map(data.partners.map((partner) => [partner.id, partner.name]))
  const lotsByProduct = new Map<number, Purchase[]>()
  for (const purchase of data.purchases) lotsByProduct.set(purchase.productId, [...(lotsByProduct.get(purchase.productId) ?? []), purchase])
  const statusById = new Map<number, LotStatus>()
  for (const [productId, lots] of lotsByProduct) for (const [id, status] of lotStatuses(lots, productById.get(productId))) statusById.set(id, status)

  const filteredProducts = data.products.filter((product) => `${product.name} ${product.options}`.toLowerCase().includes(query.toLowerCase()))
  // Los pedidos sin pagar (y no cancelados) van siempre arriba y en rojo,
  // para que no se pierdan. Entre ellos, y entre los demás, el orden no cambia.
  const isUnpaid = (order: Order) => order.paymentStatus !== 'Pagado' && order.status !== 'Cancelado'
  const matchesOrderFilter = (order: Order, filter: OrderFilter) =>
    filter === 'todos' ? true
      : filter === 'sinpagar' ? isUnpaid(order)
      : filter === 'pendientes' ? order.status === 'Pendiente'
      : filter === 'proceso' ? ['Confirmado', 'Preparando', 'Enviado'].includes(order.status)
      : filter === 'entregados' ? order.status === 'Entregado'
      : order.status === 'Cancelado'
  const filteredOrders = data.orders
    .filter((order) => `${order.orderNumber} ${order.customerName} ${order.phone}`.toLowerCase().includes(query.toLowerCase()))
    .filter((order) => matchesOrderFilter(order, orderFilter))
    .sort((a, b) => Number(isUnpaid(b)) - Number(isUnpaid(a)))
  const filteredPurchases = data.purchases.filter((purchase) => `${purchase.productName} ${purchase.option} ${purchase.notes} ${purchase.fund === 'reinversion' ? 'reinversión reinversion' : ''} ${purchase.fund === 'socio' ? `socio ${partnerNames.get(purchase.partnerId ?? 0) ?? ''}` : ''}`.toLowerCase().includes(purchaseQuery.toLowerCase()))
  const filteredCustomers = data.customers.filter((customer) => `${customer.name} ${customer.phone} ${customer.email}`.toLowerCase().includes(query.toLowerCase()))
  const pendingOrders = data.orders.filter((order) => order.status === 'Pendiente').length
  const outOfStock = data.products.filter((product) => product.stock === 0).length
  const lowStock = data.products.filter((product) => product.active && product.stock > 0 && product.stock <= 3)
  const porCobrarOrders = data.orders.filter(isUnpaid)
  const porCobrar = porCobrarOrders.reduce((sum, order) => sum + order.total, 0)
  // Unidades en stock que no tienen una compra registrada detrás: al
  // venderse, su costo cuenta como 0 y la ganancia sale inflada.
  const remainingByProduct = new Map<number, number>()
  for (const purchase of data.purchases) remainingByProduct.set(purchase.productId, (remainingByProduct.get(purchase.productId) ?? 0) + (purchase.remainingQuantity ?? 0))
  const uncostedProducts = data.products.filter((product) => product.stock > (remainingByProduct.get(product.id) ?? 0) && product.cost === 0)
  const uncostedIds = new Set(uncostedProducts.map((product) => product.id))
  const matchesCatalogFilter = (product: Product, filter: CatalogFilter) =>
    filter === 'todos' ? true
      : filter === 'agotados' ? product.stock === 0
      : filter === 'bajo' ? product.stock > 0 && product.stock <= 3
      : filter === 'sincosto' ? uncostedIds.has(product.id)
      : filter === 'oferta' ? product.originalPrice > product.price
      : !product.active
  const catalogProducts = filteredProducts.filter((product) => matchesCatalogFilter(product, catalogFilter) && (!catalogCategory || product.category === catalogCategory))
  const trashTotal = data.trash.products.length + data.trash.orders.length + data.trash.customers.length + data.trash.images.length

  // Finanzas: las cuentas del dinero están en src/lib/dinero.ts, porque el
  // servidor usa las mismas para no dejar gastar más de lo que hay.
  const dinero = calcularDinero(data)
  const { paidOrders, partnerStats, reinvestPercent, repartos, disponibleRetirar, saldo } = dinero
  // De tus retiros, lo que salió de tu parte con los socios («Te toca a ti»).
  const sacadoSocios = partnerStats.reduce((sum, stat) => sum + stat.sacado, 0)
  // Socios con los que Yeilin tiene parte de ganancia (para decir «parte de socios»).
  const sociosConParte = partnerStats.filter((stat) => stat.parteDuena !== 0 || stat.sacado !== 0)
  const deCualSocio = (name: string) => (sociosConParte.length > 1 ? ` (${name})` : '')
  // Si el % cambió, la ganancia de antes sigue repartida con el que tenía: los
  // textos lo dicen por partes («70% de RD$1,000 y 50% de RD$300»).
  const cambioPorcentaje = repartos.some((reparto) => reparto.percent !== reinvestPercent)
  const enPalabras = (percentOf: (percent: number) => number) => cambioPorcentaje
    ? repartos.map((reparto) => `${percentOf(reparto.percent)}% de ${money(reparto.ganancia)}`).join(' y ')
    : `${percentOf(reinvestPercent)}% de la ganancia del negocio`
  const textoReinvertir = enPalabras((percent) => percent)
  const textoParaTi = enPalabras((percent) => 100 - percent)
  const activePartners = partnerStats.filter((stat) => stat.partner.active)
  // «Puedes retirar» = lo tuyo + tu parte con los socios («Te toca a ti»).
  // Regla acordada con Yeilin para sus retiros: primero sale de lo tuyo; solo
  // lo que no alcance sale de tu parte con un socio (y se resta en Socios).
  // Si pide más de lo que hay en «Puedes retirar», no se deja guardar y se le
  // dice cuánto falta. El dinero del socio nunca se toca.
  const parteSociosQueda = partnerStats.reduce((sum, stat) => sum + Math.max(0, stat.restante), 0)
  const loTuyo = disponibleRetirar - parteSociosQueda
  const partnersWithShare = partnerStats.filter((stat) => stat.restante > 0).sort((a, b) => b.restante - a.restante)
  const expenseSplit: ExpenseSplit | null = (() => {
    if (!editingExpense || editingExpense.type !== 'personal') return null
    const amount = cents(editingExpense.amount)
    if (amount <= 0) return null
    const partner = partnersWithShare.find((stat) => String(stat.partner.id) === editingExpense.partnerId) ?? partnersWithShare[0]
    const own = Math.min(amount, Math.max(0, loTuyo))
    const short = Math.max(0, amount - disponibleRetirar)
    const fromPartnerShare = short > 0 ? 0 : amount - own
    const partnerLeft = (partner?.restante ?? 0) - fromPartnerShare
    // Con varios socios, un retiro solo puede tomar de la parte de uno.
    const blocked = fromPartnerShare > 0 && partnerLeft < 0 ? `De la parte de socios (${partner?.partner.name ?? 'un socio'}) solo quedan ${money(partner?.restante ?? 0)}. Saca menos o haz dos retiros.` : ''
    return { own, fromPartner: fromPartnerShare, short, total: disponibleRetirar, partnerId: partner?.partner.id ?? 0, partnerName: partner?.partner.name ?? '', partnerLeft, blocked }
  })()
  // Retiros de antes de esta regla: ya usaron parte de «Te toca a ti» (lo tuyo
  // quedó en negativo) pero en Socios no se restó. Un botón lo anota.
  const sinAnotar = loTuyo < 0 ? -loTuyo : 0
  const coverPartner = partnersWithShare[0]
  const fundBalance = saldo
  const fundName = (fund: FundChoice) => fundNameFor(fund, partnerNames)
  const inventoryValue = data.purchases.reduce((sum, purchase) => sum + purchase.remainingQuantity * purchase.unitCost, 0)

  // ─── Datos para los formularios abiertos ───
  const purchaseProduct = editingPurchase ? productById.get(Number(editingPurchase.productId)) : undefined
  const purchaseTracking = purchaseProduct ? tracksOptionStock(purchaseProduct) : false
  const purchaseLines = editingPurchase ? linesOfPurchase(editingPurchase) : []
  const purchaseTotal = costoDeLineas(purchaseLines)
  // Con qué cajas se paga: la elegida primero y, si no alcanza, las marcadas
  // en «Completar con». Es lo mismo que se manda a guardar.
  const purchaseFunds = editingPurchase
    ? [editingPurchase.fund, ...editingPurchase.extraFunds.filter((fund) => fund !== editingPurchase.fund && saldo(fund) > 0)].map((fund) => ({ fund, saldo: saldo(fund) }))
    : []
  const purchasePlan = repartirCompra(purchaseLines, purchaseFunds)
  // Lo que falta sumando las cajas elegidas (0 si el dinero alcanza).
  const purchaseShort = Math.max(0, purchaseTotal - purchaseFunds.reduce((sum, fund) => sum + Math.max(0, fund.saldo), 0))
  const lotsProduct = lotsProductId ? productById.get(lotsProductId) : undefined
  const lotsOfProduct = lotsProduct ? [...(lotsByProduct.get(lotsProduct.id) ?? [])].sort(byFifo) : []
  const editingSum = editing ? editing.options.reduce((sum, option) => sum + Math.max(0, Math.round(Number(option.stock || 0))), 0) : 0
  const editingOriginal = editing?.id ? productById.get(editing.id) : undefined

  // ─── Datos de las gráficas (solo pedidos pagados y no cancelados, como Finanzas) ───
  const ventasDiarias = ventasPorDia(paidOrders, 30)
  const ventasMensuales = ventasPorMes(paidOrders, 6)
  const masVendidos = masVendidosDesde(paidOrders, productById, ventasDiarias[0].fecha, 5)

  return {
    productById, partnerNames, lotsByProduct, statusById,
    isUnpaid, matchesOrderFilter, filteredOrders, filteredPurchases, filteredCustomers,
    pendingOrders, outOfStock, lowStock, porCobrarOrders, porCobrar,
    uncostedProducts, uncostedIds, matchesCatalogFilter, catalogProducts, trashTotal,
    ...dinero, sacadoSocios, sociosConParte, deCualSocio, cambioPorcentaje, textoReinvertir, textoParaTi,
    activePartners, parteSociosQueda, loTuyo, partnersWithShare, expenseSplit, sinAnotar, coverPartner, fundBalance, fundName, inventoryValue,
    purchaseProduct, purchaseTracking, purchaseLines, purchaseTotal, purchasePlan, purchaseShort, lotsProduct, lotsOfProduct, editingSum, editingOriginal,
    ventasDiarias, ventasMensuales, masVendidos,
  }
}

export type Cuentas = ReturnType<typeof derivar>
export type PartnerStat = Cuentas['partnerStats'][number]
