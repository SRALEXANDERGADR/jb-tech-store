// Socios: personas que ponen dinero para comprar mercancía. Cada una con su
// caja, su ganancia y lo que le toca a cada quien.
import { Handshake, Pencil, Plus, RotateCcw, ShoppingBag, Trash2, Wallet } from 'lucide-react'
import type { Ctx } from './contexto'
import { money } from './modelo'
import { Dato, Encabezado, Plegable, Vacio } from './piezas'

export function Socios({ ctx }: { ctx: Ctx }) {
  const { activePartners, partnerStats, busy, openPartner, openPurchase, openExpense, confirmRemovePartner } = ctx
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
                <p className="adm-muted">Invirtió {money(stat.partner.capital)} · le toca el {stat.partner.percent}% de la ganancia</p>
              </div>
            </header>

            <div className="adm-stats">
              <Dato size="lg" label="Su dinero ahora" value={money(stat.caja)} note={`Con la mercancía que queda serían ${money(stat.caja + stat.mercancia)}`} />
              <Dato label={`Le toca a ${stat.partner.name} (${stat.partner.percent}%)`} value={money(stat.leQueda)} note={stat.pagado > 0 ? <>Ganó {money(stat.parteSocio)} · ya se le entregó {money(stat.pagado)}{stat.pagado > stat.parteSocio ? ` (${money(stat.pagado - stat.parteSocio)} salió de su dinero)` : ''}</> : undefined} />
              <Dato label={`Te toca a ti (${100 - stat.partner.percent}%)`} value={money(stat.restante)} note={stat.sacado > 0 ? <>Ganaste {money(stat.parteDuena)} · ya sacaste {money(stat.sacado)}</> : undefined} />
              <Dato size="sm" label="Ganancia de su mercancía" value={money(stat.ganancia)} />
              <Dato size="sm" label="En mercancía" value={money(stat.mercancia)} />
              <Dato size="sm" label="Ya se le entregó" value={money(stat.pagado)} />
            </div>

            <div className="adm-partner-actions">
              <button type="button" className="btn btn-secondary" onClick={() => openPurchase(undefined, `socio:${stat.partner.id}`)}><ShoppingBag size={17} aria-hidden="true" />Comprar con su dinero</button>
              <button type="button" className="btn btn-secondary" onClick={() => openExpense({ type: 'socio', description: `Pago a ${stat.partner.name}`, amount: '', partnerId: String(stat.partner.id) })}><Wallet size={17} aria-hidden="true" />Registrar pago</button>
              <button type="button" className="btn btn-secondary" onClick={() => openPartner(stat.partner)}><Pencil size={17} aria-hidden="true" />Editar</button>
              <button type="button" className="btn btn-danger-soft" disabled={busy} onClick={() => confirmRemovePartner(stat.partner)}><Trash2 size={17} aria-hidden="true" />Quitar socio</button>
            </div>

            <Plegable title="Cómo se calculan estos números">
              <div className="adm-explain">
                <p>Su dinero ahora = lo que invirtió ({money(stat.partner.capital)}) − lo que se compró con eso ({money(stat.gastado)}) + lo que volvió al vender ({money(stat.recuperado)}) + su parte de la ganancia ({money(stat.parteSocio)}) − lo que ya se le entregó ({money(stat.pagado)}). Si todo se le devolviera hoy, serían {money(stat.caja + stat.mercancia)} contando la mercancía que queda.</p>
                <p>«Le toca a {stat.partner.name}» es lo que todavía se le debe de su ganancia: baja cada vez que registras un pago. Si se le entrega más que su ganancia, lo demás sale de «Su dinero ahora».</p>
                <p>«Te toca a ti» es la parte de socios que está sumada en tu «Puedes retirar». Si en Finanzas sacas más de lo tuyo, lo que falta se resta de aquí. El dinero de {stat.partner.name} («Su dinero ahora») no se toca.</p>
              </div>
            </Plegable>
          </article>
        ))}
      </div>

      {quitados.length > 0 && (
        <Plegable title={`Socios quitados (${quitados.length})`}>
          <ul className="adm-rows">
            {quitados.map((stat) => (
              <li className="adm-row adm-trash-row" key={stat.partner.id}>
                <div className="adm-row-text">
                  <strong>{stat.partner.name}</strong>
                  <span>Ganancia {money(stat.ganancia)} · le tocó {money(stat.parteSocio)} · se le entregó {money(stat.pagado)}{stat.sacado > 0 ? ` · sacaste de tu parte ${money(stat.sacado)}` : ''}</span>
                </div>
                <strong className="adm-row-money num">{money(stat.caja)}</strong>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPartner(stat.partner)}><RotateCcw size={15} aria-hidden="true" />Volver a agregar</button>
              </li>
            ))}
          </ul>
        </Plegable>
      )}
    </>
  )
}
