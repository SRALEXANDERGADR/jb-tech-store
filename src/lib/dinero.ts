// ───────────────────────────────────────────────────────────────────────
// DINERO — cuánto hay en cada caja (negocio, reinvertir, socios) y qué se
// puede retirar. Son funciones puras: mismos datos, mismos números. Las usan
// el panel (para enseñar los saldos) y el servidor (para no dejar gastar más
// de lo que hay), así los dos siempre dicen lo mismo.
// Todo en centavos.
// ───────────────────────────────────────────────────────────────────────

/** Una caja: 'capital' (dinero del negocio), 'reinversion' o 'socio:<id>'. */
export type Caja = string

type LineaVendida = { price: number; quantity: number; cost: number; reinvCost?: number; reinvQty?: number; partnerShares?: Array<{ partnerId: number; qty: number; cost: number }> }
export type PedidoDinero = { total: number; status: string; paymentStatus: string; reinvestPercent?: number | null; items: LineaVendida[] }
export type CompraDinero = { fund: string; partnerId: number | null; totalCost: number; remainingQuantity: number; unitCost: number }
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

/** Caja con la que se pagó un lote de compra. */
export const cajaDelLote = (lote: Pick<CompraDinero, 'fund' | 'partnerId'>): Caja =>
  lote.fund === 'reinversion' ? 'reinversion' : lote.fund === 'socio' && lote.partnerId ? `socio:${lote.partnerId}` : 'capital'

/** Parte de un retiro personal que salió de tu parte con un socio («Te toca a
 * ti»), porque lo tuyo no alcanzaba. 0 en cualquier otro gasto. */
export function fromPartner(expense: GastoDinero) {
  if (expense.type !== 'personal' || !expense.partnerId) return 0
  return Math.min(expense.amount, Math.max(0, expense.partnerAmount ?? 0))
}

/** Lo vendido, lo que costó y lo que salió de cada caja en unos pedidos.
 * `reinvQty`/`reinvCost` de cada línea dicen cuántas unidades salieron de
 * lotes pagados con el dinero para reinvertir y cuánto costaron; con cada
 * socio, lo mismo en `partnerShares`. El descuento del pedido se reparte en
 * proporción al precio de cada línea. */
