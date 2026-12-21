// Todas las cuentas del panel (listas filtradas, Finanzas, Socios y los datos
// de las gráficas) a partir de lo que devuelve el servidor. Es una función
// pura: mismos datos, mismos números. Las fórmulas de Finanzas y Socios son
// las de siempre; aquí solo cambió de lugar el código.
import { tracksOptionStock } from '@/lib/variants'
import { byFifo, cents, fromPartner, fundNameFor, lotFund, lotStatuses, money } from './modelo'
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

  // Finanzas: todo se calcula a partir de pedidos pagados + compras +
  // gastos registrados. `cost` en cada línea de un pedido es lo que costó
  // esa unidad (sale del lote de compra del que se vendió).
  // Un pedido cancelado no cuenta aunque haya quedado marcado "Pagado"
  // (por ejemplo, si se le devolvió el dinero al cliente).
  const paidOrders = data.orders.filter((order) => order.paymentStatus === 'Pagado' && order.status !== 'Cancelado')
  const ingresos = paidOrders.reduce((sum, order) => sum + order.total, 0)
  const costoVentas = paidOrders.reduce((sum, order) => sum + order.items.reduce((s, item) => s + item.cost * item.quantity, 0), 0)
  const gananciaBruta = ingresos - costoVentas
  // El «Dinero para reinvertir» es de la dueña, como su cartera: si compra
  // mercancía con él, al venderla lo que costó vuelve a esa caja y lo que se
  // ganó es 100% suyo (no se reparte). `reinvQty`/`reinvCost` de cada línea
  // dicen cuántas unidades salieron de esos lotes y cuánto costaron. El
  // descuento del pedido se reparte en proporción al precio de cada línea.
  // Lo mismo con cada socio (`partnerShares`): lo que costó vuelve a la caja
  // del socio y la ganancia se divide: su % para él y el resto para la dueña
  // (directo a «Puedes retirar», sin pasar por el negocio).
  let ventasReinvExacto = 0
  let recuperadoReinv = 0
  const ventasSocioExacto = new Map<number, number>()
  const recuperadoSocio = new Map<number, number>()
  for (const order of paidOrders) {
    const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
    const share = subtotal > 0 ? order.total / subtotal : 0
    for (const item of order.items) {
      const reinvQty = Math.min(item.quantity, Math.max(0, item.reinvQty ?? 0))
      if (reinvQty) {
        ventasReinvExacto += item.price * reinvQty * share
        recuperadoReinv += item.reinvCost ?? 0
      }
      for (const part of item.partnerShares ?? []) {
        if (!(part.qty > 0)) continue
        ventasSocioExacto.set(part.partnerId, (ventasSocioExacto.get(part.partnerId) ?? 0) + item.price * part.qty * share)
        recuperadoSocio.set(part.partnerId, (recuperadoSocio.get(part.partnerId) ?? 0) + (part.cost ?? 0))
      }
    }
  }
  const ventasReinv = Math.round(ventasReinvExacto)
  const gananciaPropia = ventasReinv - recuperadoReinv
  const partnerStats = data.partners.map((partner) => {
    const ventas = Math.round(ventasSocioExacto.get(partner.id) ?? 0)
    const recuperado = recuperadoSocio.get(partner.id) ?? 0
    const ganancia = ventas - recuperado
    const parteSocio = Math.round((ganancia * partner.percent) / 100)
    const lots = data.purchases.filter((purchase) => purchase.fund === 'socio' && purchase.partnerId === partner.id)
    const gastado = lots.reduce((sum, purchase) => sum + purchase.totalCost, 0)
    const mercancia = lots.reduce((sum, purchase) => sum + purchase.remainingQuantity * purchase.unitCost, 0)
    const pagado = data.expenses.filter((expense) => expense.type === 'socio' && expense.partnerId === partner.id).reduce((sum, expense) => sum + expense.amount, 0)
    // Caja del socio: lo que invirtió − lo que se compró con eso + lo que
    // vuelve al vender + su parte de la ganancia − lo que ya se le entregó.
    const caja = partner.capital - gastado + recuperado + parteSocio - pagado
    // Tu parte de la ganancia con este socio («Te toca a ti») y lo que ya
    // sacaste de ella en retiros donde lo tuyo no alcanzó.
    const parteDuena = ganancia - parteSocio
    const sacado = data.expenses.filter((expense) => expense.partnerId === partner.id).reduce((sum, expense) => sum + fromPartner(expense), 0)
    return { partner, ventas, recuperado, ganancia, parteSocio, parteDuena, sacado, restante: parteDuena - sacado, leQueda: Math.max(0, parteSocio - pagado), gastado, mercancia, pagado, caja, used: lots.length > 0 || pagado > 0 || sacado > 0 }
  })
  const gananciaSocios = partnerStats.reduce((sum, stat) => sum + stat.ganancia, 0)
  const parteDuenaSocios = partnerStats.reduce((sum, stat) => sum + stat.parteDuena, 0)
  const recuperadoSocios = partnerStats.reduce((sum, stat) => sum + stat.recuperado, 0)
  const gananciaNegocio = gananciaBruta - gananciaPropia - gananciaSocios
  const gastadoReinv = data.purchases.filter((purchase) => purchase.fund === 'reinversion').reduce((sum, purchase) => sum + purchase.totalCost, 0)
  const gastadoCapital = data.purchases.filter((purchase) => lotFund(purchase) === 'capital').reduce((sum, purchase) => sum + purchase.totalCost, 0)
  const recuperadoCapital = costoVentas - recuperadoReinv - recuperadoSocios
  const capitalInicial = Number(data.content.capitalInicial || 0)
  // Los gastos del NEGOCIO salen del capital del negocio (el dinero con
  // que se compra mercancía), no de la ganancia: así la ganancia que se
  // reparte entre reinversión y "Para ti" queda completa. Los gastos
  // PERSONALES sí salen solo de lo que te toca a ti.
  const gastosNegocio = data.expenses.filter((expense) => expense.type === 'negocio').reduce((sum, expense) => sum + expense.amount, 0)
  const capitalDisponible = capitalInicial - gastadoCapital + recuperadoCapital - gastosNegocio
  const gastosPersonales = data.expenses.filter((expense) => expense.type === 'personal').reduce((sum, expense) => sum + expense.amount, 0)
  // De tus retiros, lo que salió de tu parte con los socios («Te toca a ti»).
  const sacadoSocios = partnerStats.reduce((sum, stat) => sum + stat.sacado, 0)
  // Socios con los que Yeilin tiene parte de ganancia (para decir «parte de socios»).
  const sociosConParte = partnerStats.filter((stat) => stat.parteDuena !== 0 || stat.sacado !== 0)
  const deCualSocio = (name: string) => (sociosConParte.length > 1 ? ` (${name})` : '')
  const reinvestPercent = Number(data.content.reinvestPercent ?? 70)
  // Con marca de agua: si se cambió el %, la ganancia de antes se reparte
  // con el % anterior (congelado) y solo la nueva con el % actual.
  const reinvestFrozen = Number(data.content.reinvestFrozen ?? 0)
  const reinvestFrozenProfit = Number(data.content.reinvestFrozenProfit ?? 0)
  const gananciaNueva = gananciaNegocio - reinvestFrozenProfit
  const reinversion = reinvestFrozen + Math.round((gananciaNueva * reinvestPercent) / 100)
  const paraTi = gananciaNegocio - reinversion
  const dineroReinvertir = reinversion - gastadoReinv + recuperadoReinv
  const disponibleRetirar = paraTi + gananciaPropia + parteDuenaSocios - gastosPersonales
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
  const fundBalance = (fund: FundChoice) => fund === 'reinversion' ? dineroReinvertir
    : fund.startsWith('socio:') ? partnerStats.find((stat) => `socio:${stat.partner.id}` === fund)?.caja ?? 0
    : capitalDisponible
  const fundName = (fund: FundChoice) => fundNameFor(fund, partnerNames)
  const inventoryValue = data.purchases.reduce((sum, purchase) => sum + purchase.remainingQuantity * purchase.unitCost, 0)

  // ─── Datos para los formularios abiertos ───
  const purchaseProduct = editingPurchase ? productById.get(Number(editingPurchase.productId)) : undefined
  const purchaseTracking = purchaseProduct ? tracksOptionStock(purchaseProduct) : false
  const purchaseTotal = editingPurchase
    ? editingPurchase.lines.reduce((sum, line) => sum + Math.round(Number(line.quantity || 0)) * cents(line.unitCost !== '' ? line.unitCost : editingPurchase.sameCost), 0)
    : 0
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
    paidOrders, ingresos, costoVentas, gananciaBruta, gananciaPropia, partnerStats, gananciaSocios, parteDuenaSocios,
    gananciaNegocio, gastadoReinv, gastadoCapital, recuperadoReinv, recuperadoCapital, capitalInicial, gastosNegocio, capitalDisponible,
    gastosPersonales, sacadoSocios, sociosConParte, deCualSocio, reinvestPercent, reinversion, paraTi, dineroReinvertir, disponibleRetirar,
    activePartners, parteSociosQueda, loTuyo, partnersWithShare, expenseSplit, sinAnotar, coverPartner, fundBalance, fundName, inventoryValue,
    purchaseProduct, purchaseTracking, purchaseTotal, lotsProduct, lotsOfProduct, editingSum, editingOriginal,
    ventasDiarias, ventasMensuales, masVendidos,
  }
}

export type Cuentas = ReturnType<typeof derivar>
export type PartnerStat = Cuentas['partnerStats'][number]
