// Clientes: lista para consultar y corregir. Tarjetas en el teléfono, tabla
// en la computadora.
import { Mail, MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react'
import type { Ctx } from './contexto'
import { Buscador, Contacto, Encabezado, Vacio, VerMas, useMedia } from './piezas'

export function Clientes({ ctx }: { ctx: Ctx }) {
  const { data, query, setQuery, filteredCustomers, customerLimit, setCustomerLimit, PAGE, busy, openCustomer, trashCustomer } = ctx
  const tabla = useMedia('(min-width: 1280px)')
  const visibles = filteredCustomers.slice(0, customerLimit)

  return (
    <>
      <Encabezado title="Clientes" subtitle={`${data.customers.length} ${data.customers.length === 1 ? 'cliente guardado' : 'clientes guardados'}`}>
        <button type="button" className="btn btn-primary" onClick={() => openCustomer()}><Plus size={18} aria-hidden="true" />Nuevo cliente</button>
      </Encabezado>

      <div className="adm-toolbar">
        <Buscador value={query} onChange={(next) => { setQuery(next); setCustomerLimit(PAGE.customers) }} placeholder="Nombre, teléfono o correo…" label="Buscar cliente por nombre, teléfono o correo" />
      </div>

      {!filteredCustomers.length ? (
        data.customers.length ? (
          <Vacio icon={Users} title="Ningún cliente coincide">
            <p>Prueba con otro nombre o teléfono.</p>
            <button type="button" className="btn btn-secondary" onClick={() => setQuery('')}>Ver todos los clientes</button>
          </Vacio>
        ) : (
          <Vacio icon={Users} title="Todavía no hay clientes">
            <p>Los clientes se guardan solos cuando hacen un pedido. También puedes agregar uno a mano.</p>
            <button type="button" className="btn btn-primary" onClick={() => openCustomer()}><Plus size={18} aria-hidden="true" />Nuevo cliente</button>
          </Vacio>
        )
      ) : tabla ? (
        <div className="adm-card adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Teléfono</th>
                <th scope="col">Correo</th>
                <th scope="col">Dirección</th>
                <th scope="col"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((customer) => (
                <tr key={customer.id}>
                  <th scope="row"><strong>{customer.name}</strong>{customer.notes && <span className="adm-muted">{customer.notes}</span>}</th>
                  <td>{customer.phone ? <Contacto phone={customer.phone} name={customer.name} /> : <span className="adm-muted">Sin teléfono</span>}</td>
                  <td>{customer.email ? <a className="adm-link" href={`mailto:${customer.email}`}>{customer.email}</a> : <span className="adm-muted">Sin correo</span>}</td>
                  <td>{customer.address || <span className="adm-muted">Sin dirección</span>}</td>
                  <td>
                    <div className="adm-cell-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openCustomer(customer)}><Pencil size={15} aria-hidden="true" />Editar</button>
                      <button type="button" className="icon-btn icon-btn-sm icon-btn-line adm-icon-danger" title="Enviar a la papelera" aria-label={`Enviar a ${customer.name} a la papelera`} disabled={busy} onClick={() => trashCustomer(customer)}><Trash2 size={16} aria-hidden="true" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="adm-cards-grid">
          {visibles.map((customer) => (
            <li className="adm-card adm-customer" key={customer.id}>
              <div className="adm-customer-main">
                <span className="adm-avatar" aria-hidden="true">{customer.name.trim().charAt(0).toUpperCase()}</span>
                <div className="adm-customer-text">
                  <h2>{customer.name}</h2>
                  {customer.phone ? <Contacto phone={customer.phone} name={customer.name} /> : <span className="adm-muted">Sin teléfono</span>}
                  {customer.email && <a className="adm-customer-line adm-link" href={`mailto:${customer.email}`}><Mail size={15} aria-hidden="true" />{customer.email}</a>}
                  {customer.address && <span className="adm-customer-line"><MapPin size={15} aria-hidden="true" />{customer.address}</span>}
                  {customer.notes && <span className="adm-customer-line adm-muted">{customer.notes}</span>}
                </div>
              </div>
              <div className="adm-inline-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openCustomer(customer)}><Pencil size={15} aria-hidden="true" />Editar</button>
                <button type="button" className="btn btn-danger-soft btn-sm" disabled={busy} onClick={() => trashCustomer(customer)}><Trash2 size={15} aria-hidden="true" />Papelera</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <VerMas shown={visibles.length} total={filteredCustomers.length} noun="clientes" onMore={() => setCustomerLimit((limit) => limit + PAGE.customers)} />
    </>
  )
}
