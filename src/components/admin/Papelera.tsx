// Papelera: «Restaurar» es seguro; «Eliminar para siempre» va en rojo y
// siempre pregunta antes.
import { RotateCcw, Trash2 } from 'lucide-react'
import type { Ctx } from './contexto'
import { daysLeft } from './modelo'
import { Aviso, Encabezado, Vacio } from './piezas'

type Kind = 'producto' | 'pedido' | 'cliente'
type Fila = { id: number; name: string; deletedAt: string | null }

export function Papelera({ ctx }: { ctx: Ctx }) {
  const { data, trashTotal, busy, restoreFromTrash, confirmPurge } = ctx
  const grupos: Array<{ kind: Kind; title: string; rows: Fila[] }> = [
    { kind: 'producto', title: 'Productos', rows: data.trash.products.map((product) => ({ id: product.id, name: product.name, deletedAt: product.deletedAt })) },
    { kind: 'pedido', title: 'Pedidos', rows: data.trash.orders.map((order) => ({ id: order.id, name: `${order.orderNumber} · ${order.customerName}`, deletedAt: order.deletedAt })) },
    { kind: 'cliente', title: 'Clientes', rows: data.trash.customers.map((customer) => ({ id: customer.id, name: customer.name, deletedAt: customer.deletedAt })) },
  ]
  const dias = (deletedAt: string | null) => {
    const left = deletedAt ? daysLeft(deletedAt) : 30
    return left === 1 ? 'Se borra en 1 día' : `Se borra en ${left} días`
  }

  return (
    <>
      <Encabezado title="Papelera" subtitle="Lo que envíes aquí se puede restaurar durante 30 días." />
      <Aviso tone="warning">Pasados 30 días se elimina definitivamente, junto con su foto. Restaurar un pedido vuelve a sacar sus unidades del inventario si todavía hay.</Aviso>

      {!trashTotal && (
        <Vacio icon={Trash2} title="La papelera está vacía"><p>Aquí llegan los productos, pedidos y clientes que borres, por si te equivocas.</p></Vacio>
      )}

      {grupos.filter((grupo) => grupo.rows.length > 0).map((grupo) => (
        <section className="adm-card adm-list-card" key={grupo.kind} aria-labelledby={`adm-papelera-${grupo.kind}`}>
          <header className="adm-list-head"><h2 id={`adm-papelera-${grupo.kind}`}>{grupo.title} <small className="num">{grupo.rows.length}</small></h2></header>
          <ul className="adm-rows">
            {grupo.rows.map((row) => (
              <li className="adm-row adm-trash-row" key={row.id}>
                <div className="adm-row-text"><strong>{row.name}</strong><span>{dias(row.deletedAt)}</span></div>
                <div className="adm-inline-actions">
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => restoreFromTrash(grupo.kind, row.id)}><RotateCcw size={15} aria-hidden="true" />Restaurar</button>
                  <button type="button" className="btn btn-danger-soft btn-sm" disabled={busy} onClick={() => confirmPurge(grupo.kind, row.id, row.name)}><Trash2 size={15} aria-hidden="true" />Eliminar para siempre</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {data.trash.images.length > 0 && (
        <section className="adm-card adm-list-card" aria-labelledby="adm-papelera-fotos">
          <header className="adm-list-head">
            <h2 id="adm-papelera-fotos">Fotos en espera de borrado <small className="num">{data.trash.images.length}</small></h2>
          </header>
          <p className="adm-muted adm-list-note">Se borran solas cuando corresponda; esta lista es solo para que lo sepas.</p>
          <ul className="adm-rows">
            {data.trash.images.map((image) => (
              <li className="adm-row" key={image.id}>
                <div className="adm-row-text"><strong>{image.path.split('/').pop()}</strong><span>{image.reason} · {dias(image.deletedAt)}</span></div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
