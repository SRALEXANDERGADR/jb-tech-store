// Finanzas, contado como tres preguntas: cuánto puedes sacar, cuánto hay para
// comprar mercancía y qué falta por convertirse en dinero. Debajo, de dónde
// salió la ganancia y cómo se reparte, y al final las compras y los gastos.
// Los números salen de cuentas.ts; aquí solo se muestran.
import { Boxes, Check, ChevronDown, Clock, HandCoins, Layers, Plus, Receipt, RefreshCw, ShoppingBag, ShoppingCart, Store, Trash2 } from 'lucide-react'
import type { Ctx } from './contexto'
import { RepartoGanancia, VentasMensuales } from './graficas'
import type { ParteReparto } from './graficas'
import { dateFmt, fromPartner, money } from './modelo'
import { Aviso, Buscador, Caja, Campo, Desglose, Encabezado, LotRow, Plegable, Vacio, VerMas } from './piezas'

export function Finanzas({ ctx }: { ctx: Ctx }) {
  const {
    data, busy, goTab, openSale, openPurchase, openExpense, confirmCoverWithPartner, confirmDeletePurchase, confirmDeleteExpense, handleSaveFinanceSettings,
    sinAnotar, coverPartner, deCualSocio, capitalDisponible, dineroReinvertir, disponibleRetirar, sociosConParte, loTuyo, parteSociosQueda, reinvestPercent, cambioPorcentaje, textoReinvertir, textoParaTi, gananciaPropia,
    gananciaBruta, reinversion, gananciaSocios, parteDuenaSocios, paraTi, inventoryValue, porCobrar, porCobrarOrders, uncostedProducts, activePartners, partnerStats,
    ingresos, costoVentas, gananciaNegocio, capitalInicial, gastadoCapital, recuperadoCapital, gastosNegocio, gastadoReinv, recuperadoReinv, gastadoRetirar, recuperadoRetirar, gastosPersonales, sacadoSocios,
    financeView, setFinanceView, purchaseQuery, setPurchaseQuery, purchaseLimit, setPurchaseLimit, filteredPurchases, partnerNames, statusById, productById,
    expenseLimit, setExpenseLimit, financeSettings, setFinanceSettings, ventasMensuales,
  } = ctx

  const partes: ParteReparto[] = [
    { nombre: 'Para reinvertir', valor: reinversion, serie: 1, nota: cambioPorcentaje ? `El ${textoReinvertir}` : `El ${reinvestPercent}% de la ganancia del negocio` },
    ...(gananciaSocios !== 0 ? [{ nombre: 'Para tus socios', valor: gananciaSocios - parteDuenaSocios, serie: 3 as const, nota: 'Su parte de lo que ganó su mercancía' }] : []),
    { nombre: 'Para ti', valor: paraTi + gananciaPropia + parteDuenaSocios, serie: 2, nota: 'Va a «Puedes retirar», de donde se restan tus retiros' },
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

      <section className="adm-cash" aria-label="Lo que puedes sacar">
        <div className="adm-cash-main on-ink">
          <h2>Puedes retirar</h2>
          <strong className="adm-money-value num">{money(disponibleRetirar)}</strong>
          <p>{disponibleRetirar > 0 ? 'Es tuyo: lo puedes sacar hoy sin tocar el dinero de comprar mercancía.' : 'Por ahora no hay dinero tuyo para sacar.'}</p>
          <button type="button" className="btn btn-on-ink" disabled={disponibleRetirar <= 0} onClick={() => openExpense({ type: 'personal', description: '', amount: '', partnerId: '' })}><HandCoins size={18} aria-hidden="true" />Anotar un retiro</button>
        </div>
        <div className="adm-cash-detail">
          {sociosConParte.length > 0 && (
            <div className="adm-cash-two">
              <p><span>Lo tuyo</span><b className="num">{money(loTuyo)}</b><small>Sale primero</small></p>
              <p><span>Tu parte con socios</span><b className="num">{money(parteSociosQueda)}</b><small>Sale si lo tuyo no alcanza</small></p>
            </div>
          )}
          <h3>De dónde sale</h3>
          <Desglose total="Puedes retirar" value={disponibleRetirar} renglones={[
            { label: cambioPorcentaje ? `Tu parte de la ganancia del negocio (${textoParaTi})` : `Tu ${100 - reinvestPercent}% de la ganancia del negocio`, value: paraTi },
            ...(gananciaPropia !== 0 ? [{ label: gastadoRetirar > 0 ? 'Ganancia de lo que compraste con tu dinero' : 'Ganancia de tu dinero para reinvertir', value: gananciaPropia }] : []),
            ...(partnerStats.length > 0 ? [{ label: 'Tu parte de la ganancia con socios', value: parteDuenaSocios }] : []),
            { label: 'Tus retiros y gastos personales', value: gastosPersonales, resta: true },
            ...(gastadoRetirar > 0 ? [{ label: 'Lo que pusiste en compras', value: gastadoRetirar, resta: true }, { label: 'Volvió al vender esa mercancía', value: recuperadoRetirar }] : []),
          ]} />
        </div>
      </section>

      <section className="adm-block" aria-labelledby="adm-fin-comprar">
        <h2 id="adm-fin-comprar" className="adm-h2">Dinero para comprar mercancía</h2>
        <div className="adm-boxes">
          <Caja icon={Store} tone="azul" label="Dinero del negocio" value={capitalDisponible}
            aviso={capitalDisponible < 0 ? 'Esta caja tiene saldo negativo. Para registrar una compra, elige otra caja con saldo suficiente o usa «Pagar con varios dineros» para repartir el importe entre otras cajas disponibles.' : undefined}
            desglose={<Desglose total="Dinero del negocio" value={capitalDisponible} renglones={[
              { label: 'Capital inicial', value: capitalInicial },
              { label: 'Volvió al vender esa mercancía', value: recuperadoCapital },
              { label: 'Compras con este dinero', value: gastadoCapital, resta: true },
              { label: 'Gastos del negocio', value: gastosNegocio, resta: true },
            ]} />}>Con lo que empezaste y lo que va volviendo al vender.</Caja>
          <Caja icon={RefreshCw} tone="azul" label="Dinero para reinvertir" value={dineroReinvertir}
            desglose={<Desglose total="Dinero para reinvertir" value={dineroReinvertir} renglones={[
              { label: cambioPorcentaje ? `Lo guardado de la ganancia del negocio (${textoReinvertir})` : `El ${reinvestPercent}% de la ganancia del negocio`, value: reinversion },
              { label: 'Volvió al vender esa mercancía', value: recuperadoReinv },
              { label: 'Compras con este dinero', value: gastadoReinv, resta: true },
            ]} />}>{cambioPorcentaje ? <>La parte de la ganancia que guardas para comprar más: ahora el {reinvestPercent}%. Lo que ganaste antes sigue con el % que tenía. También es tuyo.</> : <>El {reinvestPercent}% de la ganancia que guardas para comprar más. También es tuyo.</>}</Caja>
        </div>
      </section>

      <section className="adm-block" aria-labelledby="adm-fin-falta">
        <h2 id="adm-fin-falta" className="adm-h2">Lo que todavía no es dinero en la mano</h2>
        <div className="adm-boxes">
          <Caja icon={Clock} tone="ambar" label="Te deben" value={porCobrar}>{porCobrar > 0
            ? <>{porCobrarOrders.length === 1 ? 'Es 1 pedido' : `Son ${porCobrarOrders.length} pedidos`} sin pagar. Se suman arriba cuando los marques «Pagado». <button type="button" className="adm-link" onClick={() => goTab('pedidos', { orders: 'sinpagar' })}>Ver los pedidos sin pagar</button></>
            : 'Nadie te debe: todos los pedidos están pagados.'}</Caja>
          <Caja icon={Boxes} label="Mercancía en existencia" value={inventoryValue}>Lo que te costó lo que queda por vender. Vuelve a tus cajas cuando se venda.</Caja>
        </div>
      </section>

      {uncostedProducts.length > 0 && (
        <Aviso tone="danger">
          {uncostedProducts.length === 1 ? '1 producto tiene' : `${uncostedProducts.length} productos tienen`} unidades sin una compra registrada, así que su costo cuenta como RD$0 y la ganancia sale más alta de lo real: {uncostedProducts.slice(0, 5).map((product) => product.name).join(', ')}{uncostedProducts.length > 5 ? '…' : ''}. Para corregirlo, pon esas existencias en 0 en «Editar» y regístralas con «Reponer».{' '}
          <button type="button" className="adm-link" onClick={() => goTab('catalogo', { catalog: 'sincosto' })}>Ver cuáles son</button>
        </Aviso>
      )}

      {activePartners.length > 0 && (
        <section className="adm-card adm-list-card" aria-labelledby="adm-fin-socios">
          <header className="adm-list-head">
            <h2 id="adm-fin-socios">Dinero de tus socios</h2>
            <button type="button" className="adm-link" onClick={() => goTab('socios')}>Ver sus cuentas</button>
          </header>
          <p className="adm-muted adm-list-note">No es tuyo ni del negocio: está aparte y no entra en las cajas de arriba.</p>
          <ul className="adm-rows">
            {activePartners.map((stat) => (
              <li className="adm-row" key={stat.partner.id}>
                <span className="adm-avatar" aria-hidden="true">{stat.partner.name.trim().charAt(0).toUpperCase()}</span>
                <div className="adm-row-text"><strong>{stat.partner.name}</strong><span>Para comprar {money(stat.capitalLibre)}. {stat.leQueda > 0 ? `Le debes ${money(stat.leQueda)} de su ganancia` : 'No le debes ganancia'}</span></div>
                <span className="adm-row-end"><strong className="adm-row-money num">{money(stat.caja)}</strong><small className="adm-muted">Su dinero ahora</small></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="adm-card adm-chart-card" aria-labelledby="adm-reparto">
        <header className="adm-chart-head">
          <div>
            <h2 id="adm-reparto">Tu ganancia y cómo se reparte</h2>
            <p className="adm-muted">De todas las ventas ya pagadas</p>
          </div>
        </header>
        <dl className="adm-equation">
          <div><dt>Vendiste</dt><dd className="num">{money(ingresos)}</dd></div>
          <div className="is-minus"><dt>Te costó</dt><dd className="num">{money(costoVentas)}</dd></div>
          <div className="is-result"><dt>Ganaste</dt><dd className="num">{money(gananciaBruta)}</dd></div>
        </dl>
        <RepartoGanancia partes={partes} />
        <details className="adm-box-more">
          <summary>De qué mercancía salió la ganancia<ChevronDown size={16} aria-hidden="true" /></summary>
          <Desglose total="Ganancia" value={gananciaBruta} renglones={[
            { label: 'Comprada con el dinero del negocio', value: gananciaNegocio },
            { label: gastadoRetirar > 0 ? 'Comprada con tu dinero (reinvertir o «Puedes retirar»)' : 'Comprada con tu dinero para reinvertir', value: gananciaPropia },
            ...(partnerStats.length > 0 ? [{ label: 'Comprada con el dinero de socios', value: gananciaSocios }] : []),
          ]} />
        </details>
      </section>

      <VentasMensuales meses={ventasMensuales} />

      <Plegable title="Las reglas de tu dinero, explicadas">
        <div className="adm-rules">
          <div><h3>Qué ventas cuentan</h3><p>Solo los pedidos «Pagado» que no estén cancelados.</p></div>
          <div><h3>Dinero del negocio</h3><p>Es el capital inicial, menos lo que compraste con él, más lo que vuelve al vender esa mercancía, menos los gastos del negocio.</p></div>
          <div><h3>Dinero para reinvertir</h3><p>Es {cambioPorcentaje ? <>la parte guardada de la ganancia del negocio (el {textoReinvertir}; lo nuevo, al {reinvestPercent}%)</> : <>el {reinvestPercent}% de la ganancia del negocio</>}, menos lo que compraste con él, más lo que vuelve al vender esa mercancía. Lo que ganes con esa mercancía es 100% tuyo y va directo a «Puedes retirar», sin repartirse.</p></div>
          <div><h3>Puedes retirar</h3><p>Es {cambioPorcentaje ? <>tu parte de la ganancia del negocio (el {textoParaTi}; de lo nuevo, el {100 - reinvestPercent}%)</> : <>el {100 - reinvestPercent}% de la ganancia del negocio</>}, más la ganancia de tu dinero para reinvertir, más tu parte de lo que ganó la mercancía de tus socios, menos tus gastos personales. También lo puedes usar para comprar: al vender esa mercancía te vuelve lo que pusiste y su ganancia es 100% tuya.</p></div>
          <div><h3>Cuando sacas dinero</h3><p>Primero sale de lo tuyo. Si no alcanza, lo que falta sale de tu parte con socios («Te toca a ti» en Socios) y allí se resta. No es mitad y mitad. El dinero de tu socio no se toca. Si pides más de lo que hay, el panel no te deja y te dice cuánto falta.{sacadoSocios > 0 ? ` De tus retiros, ${money(sacadoSocios)} salieron de tu parte con socios.` : ''}</p></div>
          {partnerStats.length > 0 && <div><h3>Mercancía de un socio</h3><p>Lo que costó vuelve al dinero de ese socio que lo pagó (su capital o su ganancia), y lo ganado se divide entre los dos según su porcentaje. No pasa por el dinero del negocio ni por la reinversión.</p></div>}
          <div><h3>Compras con varios dineros</h3><p>Al vender, a cada dinero le vuelve lo que puso. Lo ganado se reparte en proporción a lo que puso cada uno, y cada parte sigue la regla de ese dinero.</p></div>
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
                <LotRow key={purchase.id} lot={purchase} partnerNames={partnerNames} status={statusById.get(purchase.id) ?? 'espera'} showProduct general={!purchase.option && Boolean(productById.get(purchase.productId)?.optionStock)} busy={busy} onDelete={() => confirmDeletePurchase(purchase)} />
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
                    <span>{dateFmt(expense.createdAt)}{expense.toCapital ? '. No se entregó dinero: pasó a lo que invirtió' : ''}{fromPartner(expense) > 0 ? `. ${money(fromPartner(expense))} salió de tu parte con socios${deCualSocio(partnerNames.get(expense.partnerId ?? 0) ?? 'un socio')}` : ''}</span>
                  </div>
                  <span className={`badge ${expense.type === 'negocio' ? 'badge-info' : expense.type === 'socio' ? 'badge-violet' : ''}`}>{expense.type === 'negocio' ? 'Negocio' : expense.type === 'socio' ? `Socio: ${partnerNames.get(expense.partnerId ?? 0) ?? 'sin nombre'}` : 'Personal'}</span>
                  <strong className="adm-row-money num">{money(expense.amount)}</strong>
                  <button type="button" className="icon-btn icon-btn-sm adm-icon-danger" aria-label={expense.toCapital ? `Deshacer: ${expense.description}` : `Borrar el gasto ${expense.description}`} title={expense.toCapital ? 'Deshacer el paso a capital' : 'Borrar gasto'} disabled={busy} onClick={() => confirmDeleteExpense(expense)}><Trash2 size={16} aria-hidden="true" /></button>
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
          <Campo label="% que se reinvierte" hint="De la ganancia del negocio. El resto es para ti. Si lo cambias, cuenta para lo que ganes desde ahora: lo de antes no se mueve."><input className="input num" type="number" inputMode="numeric" min={0} max={100} value={financeSettings.reinvestPercent} onChange={(event) => setFinanceSettings((current) => ({ ...current, reinvestPercent: event.target.value }))} /></Campo>
        </div>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={handleSaveFinanceSettings}><Check size={18} aria-hidden="true" />{busy ? 'Guardando…' : 'Guardar configuración'}</button>
      </Plegable>
    </>
  )
}
