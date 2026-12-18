import { Check, ClipboardList, Package, RefreshCw } from 'lucide-react'
import { LayerHead, WhatsAppIcon, money } from '../ui'
import { ORDER_STEPS, STEP_LABEL } from './shared'
import type { MyOrder } from './shared'

const STATUS_BADGE: Record<string, string> = { Pendiente: 'badge-warning', Confirmado: 'badge-info', Preparando: 'badge-violet', Enviado: 'badge-info', Entregado: 'badge-success', Cancelado: '' }

/** «Mis pedidos»: el cliente ve cómo va cada pedido hecho desde este
 * teléfono y, mientras siga «Recibido» y sin pagar, lo corrige o lo cancela. */
export function MyOrders({ list, loading, error, busy, onReload, onFix, onCancel, onClose, whatsapp }: {
  list: MyOrder[]; loading: boolean; error: string; busy: string; whatsapp: string
  onReload: () => void; onFix: (order: MyOrder) => void; onCancel: (order: MyOrder) => void; onClose: () => void
}) {
  return (
    <>
      <LayerHead title="Mis pedidos" subtitle="Se guardan en este teléfono" onClose={onClose}>
        {list.length > 0 && <button type="button" className="icon-btn" disabled={loading} onClick={onReload} aria-label="Actualizar mis pedidos"><RefreshCw size={19} className={loading ? 'spin' : ''} aria-hidden="true" /></button>}
      </LayerHead>
      <div className="layer-body mo">
        {error && <p className="notice notice-danger" role="alert">{error}</p>}
        {loading && !list.length && <div className="mo-loading" aria-label="Buscando tus pedidos"><div className="skeleton" /><div className="skeleton" /></div>}
        {!loading && !list.length && !error && (
          <div className="empty">
            <ClipboardList aria-hidden="true" />
            <h3>Todavía no hay pedidos</h3>
            <p>Cuando hagas un pedido desde este teléfono, aquí verás cómo va.</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>Ver productos</button>
          </div>
        )}
        {list.length > 0 && <p className="mo-intro">Mientras un pedido diga «Recibido», lo puedes corregir o cancelar.</p>}
        {list.map((order) => {
          const step = ORDER_STEPS.indexOf(order.status)
          const cancelled = order.status === 'Cancelado'
          const date = new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(order.createdAt))
          return (
            <article key={order.orderNumber} className={`mo-order ${cancelled ? 'is-cancelled' : ''}`}>
              <header className="mo-head">
                <div><strong className="num">{order.orderNumber}</strong><span>{date}</span></div>
                <span className={`badge ${STATUS_BADGE[order.status] ?? ''}`}>{STEP_LABEL[order.status] ?? order.status}</span>
              </header>
              {!cancelled && (
                <ol className="mo-steps" aria-label={`Estado del pedido: ${STEP_LABEL[order.status] ?? order.status}`}>
                  {ORDER_STEPS.map((name, index) => (
                    <li key={name} className={index < step ? 'done' : index === step ? 'done current' : ''} aria-current={index === step ? 'step' : undefined}>
                      <i aria-hidden="true">{index <= step && <Check size={11} strokeWidth={3.5} />}</i>
                      <span>{STEP_LABEL[name]}</span>
                    </li>
                  ))}
                </ol>
              )}
              <ul className="mo-items">
                {order.items.map((item, index) => (
                  <li key={index}>
                    {item.image ? <img src={item.image} alt="" width={48} height={48} loading="lazy" decoding="async" /> : <span className="mo-noimg" aria-hidden="true"><Package size={18} /></span>}
                    <span className="mo-item-name">{item.quantity} × {item.name}{item.warranty && <small>Garantía: {item.warranty}</small>}</span>
                    <b className="num">{money(item.price * item.quantity)}</b>
                  </li>
                ))}
              </ul>
              <footer className="mo-foot">
                <span>{order.paymentStatus === 'Pagado' ? 'Pagado' : cancelled ? '' : 'Pago pendiente'}</span>
                <strong className="num">Total {money(order.total)}</strong>
              </footer>
              {order.canEdit && (
                <div className="mo-actions">
                  <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => onFix(order)}>{busy === order.orderNumber + ':fix' ? 'Un momento…' : 'Corregir pedido'}</button>
                  <button type="button" className="btn btn-danger-soft" disabled={!!busy} onClick={() => onCancel(order)}>{busy === order.orderNumber + ':cancel' ? 'Cancelando…' : 'Cancelar pedido'}</button>
                </div>
              )}
              {!order.canEdit && !cancelled && order.status !== 'Entregado' && (
                <a className="mo-help" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, quiero cambiar algo de mi pedido ${order.orderNumber}.`)}`} target="_blank" rel="noreferrer"><WhatsAppIcon size={17} />¿Necesitas cambiar algo? Escríbenos por WhatsApp</a>
              )}
            </article>
          )
        })}
      </div>
    </>
  )
}
