// ───────────────────────────────────────────────────────────────────────
// DINERO — cuánto hay en cada caja (negocio, reinvertir, socios) y qué se
// puede retirar. Son funciones puras: mismos datos, mismos números. Las usan
// el panel (para enseñar los saldos) y el servidor (para no dejar gastar más
// de lo que hay), así los dos siempre dicen lo mismo.
// Todo en centavos.
// ───────────────────────────────────────────────────────────────────────

/** De dónde sale el dinero de una compra:
 *   'capital'        dinero del negocio
 *   'reinversion'    dinero de la dueña para reinvertir
 *   'retirar'        dinero de la dueña de «Puedes retirar»
 *   'socio:<id>'     capital de un socio (lo que puso para comprar)
 *   'ganancia:<id>'  ganancia de un socio que todavía no se le ha entregado */
export type Caja = string
/** Cuánto puso una caja. Una compra, un lote o una venta puede tener varias. */
export type Aporte = { fund: Caja; amount: number }
/** Unidades vendidas de un mismo lote y el dinero exacto que las había pagado.
 * `lot`: número del lote; 0 = no había lote detrás; -1 = venta de antes de
 * guardar el lote (solo se sabe de qué caja salió). */
export type Origen = { lot: number; qty: number; parts: Aporte[] }

type LineaVendida = { price: number; quantity: number; cost: number; reinvCost?: number; reinvQty?: number; partnerShares?: Array<{ partnerId: number; qty: number; cost: number }>; sources?: Origen[] }
export type PedidoDinero = { total: number; status: string; paymentStatus: string; reinvestPercent?: number | null; items: LineaVendida[] }
/** `funding`: solo si el lote se pagó con varias cajas. `amount` es lo que puso
 * cada una y `left` lo que de eso sigue en unidades sin vender. */
export type AporteLote = Aporte & { left: number }
export type CompraDinero = { fund: string; partnerId: number | null; totalCost: number; remainingQuantity: number; unitCost: number; funding?: AporteLote[] | null }
export type GastoDinero = { type: string; partnerId: number | null; amount: number; partnerAmount?: number; toCapital?: boolean }
export type SocioDinero = { id: number; name: string; capital: number; percent: number; active: boolean }

const suma = <T>(lista: T[], valor: (item: T) => number) => lista.reduce((total, item) => total + valor(item), 0)

/** RD$1,250, o RD$1,250.40 cuando hay centavos (para avisos de saldos). */
export function pesos(centavos: number) {
  const valor = Math.abs(centavos) / 100
  const decimales = Number.isInteger(valor) ? 0 : 2
  return `${centavos < 0 ? '-' : ''}RD$${valor.toLocaleString('en-US', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}`
}

/** % que se reinvierte tal como está guardado (70 si nunca se configuró). */
export const porcentajeGuardado = (value: string | undefined) => {
  const percent = Math.round(Number(value ?? 70))
  return Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 70
}

/** Caja de un lote que se pagó con una sola. */
export const cajaDelLote = (lote: Pick<CompraDinero, 'fund' | 'partnerId'>): Caja =>
  lote.fund === 'reinversion' || lote.fund === 'retirar' ? lote.fund
    : (lote.fund === 'socio' || lote.fund === 'ganancia') && lote.partnerId ? `${lote.fund}:${lote.partnerId}`
    : 'capital'

/** Lo que puso cada caja en un lote y lo que de eso sigue sin vender. */
export const aportesDelLote = (lote: CompraDinero): AporteLote[] =>
  lote.funding?.length ? lote.funding : [{ fund: cajaDelLote(lote), amount: lote.totalCost, left: lote.remainingQuantity * lote.unitCost }]

/** Número del socio de una caja (0 si no es de un socio). */
export const socioDeCaja = (caja: Caja) => /^(socio|ganancia):\d+$/.test(caja) ? Number(caja.split(':')[1]) : 0

/** Nombre de una caja, para títulos y listas. */
export const nombreCaja = (caja: Caja, socio = 'un socio') =>
  caja === 'reinversion' ? 'Dinero para reinvertir' : caja === 'retirar' ? 'Tu dinero de «Puedes retirar»'
    : caja.startsWith('socio:') ? `Capital de ${socio}` : caja.startsWith('ganancia:') ? `Ganancia de ${socio}` : 'Dinero del negocio'