function sumarVentas(pedidos: PedidoDinero[], socios: SocioDinero[]) {
  const ingresos = suma(pedidos, (pedido) => pedido.total)
  const costoVentas = suma(pedidos, (pedido) => suma(pedido.items, (item) => item.cost * item.quantity))
  let ventasReinvExacto = 0
  let recuperadoReinv = 0
  const ventasSocio = new Map<number, number>()
  const recuperadoSocio = new Map<number, number>()
  for (const pedido of pedidos) {
    const subtotal = suma(pedido.items, (item) => item.price * item.quantity)
    const share = subtotal > 0 ? pedido.total / subtotal : 0
    for (const item of pedido.items) {
      const reinvQty = Math.min(item.quantity, Math.max(0, item.reinvQty ?? 0))
      if (reinvQty) {
        ventasReinvExacto += item.price * reinvQty * share
        recuperadoReinv += item.reinvCost ?? 0
      }
      for (const part of item.partnerShares ?? []) {
        if (!(part.qty > 0)) continue
        ventasSocio.set(part.partnerId, (ventasSocio.get(part.partnerId) ?? 0) + item.price * part.qty * share)
        recuperadoSocio.set(part.partnerId, (recuperadoSocio.get(part.partnerId) ?? 0) + (part.cost ?? 0))
      }
    }
  }
  const deSocio = (id: number) => {
    const ventas = Math.round(ventasSocio.get(id) ?? 0)
    const recuperado = recuperadoSocio.get(id) ?? 0
    return { ventas, recuperado, ganancia: ventas - recuperado }
  }
  const gananciaBruta = ingresos - costoVentas
  const gananciaPropia = Math.round(ventasReinvExacto) - recuperadoReinv
  const gananciaSocios = suma(socios, (socio) => deSocio(socio.id).ganancia)
  return { ingresos, costoVentas, gananciaBruta, recuperadoReinv, gananciaPropia, gananciaSocios, deSocio, gananciaNegocio: gananciaBruta - gananciaPropia - gananciaSocios }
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
  const { ingresos, costoVentas, gananciaBruta, gananciaPropia, gananciaSocios, gananciaNegocio, recuperadoReinv } = ventas

  // Cada socio: lo que costó su mercancía vuelve a su caja y la ganancia se
  // divide: su % para él y el resto para la dueña (directo a «Puedes
  // retirar», sin pasar por el negocio).
  const partnerStats = partners.map((partner) => {
    const { ventas: vendido, recuperado, ganancia } = ventas.deSocio(partner.id)
    const parteSocio = Math.round((ganancia * partner.percent) / 100)
    const lots = purchases.filter((purchase) => cajaDelLote(purchase) === `socio:${partner.id}`)
    const gastado = suma(lots, (purchase) => purchase.totalCost)
    const mercancia = suma(lots, (purchase) => purchase.remainingQuantity * purchase.unitCost)
    const pagos = expenses.filter((expense) => expense.type === 'socio' && expense.partnerId === partner.id)
    // Lo que ya no se le debe de su ganancia: lo que se le entregó en la mano
    // más lo que se pasó a su capital (eso no salió de su caja: `capital`
    // subió lo mismo).
    const pagado = suma(pagos, (expense) => expense.amount)
    const pasadoACapital = suma(pagos.filter((expense) => expense.toCapital), (expense) => expense.amount)
    // Caja del socio: lo que invirtió − lo que se compró con eso + lo que
    // vuelve al vender + su parte de la ganancia − lo que ya se le entregó.
    const caja = partner.capital - gastado + recuperado + parteSocio - pagado
    // Tu parte de la ganancia con este socio («Te toca a ti») y lo que ya
    // sacaste de ella en retiros donde lo tuyo no alcanzó.
    const parteDuena = ganancia - parteSocio
    const sacado = suma(expenses.filter((expense) => expense.partnerId === partner.id), fromPartner)
    return { partner, ventas: vendido, recuperado, ganancia, parteSocio, parteDuena, sacado, restante: parteDuena - sacado, leQueda: Math.max(0, parteSocio - pagado), gastado, mercancia, pagado, pasadoACapital, entregado: pagado - pasadoACapital, caja, used: lots.length > 0 || pagado > 0 || sacado > 0 }
  })
  const parteDuenaSocios = suma(partnerStats, (stat) => stat.parteDuena)
  const recuperadoSocios = suma(partnerStats, (stat) => stat.recuperado)

  const gastadoReinv = suma(purchases.filter((purchase) => purchase.fund === 'reinversion'), (purchase) => purchase.totalCost)
  const gastadoCapital = suma(purchases.filter((purchase) => cajaDelLote(purchase) === 'capital'), (purchase) => purchase.totalCost)
  const recuperadoCapital = costoVentas - recuperadoReinv - recuperadoSocios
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
  const disponibleRetirar = paraTi + gananciaPropia + parteDuenaSocios - gastosPersonales

  /** Lo que hay ahora en una caja. */
  const saldo = (caja: Caja) => caja === 'reinversion' ? dineroReinvertir
    : caja.startsWith('socio:') ? partnerStats.find((stat) => `socio:${stat.partner.id}` === caja)?.caja ?? 0
    : capitalDisponible

  return {
    paidOrders, ingresos, costoVentas, gananciaBruta, gananciaPropia, gananciaSocios, gananciaNegocio, partnerStats, parteDuenaSocios,
    gastadoReinv, gastadoCapital, recuperadoReinv, recuperadoCapital, capitalInicial, gastosNegocio, capitalDisponible, gastosPersonales,
    reinvestPercent, repartos, reinversion, paraTi, dineroReinvertir, disponibleRetirar, saldo,
  }
}

// ───────────────────────────────────────────────────────────────────────
// COMPRAS PAGADAS CON VARIAS CAJAS
// ───────────────────────────────────────────────────────────────────────
export type LineaCompra = { option: string; quantity: number; unitCost: number }
/** Lo que paga una caja: sus unidades quedan como lotes de esa caja. */
export type ParteCompra = { fund: Caja; lines: LineaCompra[] }

