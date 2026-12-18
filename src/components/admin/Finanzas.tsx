// Finanzas: los cinco números que importan (el que se puede retirar, primero
// y más grande), cómo se reparte la ganancia y el detalle en secciones que se
// abren. Los números salen de cuentas.ts; aquí solo se muestran.
import { Check, Handshake, Layers, Plus, Receipt, ShoppingBag, ShoppingCart, Trash2 } from 'lucide-react'
import type { Ctx } from './contexto'
import { RepartoGanancia, VentasMensuales } from './graficas'
import type { ParteReparto } from './graficas'
import { dateFmt, fromPartner, money } from './modelo'
import { Aviso, Buscador, Campo, Dato, Encabezado, LotRow, Plegable, Vacio, VerMas } from './piezas'

function Cuenta({ label, value }: { label: string; value: number }) {
  return <div className="adm-dl-row"><dt>{label}</dt><dd className="num">{money(value)}</dd></div>
}

export function Finanzas({ ctx }: { ctx: Ctx }) {
  const {
    data, busy, goTab, openSale, openPurchase, openExpense, confirmCoverWithPartner, confirmDeletePurchase, confirmDeleteExpense, handleSaveFinanceSettings,
    sinAnotar, coverPartner, deCualSocio, capitalDisponible, dineroReinvertir, disponibleRetirar, sociosConParte, loTuyo, parteSociosQueda, reinvestPercent, gananciaPropia,
    gananciaBruta, reinversion, gananciaSocios, parteDuenaSocios, paraTi, inventoryValue, porCobrar, porCobrarOrders, uncostedProducts, activePartners, partnerStats,
    ingresos, costoVentas, gananciaNegocio, capitalInicial, gastadoCapital, recuperadoCapital, gastosNegocio, gastadoReinv, recuperadoReinv, gastosPersonales, sacadoSocios,
    financeView, setFinanceView, purchaseQuery, setPurchaseQuery, purchaseLimit, setPurchaseLimit, filteredPurchases, partnerNames, statusById, productById,
    expenseLimit, setExpenseLimit, financeSettings, setFinanceSettings, ventasMensuales,
  } = ctx

  const partes: ParteReparto[] = [
    { nombre: 'Para reinvertir', valor: reinversion, serie: 1, nota: `El ${reinvestPercent}% de la ganancia del negocio` },
    ...(gananciaSocios !== 0 ? [{ nombre: 'Para tus socios', valor: gananciaSocios - parteDuenaSocios, serie: 3 as const, nota: 'Su parte de lo que ganó su mercancía' }] : []),
    { nombre: 'Para ti', valor: paraTi + gananciaPropia + parteDuenaSocios, serie: 2, nota: 'Va a «Puedes retirar»' },
  ]

  return (
    <>
      <Encabezado title="Finanzas" subtitle="Solo cuentan los pedidos «Pagado» que no estén cancelados.">
        <button type="button" className="btn btn-secondary" onClick={() => openSale()}><ShoppingCart size={18} aria-hidden="true" />Registrar venta</button>
        <button type="button" className="btn btn-secondary" onClick={() => openPurchase()}><ShoppingBag size={18} aria-hidden="true" />Registrar compra</button>
        <button type="button" className="btn btn-secondary" onClick={() => openExpense()}><Plus size={18} aria-hidden="true" />Registrar gasto</button>
      </Encabezado>

      {sinAnotar > 0 && coverPartner && (
        <Aviso tone="warning">
          Tus retiros ya usaron {money(Math.min(sinAnotar, coverPartner.restante))} de la parte de socios{deCualSocio(coverPartner.partner.name)}, pero en Socios no se ha restado.
          <button type="button" className="btn btn-secondary btn-sm adm-notice-action" disabled={busy} onClick={() => confirmCoverWithPartner(coverPartner.partner, Math.min(sinAnotar, coverPartner.restante))}>Restarlo en Socios</button>
        </Aviso>
      )}

      <section className="adm-money" aria-label="Tu dinero ahora">
        <div className="adm-money-hero on-ink">
          <span className="adm-money-label">Puedes retirar</span>
          <strong className="adm-money-value num">{money(disponibleRetirar)}</strong>
          <p>{sociosConParte.length > 0
            ? <>Lo tuyo {money(loTuyo)} + parte de socios {money(parteSociosQueda)}. Al sacar, primero sale de lo tuyo.</>
            : <>Tu {100 - reinvestPercent}% de la ganancia{gananciaPropia !== 0 ? ', más lo que ganaste con el dinero para reinvertir,' : ''} menos tus gastos personales.</>}</p>
        </div>
        <Dato size="lg" label="Dinero del negocio" value={money(capitalDisponible)} note="Lo que hay para comprar mercancía" tone={capitalDisponible < 0 ? 'danger' : undefined} />
        <Dato size="lg" label="Dinero para reinvertir" value={money(dineroReinvertir)} note={`Tu ${reinvestPercent}% de la ganancia, para comprar más mercancía`} tone={dineroReinvertir < 0 ? 'danger' : undefined} />
        <Dato label="Ganancia" value={money(gananciaBruta)} note="De las ventas ya pagadas" />
        <Dato label="Mercancía en existencia" value={money(inventoryValue)} note="Lo que costó lo que todavía no se ha vendido" />
      </section>

      <section className="adm-card adm-chart-card" aria-labelledby="adm-reparto">
        <header className="adm-chart-head">
          <div>
            <h2 id="adm-reparto">Cómo se reparte la ganancia</h2>
            <p className="adm-muted">Las partes suman la ganancia de las ventas ya pagadas</p>
          </div>
          <p className="adm-chart-total"><strong className="num">{money(gananciaBruta)}</strong><span>Ganancia</span></p>
        </header>
        <RepartoGanancia partes={partes} />
      </section>

      {porCobrar > 0 && (
        <Aviso tone="warning">
          Te deben {money(porCobrar)} de {porCobrarOrders.length} {porCobrarOrders.length === 1 ? 'pedido' : 'pedidos'} sin pagar. Cuando los marques «Pagado» se suman aquí.{' '}
          <button type="button" className="adm-link" onClick={() => goTab('pedidos', { orders: 'sinpagar' })}>Ver los pedidos sin pagar</button>
        </Aviso>
      )}
      {uncostedProducts.length > 0 && (
        <Aviso tone="danger">
          {uncostedProducts.length === 1 ? '1 producto tiene' : `${uncostedProducts.length} productos tienen`} unidades sin una compra registrada, así que su costo cuenta como RD$0 y la ganancia sale más alta de lo real: {uncostedProducts.slice(0, 5).map((product) => product.name).join(', ')}{uncostedProducts.length > 5 ? '…' : ''}. Para corregirlo, pon esas existencias en 0 en «Editar» y regístralas con «Reponer».{' '}
          <button type="button" className="adm-link" onClick={() => goTab('catalogo', { catalog: 'sincosto' })}>Ver cuáles son</button>
        </Aviso>
      )}
      {activePartners.length > 0 && (
        <p className="adm-hint"><Handshake size={16} aria-hidden="true" /><span>Tienes {activePartners.length === 1 ? '1 socio' : `${activePartners.length} socios`}: sus cuentas están en <button type="button" className="adm-link" onClick={() => goTab('socios')}>Socios</button>.</span></p>
      )}

      <VentasMensuales meses={ventasMensuales} />

      <Plegable title="Ver todas las cuentas (cómo se calcula)">
        <div className="adm-accounts">
          <section>
            <h3>Ventas</h3>
            <dl className="adm-dl">
              <Cuenta label="Vendido (pagado)" value={ingresos} />
              <Cuenta label="Costo de lo vendido" value={costoVentas} />
              <Cuenta label="Ganancia del negocio" value={gananciaNegocio} />
              <Cuenta label="Ganancia de tu dinero para reinvertir" value={gananciaPropia} />
              {partnerStats.length > 0 && <Cuenta label="Ganancia de la mercancía de socios" value={gananciaSocios} />}
            </dl>
          </section>
          <section>
            <h3>Dinero del negocio</h3>
            <dl className="adm-dl">
              <Cuenta label="Capital inicial" value={capitalInicial} />
              <Cuenta label="Gastado en compras" value={gastadoCapital} />
              <Cuenta label="Recuperado al vender" value={recuperadoCapital} />
              <Cuenta label="Gastos del negocio" value={gastosNegocio} />
            </dl>
          </section>
          <section>
            <h3>Dinero para reinvertir</h3>
            <dl className="adm-dl">
              <Cuenta label={`Reinversión (${reinvestPercent}%)`} value={reinversion} />
              <Cuenta label="Gastado en compras" value={gastadoReinv} />
              <Cuenta label="Recuperado al vender" value={recuperadoReinv} />
            </dl>
          </section>
          <section>
            <h3>Lo tuyo</h3>
            <dl className="adm-dl">
              <Cuenta label={`Para ti (${100 - reinvestPercent}%)`} value={paraTi} />
              <Cuenta label="Ganancia de tu dinero para reinvertir" value={gananciaPropia} />
              {partnerStats.length > 0 && <Cuenta label="Tu parte de la ganancia de socios" value={parteDuenaSocios} />}
              <Cuenta label="Gastos personales" value={gastosPersonales} />
              {sacadoSocios > 0 && <Cuenta label="De tus retiros, salió de la parte de socios" value={sacadoSocios} />}
            </dl>
          </section>
        </div>
        <div className="adm-explain">
          <p>Dinero del negocio = capital inicial − lo que compraste con él + lo que vuelve al vender esa mercancía − gastos del negocio.</p>
          <p>Dinero para reinvertir = el {reinvestPercent}% de la ganancia del negocio − lo que compraste con él + lo que vuelve al vender esa mercancía. Ese dinero es tuyo: lo que ganes con la mercancía que compres con él es 100% tuyo y va directo a «Puedes retirar», sin repartirse.</p>
          <p>Puedes retirar = el {100 - reinvestPercent}% de la ganancia del negocio + la ganancia de tu dinero para reinvertir + tu parte de lo que ganó la mercancía de tus socios − tus gastos personales. Solo cuentan los pedidos «Pagado» que no estén cancelados.</p>
          <p>«Puedes retirar» es lo tuyo más la parte de socios («Te toca a ti» en Socios). Al sacar dinero, primero sale de lo tuyo; si no alcanza, lo que falta sale de la parte de socios y se resta en Socios. No es mitad y mitad. El dinero de tu socio no se toca. Si pides más de lo que hay en «Puedes retirar», no te deja y te dice cuánto falta.</p>
          {partnerStats.length > 0 && <p>Mercancía de un socio: lo que costó vuelve a la caja de ese socio, y la ganancia se divide entre él y tú según su %. No pasa por el dinero del negocio ni por la reinversión.</p>}
        </div>
      </Plegable>

      <section className="adm-block" aria-label="Compras y gastos">
        <div className="adm-seg" role="group" aria-label="Qué lista ver">
          <button type="button" aria-pressed={financeView === 'compras'} onClick={() => setFinanceView('compras')}>Compras <small className="num">{data.purchases.length}</small></button>
          <button type="button" aria-pressed={financeView === 'gastos'} onClick={() => setFinanceView('gastos')}>Gastos <small className="num">{data.expenses.length}</small></button>
        </div>

        {financeView === 'compras' && <>
          <p className="adm-hint"><Layers size={16} aria-hidden="true" /><span>Cada compra es un lote con su costo. Al vender, sale primero del lote más viejo («Se vende ahora»); cuando se acaba, sigue el próximo.</span></p>
          <div className="adm-toolbar">
            <Buscador value={purchaseQuery} onChange={(next) => { setPurchaseQuery(next); setPurchaseLimit(15) }} placeholder="Producto, opción o nota…" label="Buscar compra por producto, opción o nota" />
          </div>
          {filteredPurchases.length ? (
            <div className="adm-lots">
              {filteredPurchases.slice(0, purchaseLimit).map((purchase) => (
                <LotRow key={purchase.id} lot={purchase} partnerName={partnerNames.get(purchase.partnerId ?? 0)} status={statusById.get(purchase.id) ?? 'espera'} showProduct general={!purchase.option && Boolean(productById.get(purchase.productId)?.optionStock)} busy={busy} onDelete={() => confirmDeletePurchase(purchase)} />
              ))}
            </div>
          ) : (
            <Vacio icon={ShoppingBag} title={data.purchases.length ? 'Ninguna compra coincide' : 'Todavía no has registrado compras'}>
              <p>{data.purchases.length ? 'Prueba con otra palabra.' : 'Cada vez que repongas mercancía queda aquí, con su costo.'}</p>
              {!data.purchases.length && <button type="button" className="btn btn-primary" onClick={() => openPurchase()}><ShoppingBag size={18} aria-hidden="true" />Registrar compra</button>}
            </Vacio>
          )}
          <VerMas shown={Math.min(purchaseLimit, filteredPurchases.length)} total={filteredPurchases.length} noun="compras" onMore={() => setPurchaseLimit((limit) => limit + 30)} />
        </>}

        {financeView === 'gastos' && <>
          {data.expenses.length ? (
            <ul className="adm-card adm-rows adm-rows-card">
              {data.expenses.slice(0, expenseLimit).map((expense) => (
                <li className="adm-row adm-expense" key={expense.id}>
                  <div className="adm-row-text">
                    <strong>{expense.description}</strong>
                    <span>{dateFmt(expense.createdAt)}{fromPartner(expense) > 0 ? ` · ${money(fromPartner(expense))} de la parte de socios${deCualSocio(partnerNames.get(expense.partnerId ?? 0) ?? 'un socio')}` : ''}</span>
                  </div>
                  <span className={`badge ${expense.type === 'negocio' ? 'badge-info' : expense.type === 'socio' ? 'badge-violet' : ''}`}>{expense.type === 'negocio' ? 'Negocio' : expense.type === 'socio' ? `Socio: ${partnerNames.get(expense.partnerId ?? 0) ?? 'sin nombre'}` : 'Personal'}</span>
                  <strong className="adm-row-money num">{money(expense.amount)}</strong>
                  <button type="button" className="icon-btn icon-btn-sm adm-icon-danger" aria-label={`Borrar el gasto ${expense.description}`} title="Borrar gasto" disabled={busy} onClick={() => confirmDeleteExpense(expense)}><Trash2 size={16} aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          ) : (
            <Vacio icon={Receipt} title="Todavía no has registrado gastos">
              <p>Anota aquí los gastos del negocio, tus retiros y los pagos a socios.</p>
              <button type="button" className="btn btn-primary" onClick={() => openExpense()}><Plus size={18} aria-hidden="true" />Registrar gasto</button>
            </Vacio>
          )}
          <VerMas shown={Math.min(expenseLimit, data.expenses.length)} total={data.expenses.length} noun="gastos" onMore={() => setExpenseLimit((limit) => limit + 30)} />
        </>}
      </section>

      <Plegable title="Configuración (capital inicial y % que se reinvierte)">
        <div className="adm-grid-2">
          <Campo label="Capital inicial (RD$)"><input className="input num" type="number" inputMode="decimal" min={0} step="0.01" value={financeSettings.capitalInicial} onChange={(event) => setFinanceSettings((current) => ({ ...current, capitalInicial: event.target.value }))} /></Campo>
          <Campo label="% que se reinvierte" hint="De la ganancia del negocio. El resto es para ti."><input className="input num" type="number" inputMode="numeric" min={0} max={100} value={financeSettings.reinvestPercent} onChange={(event) => setFinanceSettings((current) => ({ ...current, reinvestPercent: event.target.value }))} /></Campo>
        </div>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={handleSaveFinanceSettings}><Check size={18} aria-hidden="true" />{busy ? 'Guardando…' : 'Guardar configuración'}</button>
      </Plegable>
    </>
  )
}
