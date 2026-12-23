// Pedidos: los que no están pagados van arriba, con borde rojo y cuánto deben.
import { Download, MapPin, Pencil, ReceiptText, Share2, ShoppingCart, Trash2 } from 'lucide-react'
import type { Ctx } from './contexto'
import { cajaEnFrase, cajasDeLinea, socioDeCaja } from '@/lib/dinero'
import { ORDER_FILTERS, ORDER_STATUSES, PAYMENT_STATUSES, dateFmt, enLista, money, statusTone } from './modelo'
import type { OrderItem } from './modelo'
import { Accion, Aviso, Buscador, Contacto, Encabezado, Vacio, VerMas } from './piezas'

export function Pedidos({ ctx }: { ctx: Ctx }) {
  const {
    data, query, setQuery, orderFilter, setOrderFilter, filteredOrders, matchesOrderFilter, isUnpaid, porCobrar, porCobrarOrders, partnerNames, busy,
    orderLimit, setOrderLimit, PAGE, openSale, openOrder, changeOrderStatus, changeOrderPayment, confirmDeleteOrder, handleDownloadInvoice, handleShareInvoice,
  } = ctx
  const visibles = filteredOrders.slice(0, orderLimit)
  const filtrando = Boolean(query || orderFilter !== 'todos')

  /** De dónde salió el dinero de la mercancía de esa línea (si no fue del negocio). */
  const origen = (item: OrderItem) => {
    if (item.sources) {
      const cajas = cajasDeLinea(item)
      const nombre = (fund: string) => cajaEnFrase(fund, partnerNames.get(socioDeCaja(fund)))
      if (cajas.length === 1) return cajas[0].fund === 'capital' ? '' : ` · con ${nombre(cajas[0].fund)}`
      return ` · ${enLista(cajas.map((caja) => `${money(caja.cost)} de ${nombre(caja.fund)}`)).replace(/ de el /g, ' del ')}`
    }
    const reinv = (item.reinvQty ?? 0) > 0 ? (item.reinvQty === item.quantity ? ' · con el dinero para reinvertir' : ` · ${item.reinvQty} de ${item.quantity} con el dinero para reinvertir`) : ''
    const socios = (item.partnerShares ?? []).map((part) => part.qty === item.quantity ? ` · con el dinero de ${partnerNames.get(part.partnerId) ?? 'un socio'}` : ` · ${part.qty} de ${item.quantity} con el dinero de ${partnerNames.get(part.partnerId) ?? 'un socio'}`).join('')
    return reinv + socios
  }

  return (
    <>
      <Encabezado title="Pedidos" subtitle="Anota también lo que vendas en persona o por WhatsApp.">
        <button type="button" className="btn btn-primary" onClick={() => openSale()}><ShoppingCart size={18} aria-hidden="true" />Registrar venta</button>
      </Encabezado>

      {porCobrar > 0 && (
        <Aviso tone="danger">
          <strong>Te deben {money(porCobrar)}</strong> de {porCobrarOrders.length === 1 ? '1 pedido sin pagar' : `${porCobrarOrders.length} pedidos sin pagar`}. Salen primero. Cuando cobres uno, márcalo «Pagado».
        </Aviso>
      )}

      <div className="adm-toolbar">
        <Buscador value={query} onChange={(next) => { setQuery(next); setOrderLimit(PAGE.orders) }} placeholder="Número, cliente o teléfono…" label="Buscar pedido por número, cliente o teléfono" />
      </div>
      <div className="adm-chips" role="group" aria-label="Filtrar pedidos">
        {ORDER_FILTERS.map((filter) => {
          const count = data.orders.filter((order) => matchesOrderFilter(order, filter.id)).length
          return <button type="button" key={filter.id} className={`chip ${filter.id === 'sinpagar' && count > 0 ? 'adm-chip-danger' : ''}`} aria-pressed={orderFilter === filter.id} onClick={() => { setOrderFilter(filter.id); setOrderLimit(PAGE.orders) }}>{filter.label} <small>{count}</small></button>
        })}
      </div>

      {!filteredOrders.length ? (
        data.orders.length ? (
          <Vacio icon={ReceiptText} title="Ningún pedido coincide">
            <p>Prueba con otro número o nombre, o mira todos los pedidos.</p>
            {filtrando && <button type="button" className="btn btn-secondary" onClick={() => { setQuery(''); setOrderFilter('todos') }}>Ver todos los pedidos</button>}
          </Vacio>
        ) : (
          <Vacio icon={ReceiptText} title="Todavía no hay pedidos">
            <p>Los pedidos de la tienda llegan aquí solos. Las ventas en persona las registras tú.</p>
            <button type="button" className="btn btn-primary" onClick={() => openSale()}><ShoppingCart size={18} aria-hidden="true" />Registrar venta</button>
          </Vacio>
        )
      ) : (
        <ul className="adm-cards-grid adm-orders">
          {visibles.map((order) => {
            const unpaid = isUnpaid(order)
            return (
              <li key={order.id} className={`adm-card adm-order ${unpaid ? 'is-unpaid' : ''} ${order.status === 'Cancelado' ? 'is-cancelled' : ''}`}>
                <header className="adm-order-head">
                  <div>
                    <h2 className="num">{order.orderNumber}</h2>
                    <time dateTime={order.createdAt}>{dateFmt(order.createdAt)}</time>
                  </div>
                  {unpaid && <span className="badge badge-solid-danger num">Sin pagar · debe {money(order.total)}</span>}
                </header>

                <div className="adm-order-customer">
                  <strong>{order.customerName}</strong>
                  <Contacto phone={order.phone} name={order.customerName} />
                  {order.address && <span className="adm-order-address"><MapPin size={15} aria-hidden="true" />{order.address}</span>}
                  {order.notes && <span className="adm-order-notes">Nota: {order.notes}</span>}
                </div>

                <ul className="adm-order-items">
                  {order.items.map((item, index) => (
                    <li key={`${item.id}-${index}`}>
                      <div>
                        <span><b className="num">{item.quantity}×</b> {item.name}</span>
                        <small>Costó {money(item.cost)} cada una · ganancia {money((item.price - item.cost) * item.quantity)}{origen(item)}</small>
                      </div>
                      <span className="num">{money(item.price * item.quantity)}</span>
                    </li>
                  ))}
                </ul>

                <div className="adm-order-total">
                  {order.discount > 0 && <span className="adm-order-discount num">Descuento −{money(order.discount)}</span>}
                  <span>Total</span>
                  <strong className="num">{money(order.total)}</strong>
                </div>

                <div className="adm-order-state">
                  <label>
                    <span>Estado del pedido</span>
                    <select className={`select adm-state is-${statusTone(order.status)}`} value={order.status} disabled={busy} onChange={(event) => changeOrderStatus(order, event.target.value)}>
                      {ORDER_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>¿Está pagado?</span>
                    <select className={`select adm-state ${unpaid ? 'is-danger' : order.paymentStatus === 'Pagado' ? 'is-success' : 'is-neutral'}`} value={order.paymentStatus} disabled={busy} onChange={(event) => changeOrderPayment(order, event.target.value)}>
                      {PAYMENT_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </label>
                </div>

                <div className="adm-actions">
                  <Accion icon={Pencil} label="Editar" onClick={() => openOrder(order)} />
                  <Accion icon={Download} label="Factura PDF" disabled={busy} onClick={() => handleDownloadInvoice(order)} />
                  <Accion icon={Share2} label="Compartir" disabled={busy} onClick={() => handleShareInvoice(order)} />
                  <Accion icon={Trash2} label="Papelera" danger onClick={() => confirmDeleteOrder(order)} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <VerMas shown={visibles.length} total={filteredOrders.length} noun="pedidos" onMore={() => setOrderLimit((limit) => limit + PAGE.orders)} />
    </>
  )
}
