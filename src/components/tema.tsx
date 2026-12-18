// Apariencia clara, oscura o la del aparato, para la tienda y el panel.
//
// Cómo funciona:
//   · La preferencia se guarda solo en este aparato (localStorage, TEMA_KEY).
//     Si nadie ha elegido nada, se usa la clara.
//   · TEMA_SCRIPT va dentro del <head> (src/routes/__root.tsx) y pone el tema
//     ANTES de que se pinte la página: por eso no hay destello al cargar.
//   · Los colores de cada tema están en src/styles/base.css.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { Monitor, Moon, Sun } from 'lucide-react'

export type Tema = 'claro' | 'oscuro' | 'aparato'
const TEMA_KEY = 'jb-apariencia'
const OSCURO = '(prefers-color-scheme: dark)'

export const TEMA_SCRIPT = `(function(){try{var t=localStorage.getItem('${TEMA_KEY}');if(t==='oscuro'||(t==='aparato'&&matchMedia('${OSCURO}').matches))document.documentElement.setAttribute('data-tema','oscuro')}catch(e){}})()`

const oyentes = new Set<() => void>()
let guardado: Tema | null = null

function leer(): Tema {
  if (guardado) return guardado
  try {
    const value = localStorage.getItem(TEMA_KEY)
    guardado = value === 'oscuro' || value === 'aparato' ? value : 'claro'
  } catch { guardado = 'claro' }
  return guardado
}
const esOscuro = (tema: Tema) => tema === 'oscuro' || (tema === 'aparato' && window.matchMedia(OSCURO).matches)
function pintar() {
  const root = document.documentElement
  if (esOscuro(leer())) root.setAttribute('data-tema', 'oscuro')
  else root.removeAttribute('data-tema')
}

function elegir(tema: Tema) {
  const antes = esOscuro(leer())
  guardado = tema
  try { localStorage.setItem(TEMA_KEY, tema) } catch { /* sin almacenamiento: vale hasta cerrar la página */ }
  const aplicar = () => { pintar(); oyentes.forEach((avisar) => avisar()) }
  const suave = typeof document.startViewTransition === 'function' && antes !== esOscuro(tema) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (suave) document.startViewTransition(() => flushSync(aplicar))
  else aplicar()
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  return () => { oyentes.delete(avisar) }
}

/** Mantiene el tema al día si cambia el del aparato o si se elige en otra pestaña. */
export function useTema(): Tema {
  const tema = useSyncExternalStore(suscribir, leer, () => 'claro' as const)
  useEffect(() => {
    pintar()
    const media = window.matchMedia(OSCURO)
    const alCambiarAparato = () => pintar()
    const enOtraPestana = (event: StorageEvent) => {
      if (event.key !== TEMA_KEY && event.key !== null) return
      guardado = null
      pintar()
      oyentes.forEach((avisar) => avisar())
    }
    media.addEventListener('change', alCambiarAparato)
    window.addEventListener('storage', enOtraPestana)
    return () => { media.removeEventListener('change', alCambiarAparato); window.removeEventListener('storage', enOtraPestana) }
  }, [])
  return tema
}

const OPCIONES = [
  { id: 'claro' as const, label: 'Claro', icon: Sun },
  { id: 'oscuro' as const, label: 'Oscuro', icon: Moon },
  { id: 'aparato' as const, label: 'Automático', icon: Monitor },
]

/** Los tres botones de apariencia. Son casillas de opción de verdad: se
 * cambian con las flechas del teclado y el lector dice cuál está elegida. */
export function SelectorTema({ className = '', label = 'Apariencia' }: { className?: string; label?: string }) {
  const tema = useTema()
  const name = useId()
  return (
    <fieldset className={`tema-sel ${className}`}>
      <legend>{label}</legend>
      <div className="tema-sel-track">
        {OPCIONES.map(({ id, label: texto, icon: Icon }) => (
          <label key={id} title={id === 'aparato' ? 'Igual que tu teléfono o computadora' : undefined}>
            <input type="radio" name={name} value={id} checked={tema === id} onChange={() => elegir(id)} />
            <span><Icon size={16} aria-hidden="true" />{texto}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Botón discreto para el encabezado: abre el selector debajo. */
export function BotonTema({ className = '' }: { className?: string }) {
  const tema = useTema()
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const fuera = (event: PointerEvent) => { if (!wrap.current?.contains(event.target as Node)) setOpen(false) }
    const tecla = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); boton.current?.focus() } }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla) }
  }, [open])
  const Icon = (OPCIONES.find((item) => item.id === tema) ?? OPCIONES[0]).icon
  return (
    <div className={`tema-wrap ${className}`} ref={wrap}>
      <button ref={boton} type="button" className="icon-btn" aria-label="Cambiar la apariencia" title="Apariencia" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        <Icon size={20} aria-hidden="true" />
      </button>
      {open && <div className="tema-pop"><SelectorTema /></div>}
    </div>
  )
}
