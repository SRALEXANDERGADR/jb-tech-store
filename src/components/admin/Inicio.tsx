// Inicio: primero lo que pide atención hoy, luego las acciones de todos los
// días y, debajo, cómo van las ventas.
import { ChevronRight, CircleDollarSign, ListOrdered, PackageMinus, PackageX, Plus, ReceiptText, ShoppingBag, ShoppingCart, TriangleAlert } from 'lucide-react'
import { Foto } from '@/components/store/Foto'
import { AppAndNotifications } from './AppAvisos'
import type { Ctx } from './contexto'
import { MasVendidos, VentasDiarias } from './graficas'
import { money, statusTone } from './modelo'
import { Encabezado, Vacio } from './piezas'

const hoyLargo = () => {
  const texto = new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export function Inicio({ ctx }: { ctx: Ctx }) {
  const { data, pendingOrders, porCobrar, porCobrarOrders, outOfStock, lowStock, uncostedProducts, goTab, setQuery, openSale, openPurchase, openProduct, ventasDiarias, masVendidos } = ctx
  const todoAlDia = !pendingOrders && !porCobrar && !outOfStock && !lowStock.length && !uncostedProducts.length

  return (
    <>
      <Encabezado title="Inicio" subtitle={hoyLargo()} />

      <section className="adm-block" aria-labelledby="adm-atender">
        <h2 id="adm-atender" className="adm-h2">Para atender hoy</h2>
        {todoAlDia && <p className="adm-muted">Todo al día: no hay pedidos pendientes, nadie te debe y no falta mercancía.</p>}
        <ul className="adm-attention">
          <li>
            <button type="button" className={`adm-attn ${pendingOrders ? 'is-warning' : ''}`} onClick={() => goTab('pedidos', { orders: 'pendientes' })}>
              <span className="adm-attn-icon" aria-hidden="true"><ListOrdered size={20} /></span>
              <span className="adm-attn-label">{pendingOrders === 1 ? 'Pedido pendiente' : 'Pedidos pendientes'}<small>Esperan que los confirmes</small></span>
              <strong className="adm-attn-value num">{pendingOrders}</strong>
              <ChevronRight size={18} aria-hidden="true" className="adm-attn-go" />
            </button>
          </li>
          <li>
            <button type="button" className={`adm-attn ${porCobrar ? 'is-danger' : ''}`} onClick={() => goTab('pedidos', { orders: 'sinpagar' })}>
              <span className="adm-attn-icon" aria-hidden="true"><CircleDollarSign size={20} /></span>
              <span className="adm-attn-label">Te deben<small>{porCobrarOrders.length === 1 ? '1 pedido sin pagar' : `${porCobrarOrders.length} pedidos sin pagar`}</small></span>
              <strong className="adm-attn-value num">{money(porCobrar)}</strong>
              <ChevronRight size={18} aria-hidden="true" className="adm-attn-go" />
            </button>
          </li>
          <li>
            <button type="button" className={`adm-attn ${outOfStock ? 'is-danger' : ''}`} onClick={() => goTab('catalogo', { catalog: 'agotados' })}>
              <span className="adm-attn-icon" aria-hidden="true"><PackageX size={20} /></span>
              <span className="adm-attn-label">{outOfStock === 1 ? 'Producto agotado' : 'Productos agotados'}<small>No se pueden vender</small></span>
              <strong className="adm-attn-value num">{outOfStock}</strong>
              <ChevronRight size={18} aria-hidden="true" className="adm-attn-go" />
            </button>
          </li>
          <li>
            <button type="button" className={`adm-attn ${lowStock.length ? 'is-warning' : ''}`} onClick={() => goTab('catalogo', { catalog: 'bajo' })}>
              <span className="adm-attn-icon" aria-hidden="true"><PackageMinus size={20} /></span>
              <span className="adm-attn-label">Con pocas unidades<small>Quedan 3 o menos</small></span>
              <strong className="adm-attn-value num">{lowStock.length}</strong>
              <ChevronRight size={18} aria-hidden="true" className="adm-attn-go" />
            </button>
          </li>
          {uncostedProducts.length > 0 && (
            <li>
              <button type="button" className="adm-attn is-warning" onClick={() => goTab('catalogo', { catalog: 'sincosto' })}>
                <span className="adm-attn-icon" aria-hidden="true"><TriangleAlert size={20} /></span>
                <span className="adm-attn-label">Sin costo registrado<small>La ganancia sale más alta de lo real</small></span>
                <strong className="adm-attn-value num">{uncostedProducts.length}</strong>
                <ChevronRight size={18} aria-hidden="true" className="adm-attn-go" />
              </button>
            </li>
          )}
        </ul>
      </section>

      <section className="adm-block" aria-label="Acciones rápidas">
        <div className="adm-quick">
          <button type="button" className="adm-quick-btn is-primary" onClick={() => openSale()}><ShoppingCart size={22} aria-hidden="true" /><span>Registrar venta</span></button>
          <button type="button" className="adm-quick-btn" onClick={() => openPurchase()}><ShoppingBag size={22} aria-hidden="true" /><span>Registrar compra</span></button>
          <button type="button" className="adm-quick-btn" onClick={() => { goTab('catalogo'); openProduct() }}><Plus size={22} aria-hidden="true" /><span>Nuevo producto</span></button>
        </div>
      </section>

      <AppAndNotifications />

      <div className="adm-charts">
        <VentasDiarias dias={ventasDiarias} />
        <MasVendidos filas={masVendidos} />
      </div>

      <div className="adm-columns">
        {lowStock.length > 0 && (
          <section className="adm-card adm-list-card" aria-labelledby="adm-pocas">
            <header className="adm-list-head">
              <h2 id="adm-pocas">Quedan pocas unidades</h2>
              {lowStock.length > 8 && <button type="button" className="adm-link" onClick={() => goTab('catalogo', { catalog: 'bajo' })}>Ver los {lowStock.length}</button>}
            </header>
            <ul className="adm-rows">
              {lowStock.slice(0, 8).map((product) => (
                <li className="adm-row" key={product.id}>
                  <Foto className="adm-thumb adm-thumb-sm" src={product.image} category={product.category} size={44} />
                  <div className="adm-row-text"><strong>{product.name}</strong><span>{product.stock === 1 ? 'Queda 1' : `Quedan ${product.stock}`}</span></div>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPurchase(product)}>Reponer</button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="adm-card adm-list-card" aria-labelledby="adm-ultimos">
          <header className="adm-list-head">
            <h2 id="adm-ultimos">Últimos pedidos</h2>
            {data.orders.length > 0 && <button type="button" className="adm-link" onClick={() => goTab('pedidos')}>Ver todos</button>}
          </header>
          {data.orders.length ? (
            <ul className="adm-rows">
              {data.orders.slice(0, 6).map((order) => (
                <li key={order.id}>
                  <button type="button" className="adm-row adm-row-button" onClick={() => { goTab('pedidos'); setQuery(order.orderNumber) }}>
                    <div className="adm-row-text"><strong className="num">{order.orderNumber}</strong><span>{order.customerName}</span></div>
                    <span className="adm-row-end">
                      <strong className="adm-row-money num">{money(order.total)}</strong>
                      <span className={`badge badge-${statusTone(order.status)}`}>{order.status}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Vacio icon={ReceiptText} title="Todavía no hay pedidos"><p>Cuando un cliente haga un pedido en la tienda, o registres una venta, aparece aquí.</p></Vacio>
          )}
        </section>
      </div>
    </>
  )
}