/** La misma caja dentro de una frase: «el dinero del negocio». */
export const cajaEnFrase = (caja: Caja, socio = 'un socio') =>
  caja === 'reinversion' ? 'el dinero para reinvertir' : caja === 'retirar' ? 'tu dinero de «Puedes retirar»'
    : caja.startsWith('socio:') ? `el capital de ${socio}` : caja.startsWith('ganancia:') ? `la ganancia de ${socio}` : 'el dinero del negocio'

/** Reparte `total` según los pesos, redondeando sobre lo acumulado para que
 * la suma de las partes dé exacto el total (y ninguna parte pase de su peso
 * cuando el total no pasa de la suma de los pesos). */
export function splitByWeight(total: number, weights: number[]): number[] {
  const sum = weights.reduce((acc, weight) => acc + weight, 0)
  let accWeight = 0
  let previous = 0
  return weights.map((weight) => {
    accWeight += weight
    const upTo = sum > 0 ? Math.round((total * accWeight) / sum) : 0
    const part = upTo - previous
    previous = upTo
    return part
  })
}

/** Saca `total` de unos aportes, de cada uno en proporción a lo que tiene, y
 * se lo resta. Los centavos cuadran siempre: al sacarlo todo, quedan en 0. */
export function sacarAportes(aportes: Aporte[], total: number): Aporte[] {
  const montos = splitByWeight(total, aportes.map((aporte) => aporte.amount))
  const sacado = aportes.map((aporte, index) => ({ fund: aporte.fund, amount: montos[index] }))
  aportes.forEach((aporte, index) => { aporte.amount -= montos[index] })
  const conDinero = sacado.filter((aporte) => aporte.amount !== 0)
  return conDinero.length ? conDinero : sacado.slice(0, 1)
}

/** Parte de un retiro personal que salió de tu parte con un socio («Te toca a
 * ti»), porque lo tuyo no alcanzaba. 0 en cualquier otro gasto. */
export function fromPartner(expense: GastoDinero) {
  if (expense.type !== 'personal' || !expense.partnerId) return 0
  return Math.min(expense.amount, Math.max(0, expense.partnerAmount ?? 0))
}

/** Lo que costó una línea de un pedido, exacto. */
export const costoDeLinea = (item: LineaVendida) => item.sources ? suma(item.sources, (origen) => suma(origen.parts, (parte) => parte.amount)) : item.cost * item.quantity

/** De qué cajas salió la mercancía de una línea: lo que costó y qué parte de
 * la venta le corresponde a cada una (en unidades; puede ser media unidad). Si
 * una unidad se pagó con varias cajas, su venta se reparte entre ellas en
 * proporción a lo que puso cada una. Es el ÚNICO sitio donde se decide eso. */
export function cajasDeLinea(item: LineaVendida): Array<{ fund: Caja; units: number; cost: number }> {
  const cajas = new Map<Caja, { fund: Caja; units: number; cost: number }>()
  const sumar = (fund: Caja, units: number, cost: number) => {
    const caja = cajas.get(fund) ?? { fund, units: 0, cost: 0 }
    caja.units += units
    caja.cost += cost
    cajas.set(fund, caja)
  }
  if (item.sources) {
    for (const origen of item.sources) {
      const total = suma(origen.parts, (parte) => parte.amount)
      origen.parts.forEach((parte, index) => sumar(parte.fund, total > 0 ? (origen.qty * parte.amount) / total : index === 0 ? origen.qty : 0, parte.amount))
    }
    return [...cajas.values()]
  }
  // Ventas de antes: `reinvQty`/`reinvCost` dicen cuántas unidades salieron de
  // lotes pagados con el dinero para reinvertir y cuánto costaron; con cada
  // socio, lo mismo en `partnerShares`. El resto es del negocio.
  const reinvQty = Math.min(item.quantity, Math.max(0, item.reinvQty ?? 0))
  if (reinvQty) sumar('reinversion', reinvQty, item.reinvCost ?? 0)
  for (const part of item.partnerShares ?? []) if (part.qty > 0) sumar(`socio:${part.partnerId}`, part.qty, part.cost ?? 0)
  const otras = [...cajas.values()]
  const units = item.quantity - suma(otras, (caja) => caja.units)
  if (units > 0) sumar('capital', units, item.cost * item.quantity - suma(otras, (caja) => caja.cost))
  return [...cajas.values()]
}

