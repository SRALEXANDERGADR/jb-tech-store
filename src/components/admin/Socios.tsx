// Socios: personas que ponen dinero para comprar mercancía. Cada una con su
// caja, su ganancia y lo que le toca a cada quien.
import { ChevronDown, Handshake, Pencil, Plus, RotateCcw, ShoppingBag, Trash2, Wallet } from 'lucide-react'
import type { Ctx } from './contexto'
import { money } from './modelo'
import { Desglose, Encabezado, Plegable, Vacio } from './piezas'

export function Socios({ ctx }: { ctx: Ctx }) {
  const { activePartners, partnerStats, busy, openPartner, openPurchase, openExpense, confirmRemovePartner, confirmCapitalizeProfit } = ctx
  const quitados = partnerStats.filter((stat) => !stat.partner.active)

  return (
    <>
      <Encabezado title="Socios" subtitle="Su dinero no se mezcla con el del negocio: lo que se compra con él queda marcado y la ganancia se divide sola.">
        <button type="button" className="btn btn-primary" onClick={() => openPartner()}><Plus size={18} aria-hidden="true" />Agregar socio</button>
      </Encabezado>

      {!activePartners.length && (
        <Vacio icon={Handshake} title="No tienes socios activos">
          <p>Si alguien pone dinero para comprar mercancía, agrégalo aquí. En «Reponer» sale su dinero como otra opción, y cuando se vende esa mercancía la ganancia se divide sola entre tú y esa persona.</p>
          <button type="button" className="btn btn-primary" onClick={() => openPartner()}><Plus size={18} aria-hidden="true" />Agregar socio</button>
        </Vacio>
      )}

      <div className="adm-partners">
        {activePartners.map((stat) => (
          <article className="adm-card adm-partner" key={stat.partner.id} aria-labelledby={`adm-socio-${stat.partner.id}`}>
            <header className="adm-partner-head">
              <span className="adm-avatar" aria-hidden="true">{stat.partner.name.trim().charAt(0).toUpperCase()}</span>
              <div>
                <h2 id={`adm-socio-${stat.partner.id}`}>{stat.partner.name}</h2>
                <p className="adm-muted">Invirtió {money(stat.partner.capital)}{stat.pasadoACapital > 0 ? ` (${money(stat.pasadoACapital)} son ganancia que dejó aquí)` : ''} y le toca el {stat.partner.percent}% de la ganancia</p>
              </div>
            </header>

            <section className="adm-partner-part" aria-label="Ganancia de su mercancía">
              <div className="adm-partner-gain"><h3>Ganancia de su mercancía</h3><strong className="num">{money(stat.ganancia)}</strong></div>
              {stat.ganancia > 0 && (
                <div className="adm-split-bar" aria-hidden="true">
                  {stat.parteSocio > 0 && <span style={{ flexGrow: stat.parteSocio, background: 'var(--adm-serie-3)' }} />}
                  {stat.parteDuena > 0 && <span style={{ flexGrow: stat.parteDuena, background: 'var(--adm-serie-2)' }} />}
                </div>
              )}
              <div className="adm-sides">
                <div className="adm-side-card is-socio">
                  <h4><i aria-hidden="true" />Le toca a {stat.partner.name}</h4>
                  <strong className="num">{money(stat.leQueda)}</strong>
                  <dl>
                    <div><dt>Ganó (el {stat.partner.percent}%)</dt><dd className="num">{money(stat.parteSocio)}</dd></div>
                    <div><dt>Ya se le entregó</dt><dd className="num">{money(stat.entregado)}</dd></div>
                    {stat.pasadoACapital > 0 && <div><dt>Pasó a su capital</dt><dd className="num">{money(stat.pasadoACapital)}</dd></div>}
                    {stat.enCompras !== 0 && <div><dt>Puesta en mercancía</dt><dd className="num">{money(stat.enCompras)}</dd></div>}
                    {stat.deMas > 0 && <div><dt>De más, salió de su capital</dt><dd className="num">{money(stat.deMas)}</dd></div>}
                  </dl>
                  {stat.adelantado > 0 && <p className="adm-muted">De lo que le toca, {money(stat.adelantado)} están en mercancía que se compró «con su dinero» antes de separar su capital. Ahora mismo hay {money(stat.gananciaLibre)} para entregarle o para comprar.</p>}
                </div>
                <div className="adm-side-card">
                  <h4><i aria-hidden="true" />Te toca a ti</h4>
                  <strong className="num">{money(stat.restante)}</strong>
                  <dl>
                    <div><dt>Ganaste (el {100 - stat.partner.percent}%)</dt><dd className="num">{money(stat.parteDuena)}</dd></div>
                    <div><dt>Ya sacaste</dt><dd className="num">{money(stat.sacado)}</dd></div>
                  </dl>
                </div>
              </div>
            </section>

            <section className="adm-partner-part" aria-label={`Dinero de ${stat.partner.name}`}>
              <div className="adm-partner-gain"><h3>Su capital para comprar</h3><strong className={`num ${stat.capitalLibre < 0 ? 'is-negative' : ''}`}>{money(stat.capitalLibre)}</strong></div>
              <p className="adm-muted">Con su ganancia ({money(stat.gananciaLibre)}), todo su dinero ahora es {money(stat.caja)}. {stat.mercancia > 0 ? <>Además tiene {money(stat.mercancia)} en mercancía sin vender.</> : 'No tiene mercancía sin vender.'}</p>
              <details className="adm-box-more">
                <summary>De dónde sale<ChevronDown size={16} aria-hidden="true" /></summary>
                <Desglose total="Su capital para comprar" value={stat.capitalLibre} renglones={[
                  { label: stat.pasadoACapital > 0 ? 'Lo que invirtió, con la ganancia que dejó aquí' : 'Lo que invirtió', value: stat.partner.capital },
                  { label: 'Volvió al vender su mercancía', value: stat.recuperadoCapital },
                  { label: 'Compras con su capital', value: stat.gastadoCapital, resta: true },
                  ...(stat.adelantado > 0 ? [{ label: 'De esas compras, lo que puso su ganancia', value: stat.adelantado }] : []),
                  ...(stat.deMas > 0 ? [{ label: 'Lo que se le entregó de más de su ganancia', value: stat.deMas, resta: true }] : []),
                ]} />
              </details>
            </section>

            <div className="adm-partner-actions">
              <button type="button" className="btn btn-primary" onClick={() => openExpense({ type: 'socio', description: `Pago a ${stat.partner.name}`, amount: '', partnerId: String(stat.partner.id) })}><Wallet size={17} aria-hidden="true" />Registrar pago</button>
              <button type="button" className="btn btn-secondary" onClick={() => openPurchase(undefined, `socio:${stat.partner.id}`)}><ShoppingBag size={17} aria-hidden="true" />Comprar con su capital</button>
              {stat.leQueda > 0 && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => confirmCapitalizeProfit(stat.partner, stat.leQueda)}><RotateCcw size={17} aria-hidden="true" />Pasar ganancia a capital</button>}
            </div>

            <footer className="adm-partner-foot">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => openPartner(stat.partner)}><Pencil size={16} aria-hidden="true" />Editar</button>
              <button type="button" className="btn btn-ghost btn-sm adm-danger-text" disabled={busy} onClick={() => confirmRemovePartner(stat.partner)}><Trash2 size={16} aria-hidden="true" />Quitar socio</button>
            </footer>
          </article>
        ))}
      </div>

      {activePartners.length > 0 && (
        <Plegable title="Cómo funciona el dinero de los socios">
          <div className="adm-rules">
            <div><h3>Le toca a tu socio</h3><p>Es lo que todavía se le debe de su ganancia. Baja cuando registras un pago, cuando la pasas a su capital o cuando la usas para comprar (y vuelve al vender). Si se le entrega más que su ganancia, lo demás sale de su capital.</p></div>
            <div><h3>Pasar ganancia a capital</h3><p>En vez de entregarle su ganancia, se suma a lo que invirtió y queda para comprar mercancía. Todo su dinero junto no cambia. Se puede deshacer borrando ese movimiento en Finanzas, en «Gastos».</p></div>
            <div><h3>Te toca a ti</h3><p>Es tu parte, y ya está sumada en tu «Puedes retirar». Si en Finanzas sacas más de lo tuyo, lo que falta se resta de aquí. El dinero de tu socio no se toca.</p></div>
            <div><h3>Su capital para comprar</h3><p>Es lo que invirtió, menos lo que se compró con eso, más lo que volvió al vender. Su ganancia va aparte: en «Reponer» eliges si pagas con su capital, con su ganancia o con un poco de cada uno.</p></div>
          </div>
        </Plegable>
      )}

      {quitados.length > 0 && (
        <Plegable title={`Socios quitados (${quitados.length})`}>
          <ul className="adm-rows">
            {quitados.map((stat) => (
              <li className="adm-row adm-trash-row" key={stat.partner.id}>
                <div className="adm-row-text">
                  <strong>{stat.partner.name}</strong>
                  <span>Ganancia {money(stat.ganancia)}. Le tocó {money(stat.parteSocio)} y se le entregó {money(stat.entregado)}.{stat.pasadoACapital > 0 ? ` Pasaron ${money(stat.pasadoACapital)} a su capital.` : ''}{stat.sacado > 0 ? ` Sacaste ${money(stat.sacado)} de tu parte.` : ''}</span>
                </div>
                <span className="adm-row-end"><strong className="adm-row-money num">{money(stat.caja)}</strong><small className="adm-muted">Su dinero</small></span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPartner(stat.partner)}><RotateCcw size={15} aria-hidden="true" />Volver a agregar</button>
              </li>
            ))}
          </ul>
        </Plegable>
      )}
    </>
  )
}
