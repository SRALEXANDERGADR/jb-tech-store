// Formulario para crear o editar un producto, por secciones: datos, foto,
// precio, opciones, existencia, garantía y cómo sale en la tienda.
import { Image as ImageIcon, LoaderCircle, Plus, TriangleAlert, Upload, X } from 'lucide-react'
import { lightPhoto } from '@/lib/ancho'
import { CATEGORIES } from '@/lib/store'
import type { Ctx } from './contexto'
import { WARRANTY_CHOICES, cents, emptyOption, money } from './modelo'
import type { ProductDraft } from './modelo'
import { Aviso, Campo, Formulario, useLast } from './piezas'

export function FormProducto({ ctx }: { ctx: Ctx }) {
  const { setEditing, uploading, uploadingVariant, updateOption, confirmRemoveOption, handleSaveProduct, handleImageChange, handleVariantImageChange, editingSum, editingOriginal, busy, error } = ctx
  const editing = useLast(ctx.editing)
  const set = (patch: Partial<ProductDraft>) => setEditing((current) => current && { ...current, ...patch })

  return (
    <Formulario
      open={Boolean(ctx.editing)}
      title={editing?.id ? 'Editar producto' : 'Nuevo producto'}
      subtitle={editing?.id ? editing.name : 'Al guardar se abre «Reponer» para registrar cuántas compraste.'}
      onClose={() => setEditing(null)}
      onSubmit={handleSaveProduct}
      busy={busy}
      submitLabel="Guardar producto"
      submitDisabled={uploading || Boolean(uploadingVariant)}
      error={ctx.editing ? error : ''}
      wide
    >
      {editing && <>
        <fieldset className="adm-fieldset">
          <legend>Datos</legend>
          <Campo label="Nombre"><input className="input" required value={editing.name} onChange={(event) => set({ name: event.target.value })} placeholder="Ej. Cover para iPhone 12" autoComplete="off" /></Campo>
          <Campo label="Categoría">
            <select className="select" value={editing.category} onChange={(event) => set({ category: event.target.value })}>
              {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </Campo>
          <Campo label="Descripción" optional><textarea className="textarea" rows={3} value={editing.description} onChange={(event) => set({ description: event.target.value })} /></Campo>
        </fieldset>

        <fieldset className="adm-fieldset">
          <legend>Foto principal</legend>
          <div className="adm-upload">
            <div className="adm-upload-preview" aria-busy={uploading}>
              {editing.image ? <img src={lightPhoto(editing.image, 640)} alt="Foto principal del producto" /> : <ImageIcon size={28} aria-hidden="true" />}
              {uploading && <span className="adm-upload-busy"><LoaderCircle size={24} className="spin" aria-hidden="true" /></span>}
            </div>
            <div className="adm-upload-side">
              <label className={`btn btn-secondary adm-file ${uploading ? 'is-disabled' : ''}`}>
                <Upload size={17} aria-hidden="true" />{uploading ? 'Subiendo la foto…' : editing.image ? 'Cambiar foto' : 'Subir foto'}
                <input type="file" accept="image/*" className="sr-only" onChange={handleImageChange} disabled={uploading} />
              </label>
              <p className="field-hint">La foto se achica sola antes de subir para que la tienda cargue rápido.</p>
            </div>
          </div>
        </fieldset>

        <fieldset className="adm-fieldset">
          <legend>Precio</legend>
          <div className="adm-grid-2">
            <Campo label="Precio de venta (RD$)"><input className="input num" required type="number" inputMode="decimal" min={0} step="0.01" value={editing.price} onChange={(event) => set({ price: event.target.value })} /></Campo>
            <Campo label="Precio anterior (RD$)" optional hint="Ponlo solo si está en oferta: sale tachado junto al precio."><input className="input num" type="number" inputMode="decimal" min={0} step="0.01" value={editing.originalPrice} onChange={(event) => set({ originalPrice: event.target.value })} /></Campo>
          </div>
          <p className="field-hint">Si las opciones de abajo tienen un precio distinto, se lo pones a cada una. Las que no tengan precio propio usan este.</p>
        </fieldset>

        <fieldset className="adm-fieldset">
          <legend>Opciones (colores, diseños o modelos)</legend>
          <p className="field-hint">Déjalo vacío si el producto es uno solo. Si en esta misma tarjeta hay varios (por ejemplo, 10 diseños de cover), agrégalos aquí: cada uno puede tener su foto, su precio y su cantidad.</p>
          {editing.options.length > 0 && (
            <label className="check adm-check-rich">
              <input type="checkbox" checked={editing.optionStock} onChange={(event) => set({ optionStock: event.target.checked })} />
              <span><b>Cada opción tiene su propia cantidad</b><small>Recomendado. Así sabes cuántas quedan de cada una, y cada compra y venta se cuenta por opción con su propio costo.</small></span>
            </label>
          )}
          {editing.options.map((option, index) => (
            <div className="adm-option" key={option.key}>
              <div className="adm-option-head">
                <label className="adm-option-thumb" aria-busy={uploadingVariant === option.key}>
                  {uploadingVariant === option.key ? <LoaderCircle size={20} className="spin" aria-hidden="true" /> : option.image ? <img src={lightPhoto(option.image, 640)} alt="" /> : <Upload size={18} aria-hidden="true" />}
                  <span className="sr-only">{option.image ? 'Cambiar la foto' : 'Subir una foto'} de {option.name || `la opción ${index + 1}`}</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(event) => handleVariantImageChange(option.key, event)} disabled={uploadingVariant === option.key} />
                </label>
                <Campo label={`Opción ${index + 1}`} className="adm-option-name"><input className="input" value={option.name} onChange={(event) => updateOption(option.key, { name: event.target.value })} placeholder="Ej. negro con amarillo" autoComplete="off" /></Campo>
                <button type="button" className="icon-btn adm-icon-danger" aria-label={`Quitar ${option.name || `la opción ${index + 1}`}`} title="Quitar opción" onClick={() => confirmRemoveOption(option)}><X size={20} aria-hidden="true" /></button>
              </div>
              <div className="adm-grid-2">
                <Campo label="Precio (RD$)" optional><input className="input num" type="number" inputMode="decimal" min={0} step="0.01" value={option.price} onChange={(event) => updateOption(option.key, { price: event.target.value })} placeholder={editing.price ? `Igual: ${money(cents(editing.price))}` : 'Igual al general'} /></Campo>
                {editing.optionStock && (
                  <Campo label="Cantidad" hint={!editing.id ? 'Se pone al reponer.' : undefined}><input className="input num" type="number" inputMode="numeric" min={0} value={editing.id ? option.stock : '0'} disabled={!editing.id} onChange={(event) => updateOption(option.key, { stock: event.target.value })} /></Campo>
                )}
              </div>
              <Campo label="Descripción de esta opción" optional><input className="input" value={option.description} onChange={(event) => updateOption(option.key, { description: event.target.value })} autoComplete="off" /></Campo>
              {option.image && <button type="button" className="adm-link adm-link-danger" onClick={() => updateOption(option.key, { image: '' })}>Quitar la foto de esta opción</button>}
            </div>
          ))}
          <button type="button" className="btn btn-secondary" onClick={() => setEditing((current) => current && { ...current, options: [...current.options, emptyOption()] })}><Plus size={17} aria-hidden="true" />Agregar opción</button>
        </fieldset>

        <fieldset className="adm-fieldset">
          <legend>Cantidad en existencia</legend>
          {!editing.id ? (
            <Aviso tone="neutral">Un producto nuevo empieza en 0. Al guardar se abre «Reponer» para que pongas cuántas compraste y a cuánto: así el costo queda registrado.</Aviso>
          ) : editing.optionStock && editing.options.length > 0 ? (
            <p className="adm-total-line">Total: <b className="num">{editingSum}</b> unidades (la suma de las opciones){editingOriginal && !editingOriginal.optionStock && editingOriginal.stock !== editingSum ? <span className="adm-total-warn"><TriangleAlert size={15} aria-hidden="true" />Antes había {editingOriginal.stock} en total: reparte esa cantidad entre las opciones.</span> : null}</p>
          ) : (
            <Campo label="Existencias"><input className="input num" required type="number" inputMode="numeric" min={0} value={editing.stock} onChange={(event) => set({ stock: event.target.value })} /></Campo>
          )}
          {editing.id && <p className="field-hint">Estos números solo corrigen el conteo (no suman dinero ni costo). Para mercancía nueva usa «Reponer».</p>}
        </fieldset>

        <fieldset className="adm-fieldset">
          <legend>Garantía</legend>
          <Campo label="Garantía de este producto" hint="Elige una de abajo o escribe otra. Si la dejas vacía, la ficha dirá «Consulta con nosotros las condiciones de garantía de este artículo»."><input className="input" value={editing.warranty} maxLength={60} onChange={(event) => set({ warranty: event.target.value })} placeholder="Ej. 30 días" autoComplete="off" /></Campo>
          <div className="adm-chips adm-chips-wrap" role="group" aria-label="Garantías más usadas">
            {WARRANTY_CHOICES.map((choice) => <button type="button" key={choice} className="chip" aria-pressed={(editing.warranty || 'Sin registrar') === choice} onClick={() => set({ warranty: choice === 'Sin registrar' ? '' : choice })}>{choice}</button>)}
          </div>
          <p className="field-hint">Sale en la tienda y en la factura de cada venta, con la fecha en que vence. En cada pedido se puede cambiar.</p>
        </fieldset>

        <fieldset className="adm-fieldset">
          <legend>En la tienda</legend>
          <label className="check adm-check-rich">
            <input type="checkbox" checked={editing.active} onChange={(event) => set({ active: event.target.checked })} />
            <span><b>Visible en la tienda</b><small>Si lo desmarcas, los clientes dejan de verlo, pero sigue aquí en el panel.</small></span>
          </label>
          <div className="adm-checks">
            <label className="check"><input type="checkbox" checked={editing.featured} onChange={(event) => set({ featured: event.target.checked })} />Destacado</label>
            <label className="check"><input type="checkbox" checked={editing.isNew} onChange={(event) => set({ isNew: event.target.checked })} />Nuevo</label>
            <label className="check"><input type="checkbox" checked={editing.bestSeller} onChange={(event) => set({ bestSeller: event.target.checked })} />Más vendido</label>
          </div>
        </fieldset>
      </>}
    </Formulario>
  )
}