/** Lo vendido, lo que costó y lo que salió de cada caja en unos pedidos. El
 * descuento del pedido se reparte en proporción al precio de cada línea. */
function sumarVentas(pedidos: PedidoDinero[], socios: SocioDinero[]) {
  const ingresos = suma(pedidos, (pedido) => pedido.total)
  const costoVentas = suma(pedidos, (pedido) => suma(pedido.items, costoDeLinea))
  const vendidoDe = new Map<Caja, number>()
  const costoDe = new Map<Caja, number>()
  for (const pedido of pedidos) {
    const subtotal = suma(pedido.items, (item) => item.price * item.quantity)
    const share = subtotal > 0 ? pedido.total / subtotal : 0
    for (const item of pedido.items) for (const caja of cajasDeLinea(item)) {
      vendidoDe.set(caja.fund, (vendidoDe.get(caja.fund) ?? 0) + item.price * caja.units * share)
      costoDe.set(caja.fund, (costoDe.get(caja.fund) ?? 0) + caja.cost)
    }
  }
  /** Lo que costó la mercancía ya vendida de una caja: vuelve a esa caja. */
  const recuperado = (caja: Caja) => costoDe.get(caja) ?? 0
  const deSocio = (id: number) => {
    const ventas = Math.round((vendidoDe.get(`socio:${id}`) ?? 0) + (vendidoDe.get(`ganancia:${id}`) ?? 0))
    const costo = recuperado(`socio:${id}`) + recuperado(`ganancia:${id}`)
    return { ventas, recuperado: costo, ganancia: ventas - costo }
  }
  // Lo que compró la dueña con su propio dinero (el de reinvertir o el de
  // «Puedes retirar») gana solo para ella.
  const propiaDe = (caja: Caja) => Math.round(vendidoDe.get(caja) ?? 0) - recuperado(caja)
  const gananciaBruta = ingresos - costoVentas
  const gananciaPropia = propiaDe('reinversion') + propiaDe('retirar')
  const gananciaSocios = suma(socios, (socio) => deSocio(socio.id).ganancia)
  return { ingresos, costoVentas, gananciaBruta, recuperado, gananciaPropia, gananciaSocios, deSocio, gananciaNegocio: gananciaBruta - gananciaPropia - gananciaSocios }
}

/** Todas las cuentas del dinero, a partir de pedidos pagados + compras +
 * gastos registrados. `cost` en cada línea de un pedido es lo que costó esa
 * unidad (sale del lote de compra del que se vendió). */
