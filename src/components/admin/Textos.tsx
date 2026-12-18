// Textos de la tienda: un índice para saltar a cada grupo y el botón de
// guardar siempre a la vista.
import { Fragment } from 'react'
import { Check, ExternalLink } from 'lucide-react'
import { enlaceFacebook } from '@/lib/textosTienda'
import type { Ctx } from './contexto'
import { CONTENT_GROUPS } from './modelo'
import { Aviso, Campo, Encabezado } from './piezas'

const PROBLEMA_FACEBOOK = {
  vacio: 'Sin enlace, el botón de Facebook no sale en la tienda.',
  nombre: 'Esto es un nombre, no un enlace. El botón de Facebook no saldrá en la tienda hasta que pegues la dirección de la página.',
  'otro-sitio': 'Este enlace no es de Facebook. El botón no saldrá en la tienda hasta que pegues la dirección de la página.',
  'no-es-pagina': 'Este enlace es de Facebook, pero no lleva a una página. Abre tu página y copia la dirección desde ahí.',
}

/** Dice a dónde llevará el botón de Facebook, antes de guardar. */
function EstadoFacebook({ value }: { value: string }) {
  const { url, problema } = enlaceFacebook(value)
  if (problema) return <Aviso tone={problema === 'vacio' ? 'neutral' : 'warning'} role="status">{PROBLEMA_FACEBOOK[problema]}</Aviso>
  return (
    <Aviso tone="success" role="status">
      El botón llevará a <strong className="adm-enlace">{url}</strong>. Ábrelo para confirmar que es tu página.
      <a className="btn btn-secondary btn-sm adm-probar" href={url} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />Abrir y comprobar</a>
    </Aviso>
  )
}

export function Textos({ ctx }: { ctx: Ctx }) {
  const { data, contentDraft, setContentDraft, browserVoices, busy, handleSaveContent } = ctx
  const cambios = CONTENT_GROUPS.some((group) => group.fields.some((field) => (contentDraft[field.key] ?? '') !== (data.content[field.key] ?? '')))
  const set = (key: string, value: string) => setContentDraft((current) => ({ ...current, [key]: value }))
  const irA = (id: string) => {
    const destino = document.getElementById(`adm-textos-${id}`)
    destino?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    destino?.focus({ preventScroll: true })
  }

  return (
    <>
      <Encabezado title="Textos" subtitle="Lo que escribas aquí es lo que ven los clientes en la tienda." />

      <nav className="adm-chips adm-index" aria-label="Ir a un grupo de textos">
        {CONTENT_GROUPS.map((group) => <button type="button" className="chip" key={group.id} onClick={() => irA(group.id)}>{group.title}</button>)}
      </nav>

      <div className="adm-content">
        {CONTENT_GROUPS.map((group) => (
          <section className="adm-card adm-content-group" key={group.id} aria-labelledby={`adm-textos-${group.id}`}>
            <h2 id={`adm-textos-${group.id}`} tabIndex={-1}>{group.title}</h2>
            {group.fields.filter((field) => !field.showIf || field.showIf(contentDraft)).map((field) => (
              <Fragment key={field.key}>
              <Campo label={field.label} hint={field.hint}>
                {field.type === 'textarea'
                  ? <textarea className="textarea" rows={3} value={contentDraft[field.key] ?? ''} onChange={(event) => set(field.key, event.target.value)} />
                  : field.type === 'select'
                  ? <select className="select" value={contentDraft[field.key] ?? field.options?.[0]?.value ?? ''} onChange={(event) => set(field.key, event.target.value)}>
                      {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  : <input className="input" value={contentDraft[field.key] ?? ''} onChange={(event) => set(field.key, event.target.value)} autoComplete="off" />}
              </Campo>
              {field.key === 'facebook' && <EstadoFacebook value={contentDraft.facebook ?? ''} />}
              </Fragment>
            ))}
            {group.id === 'marca' && contentDraft.welcomeVoiceMode === 'texto' && (
              <Aviso tone="neutral">
                {browserVoices === null
                  ? 'Buscando voces en español en este navegador…'
                  : browserVoices.length === 0
                  ? 'Este navegador (el tuyo, ahora mismo) no tiene ninguna voz en español instalada.'
                  : browserVoices.length === 1
                  ? `Este navegador solo tiene una voz en español instalada: ${browserVoices[0]}. Por eso «Mujer» y «Hombre» apenas cambian el tono, no la voz. Para que suene distinto de verdad hay que instalar más voces en el teléfono (Ajustes, Voz a texto) o usar «Voz por audio» con un archivo mp3.`
                  : `Voces en español que este navegador tiene disponibles: ${browserVoices.join(', ')}.`}
              </Aviso>
            )}
          </section>
        ))}
      </div>

      {/* Solo sale cuando hay algo que guardar, para no tapar los campos. */}
      {(cambios || busy) && <div className="adm-savebar" role="region" aria-label="Guardar los textos">
        <span className="is-dirty">Tienes cambios sin guardar</span>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={handleSaveContent}><Check size={18} aria-hidden="true" />{busy ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>}
    </>
  )
}