export const costoDeLineas = (lines: LineaCompra[]) => suma(lines, (line) => line.quantity * line.unitCost)
export const unidadesDeLineas = (lines: LineaCompra[]) => suma(lines, (line) => line.quantity)

// Tope de combinaciones que se prueban: sobra para compras normales y evita
// que un formulario enorme deje pegado el teléfono.
const MAX_PRUEBAS = 20000

/** Reparte una compra entre varias cajas, en el orden elegido: la primera
 * paga todo lo que pueda y las demás completan. Cada unidad se paga entera
 * con una sola caja (es lo que permite que, al venderla, su costo vuelva a
 * la caja correcta). Si no se puede cubrir todo, `faltan` dice cuántas
 * unidades quedan sin pagar. */
export function repartirCompra(lines: LineaCompra[], cajas: Array<{ fund: Caja; saldo: number }>): { partes: ParteCompra[]; faltan: number } {
  // Lo más caro primero: es lo más difícil de acomodar.
  const pagadas = lines.map((line, index) => ({ ...line, index })).filter((line) => line.unitCost > 0 && line.quantity > 0).sort((a, b) => b.unitCost - a.unitCost)
  const saldos = cajas.map((caja) => Math.max(0, caja.saldo))
  const cuantas = pagadas.map(() => cajas.map(() => 0))
  let pruebas = 0
  let mejor: { faltan: number; cuantas: number[][] } | null = null

  // Prueba a cubrir la línea `i` desde la caja `c`; `left` es lo que falta de
  // esa línea. Devuelve true en cuanto encuentra cómo pagarlo todo.
  const probar = (i: number, c: number, left: number, faltan: number): boolean => {
    pruebas += 1
    if (i === pagadas.length) {
      if (!mejor || faltan < mejor.faltan) mejor = { faltan, cuantas: cuantas.map((fila) => [...fila]) }
      return faltan === 0
    }
    const siguiente = (sinPagar: number) => probar(i + 1, 0, pagadas[i + 1]?.quantity ?? 0, faltan + sinPagar)
    if (left === 0 || c === cajas.length) return siguiente(left)
    const { unitCost } = pagadas[i]
    for (let n = Math.min(left, Math.floor(saldos[c] / unitCost)); n >= 0; n -= 1) {
      cuantas[i][c] = n
      saldos[c] -= n * unitCost
      const listo = probar(i, c + 1, left - n, faltan)
      saldos[c] += n * unitCost
      cuantas[i][c] = 0
      if (listo) return true
      if (pruebas > MAX_PRUEBAS) return false
    }
    return false
  }
  probar(0, 0, pagadas[0]?.quantity ?? 0, 0)

  const { faltan, cuantas: reparto } = mejor as unknown as { faltan: number; cuantas: number[][] }
  const partes = cajas.map((caja, c) => ({
    fund: caja.fund,
    // En el mismo orden en que se escribieron. Lo que salió gratis no gasta
    // dinero de nadie: va con la caja elegida primero.
    lines: lines.flatMap((line, index) => {
      const pagada = pagadas.findIndex((item) => item.index === index)
      const quantity = pagada >= 0 ? reparto[pagada][c] : c === 0 && line.unitCost <= 0 ? line.quantity : 0
      return quantity > 0 ? [{ option: line.option, quantity, unitCost: line.unitCost }] : []
    }),
  })).filter((parte) => parte.lines.length > 0)
  return { partes, faltan }
}

/** ¿Las partes suman exactamente lo que se compró, línea por línea? */
export function partesCompletas(lines: LineaCompra[], partes: ParteCompra[]) {
  const cuenta = new Map<string, number>()
  const sumar = (line: LineaCompra, signo: number) => {
    const clave = `${line.unitCost}|${line.option}`
    cuenta.set(clave, (cuenta.get(clave) ?? 0) + signo * line.quantity)
  }
  for (const line of lines) sumar(line, 1)
  for (const parte of partes) for (const line of parte.lines) sumar(line, -1)
  return [...cuenta.values()].every((value) => value === 0)
}