export function calcularDinero<Pedido extends PedidoDinero, Socio extends SocioDinero>(datos: {
  orders: Pedido[]; purchases: CompraDinero[]; expenses: GastoDinero[]; partners: Socio[]; content: Record<string, string>
}) {
  const { purchases, expenses, partners, content } = datos
  // Un pedido cancelado no cuenta aunque haya quedado marcado "Pagado"
  // (por ejemplo, si se le devolvió el dinero al cliente).
  const paidOrders = datos.orders.filter((order) => order.paymentStatus === 'Pagado' && order.status !== 'Cancelado')
  const ventas = sumarVentas(paidOrders, partners)
  const { ingresos, costoVentas, gananciaBruta, gananciaPropia, gananciaSocios, gananciaNegocio, recuperado } = ventas

  // Lo que ha puesto cada caja en compras.
  const gastadoDe = new Map<Caja, number>()
  const sinVenderDe = new Map<Caja, number>()
  for (const purchase of purchases) for (const aporte of aportesDelLote(purchase)) {
    gastadoDe.set(aporte.fund, (gastadoDe.get(aporte.fund) ?? 0) + aporte.amount)
    sinVenderDe.set(aporte.fund, (sinVenderDe.get(aporte.fund) ?? 0) + aporte.left)
  }
  const gastado = (caja: Caja) => gastadoDe.get(caja) ?? 0

  // Cada socio: lo que costó su mercancía vuelve a su caja y la ganancia se
  // divide: su % para él y el resto para la dueña (directo a «Puedes
  // retirar», sin pasar por el negocio).
  const partnerStats = partners.map((partner) => {
    const suCapital = `socio:${partner.id}`, suGanancia = `ganancia:${partner.id}`
    const { ventas: vendido, recuperado: vuelto, ganancia } = ventas.deSocio(partner.id)
    const parteSocio = Math.round((ganancia * partner.percent) / 100)
    const gastadoCapital = gastado(suCapital), recuperadoCapital = recuperado(suCapital)
    const mercancia = (sinVenderDe.get(suCapital) ?? 0) + (sinVenderDe.get(suGanancia) ?? 0)
    const pagos = expenses.filter((expense) => expense.type === 'socio' && expense.partnerId === partner.id)
    // Lo que ya no se le debe de su ganancia: lo que se le entregó en la mano
    // más lo que se pasó a su capital (eso no salió de su dinero: `capital`
    // subió lo mismo).
    const pagado = suma(pagos, (expense) => expense.amount)
    const pasadoACapital = suma(pagos.filter((expense) => expense.toCapital), (expense) => expense.amount)
    // Su ganancia: lo que le tocó − lo que ya se le entregó − lo que se puso en
    // compras + lo que de eso volvió al vender.
    const enCompras = gastado(suGanancia) - recuperado(suGanancia)
    const ganado = parteSocio - pagado - enCompras
    // Su capital para comprar. Lo que se le entregó por encima de su ganancia
    // (`deMas`) salió de aquí.
    const deMas = Math.max(0, -ganado)
    const capitalSolo = partner.capital - gastadoCapital + recuperadoCapital - deMas
    // Antes las dos cajas eran una sola y hubo compras «con su dinero» que
    // usaron más que su capital: esa parte (`adelantado`) la puso su ganancia y
    // está en mercancía, así que se le debe pero todavía no hay con qué pagarla.
    const leQueda = Math.max(0, ganado)
    const adelantado = Math.min(leQueda, Math.max(0, -capitalSolo))
    const capitalLibre = capitalSolo + adelantado
    const gananciaLibre = leQueda - adelantado
    // Todo su dinero ahora.
    const caja = capitalLibre + gananciaLibre
    // Tu parte de la ganancia con este socio («Te toca a ti») y lo que ya
    // sacaste de ella en retiros donde lo tuyo no alcanzó.
    const parteDuena = ganancia - parteSocio
    const sacado = suma(expenses.filter((expense) => expense.partnerId === partner.id), fromPartner)
    return { partner, ventas: vendido, recuperado: vuelto, ganancia, parteSocio, parteDuena, sacado, restante: parteDuena - sacado, leQueda, enCompras, deMas, adelantado, capitalLibre, gananciaLibre, gastadoCapital, recuperadoCapital, mercancia, pagado, pasadoACapital, entregado: pagado - pasadoACapital, caja }
  })
  const parteDuenaSocios = suma(partnerStats, (stat) => stat.parteDuena)
  const recuperadoSocios = suma(partnerStats, (stat) => stat.recuperado)

  const gastadoReinv = gastado('reinversion'), recuperadoReinv = recuperado('reinversion')
  const gastadoRetirar = gastado('retirar'), recuperadoRetirar = recuperado('retirar')
  const gastadoCapital = gastado('capital')
  const recuperadoCapital = costoVentas - recuperadoReinv - recuperadoRetirar - recuperadoSocios
  const capitalInicial = Number(content.capitalInicial || 0)
  // Los gastos del NEGOCIO salen del capital del negocio (el dinero con
  // que se compra mercancía), no de la ganancia: así la ganancia que se
  // reparte entre reinversión y "Para ti" queda completa. Los gastos
  // PERSONALES sí salen solo de lo que te toca a ti.
  const gastosNegocio = suma(expenses.filter((expense) => expense.type === 'negocio'), (expense) => expense.amount)
  const capitalDisponible = capitalInicial - gastadoCapital + recuperadoCapital - gastosNegocio
  const gastosPersonales = suma(expenses.filter((expense) => expense.type === 'personal'), (expense) => expense.amount)

  // Solo la ganancia del negocio se reparte entre reinversión y «Para ti».
  // Al cambiar el %, los pedidos que ya estaban pagados quedan marcados con
  // el % que tenían (`reinvestPercent` del pedido): lo ya repartido no se
  // mueve, ni siquiera si después se cancela o se corrige uno de ellos.
  const reinvestPercent = porcentajeGuardado(content.reinvestPercent)
  const porPorcentaje = new Map<number, Pedido[]>()
  for (const order of paidOrders) {
    const percent = order.reinvestPercent ?? reinvestPercent
    const grupo = porPorcentaje.get(percent)
    if (grupo) grupo.push(order)
    else porPorcentaje.set(percent, [order])
  }
  const repartos = [...porPorcentaje].map(([percent, orders]) => {
    const ganancia = sumarVentas(orders, partners).gananciaNegocio
    return { percent, ganancia, reinversion: Math.round((ganancia * percent) / 100) }
  }).filter((reparto) => reparto.ganancia !== 0).sort((a, b) => Number(a.percent === reinvestPercent) - Number(b.percent === reinvestPercent) || b.percent - a.percent)
  const reinversion = suma(repartos, (reparto) => reparto.reinversion)
  const paraTi = gananciaNegocio - reinversion
  const dineroReinvertir = reinversion - gastadoReinv + recuperadoReinv
  const disponibleRetirar = paraTi + gananciaPropia + parteDuenaSocios - gastosPersonales - gastadoRetirar + recuperadoRetirar

  /** Lo que hay ahora en una caja. */
  const saldo = (caja: Caja) => {
    if (caja === 'reinversion') return dineroReinvertir
    if (caja === 'retirar') return disponibleRetirar
    if (caja === 'capital') return capitalDisponible
    const stat = partnerStats.find((item) => item.partner.id === socioDeCaja(caja))
    return caja.startsWith('ganancia:') ? stat?.gananciaLibre ?? 0 : stat?.capitalLibre ?? 0
  }

  return {
    paidOrders, ingresos, costoVentas, gananciaBruta, gananciaPropia, gananciaSocios, gananciaNegocio, partnerStats, parteDuenaSocios,
    gastadoReinv, gastadoRetirar, gastadoCapital, recuperadoReinv, recuperadoRetirar, recuperadoCapital, capitalInicial, gastosNegocio, capitalDisponible, gastosPersonales,
    reinvestPercent, repartos, reinversion, paraTi, dineroReinvertir, disponibleRetirar, saldo,
  }
}

// ───────────────────────────────────────────────────────────────────────
// COMPRAS PAGADAS CON VARIAS CAJAS
// ───────────────────────────────────────────────────────────────────────
export type LineaCompra = { option: string; quantity: number; unitCost: number }
export const costoDeLineas = (lines: LineaCompra[]) => suma(lines, (line) => line.quantity * line.unitCost)

/** ¿Cuadra lo que se puso de cada caja con lo que cuesta la compra?
 * `excedidas`: cajas de las que se quiere sacar más de lo que tienen. */
export function revisarPago(total: number, partes: Array<Aporte & { saldo: number }>) {
  const puesto = suma(partes, (parte) => parte.amount)
  return { faltan: Math.max(0, total - puesto), sobran: Math.max(0, puesto - total), excedidas: partes.filter((parte) => parte.amount > 0 && parte.amount > parte.saldo).map((parte) => parte.fund) }
}

/** Lo que pone cada caja en cada línea de la compra: todas llevan la misma
 * mezcla, así ninguna caja recupera su dinero antes que otra. */
export function pagarLineas(lines: LineaCompra[], partes: Aporte[]): Aporte[][] {
  const quedan = partes.filter((parte) => parte.amount > 0).map((parte) => ({ ...parte }))
  const primera = partes[0]?.fund ?? 'capital'
  return lines.map((line) => {
    const costo = line.quantity * line.unitCost
    return costo > 0 ? sacarAportes(quedan, costo) : [{ fund: primera, amount: 0 }]
  })
}
