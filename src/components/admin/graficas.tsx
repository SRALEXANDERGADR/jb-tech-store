// Gráficas del panel, dibujadas a mano en SVG y HTML (sin librerías).
// Reglas: un tono por serie, barras finas ancladas a la base, ejes discretos,
// el número exacto al pasar el cursor, tocar o usar las flechas del teclado,
// y siempre una tabla con los mismos datos («Ver los números»).
// Colores validados para daltonismo: azul #1f5eff, aguamarina #0e9384 y
// naranja quemado #c2410c (variables --adm-serie-1/2/3 en admin.css).
import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { money } from './modelo'
import type { DiaVentas, MasVendido, MesVentas } from './cuentas'

const SERIE_1 = 'var(--adm-serie-1)'
const SERIE_2 = 'var(--adm-serie-2)'
const SERIE_3 = 'var(--adm-serie-3)'

const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)
const diaCorto = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short' })
const diaConSemana = new Intl.DateTimeFormat('es-DO', { weekday: 'short', day: 'numeric', month: 'short' })
const mesCorto = new Intl.DateTimeFormat('es-DO', { month: 'short' })
const mesLargo = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric' })

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [ancho, setAncho] = useState(0)
  useEffect(() => {
    const nodo = ref.current
    if (!nodo) return
    const medir = () => setAncho(Math.round(nodo.clientWidth))
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(nodo)
    return () => observador.disconnect()
  }, [])
  return [ref, ancho] as const
}

/** Sube un número al próximo valor «redondo» para que el eje se lea fácil. */
function techoBonito(valor: number) {
  if (valor <= 0) return 100
  const potencia = Math.pow(10, Math.floor(Math.log10(valor)))
  const fraccion = valor / potencia
  const paso = fraccion <= 1 ? 1 : fraccion <= 2 ? 2 : fraccion <= 2.5 ? 2.5 : fraccion <= 4 ? 4 : fraccion <= 5 ? 5 : fraccion <= 8 ? 8 : 10
  return paso * potencia
}

/** Número corto para el eje: 500, 2.5 mil, 12 mil, 1.2 M (en pesos). */
function textoEje(centavos: number) {
  const pesos = centavos / 100
  const absoluto = Math.abs(pesos)
  const corto = (numero: number) => numero.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (absoluto >= 1_000_000) return `${corto(pesos / 1_000_000)} M`
  if (absoluto >= 1_000) return `${corto(pesos / 1_000)} mil`
  return corto(pesos)
}

/** Barra con la punta redondeada y la base recta, pegada a la línea del cero. */
function trazoBarra(x: number, ancho: number, base: number, punta: number) {
  const alto = Math.abs(base - punta)
  const radio = Math.min(4, ancho / 2, alto)
  const signo = punta < base ? 1 : -1 // hacia arriba (positivo) o hacia abajo (negativo)
  return `M${x},${base} V${punta + radio * signo} Q${x},${punta} ${x + radio},${punta} H${x + ancho - radio} Q${x + ancho},${punta} ${x + ancho},${punta + radio * signo} V${base} Z`
}

type Serie = { nombre: string; color: string; valores: number[] }
type BarrasProps = {
  /** Lo que lee un lector de pantalla al llegar a la gráfica. */
  descripcion: string
  series: Serie[]
  /** Título de cada barra en el recuadro (ej. «jue, 17 dic»). */
  titulos: string[]
  /** Texto debajo de cada barra en el eje. */
  etiquetas: string[]
  verEtiqueta: (indice: number) => boolean
  /** Línea extra del recuadro (ej. «2 ventas»). */
  detalle?: (indice: number) => string
  alto?: number
}

function Barras({ descripcion, series, titulos, etiquetas, verEtiqueta, detalle, alto = 200 }: BarrasProps) {
  const [ref, ancho] = useAncho<HTMLDivElement>()
  const [activo, setActivo] = useState<number | null>(null)
  const cantidad = titulos.length
  const todos = series.flatMap((serie) => serie.valores)
  const maximo = techoBonito(Math.max(0, ...todos) / 100) * 100
  const menor = Math.min(0, ...todos)
  const minimo = menor < 0 ? -techoBonito(-menor / 100) * 100 : 0
  const margen = { arriba: 12, derecha: 4, abajo: 24, izquierda: 46 }
  const W = Math.max(ancho, 240)
  const H = alto
  const anchoZona = W - margen.izquierda - margen.derecha
  const altoZona = H - margen.arriba - margen.abajo
  const y = (valor: number) => margen.arriba + altoZona * (1 - (valor - minimo) / (maximo - minimo))
  const casilla = anchoZona / cantidad
  const separacion = series.length > 1 ? 2 : 0
  const grupo = Math.max(2, Math.min(casilla - 2, series.length > 1 ? 36 : 22))
  const anchoBarra = Math.max(2, (grupo - separacion * (series.length - 1)) / series.length)
  const marcas = minimo < 0 ? [minimo, 0, maximo] : [0, maximo / 2, maximo]
  const xCasilla = (indice: number) => margen.izquierda + casilla * indice

  const indiceDesde = (event: PointerEvent<HTMLDivElement>) => {
    const caja = event.currentTarget.getBoundingClientRect()
    const dentro = event.clientX - caja.left - margen.izquierda
    return Math.min(cantidad - 1, Math.max(0, Math.floor(dentro / casilla)))
  }
  const alTeclear = (event: KeyboardEvent<HTMLDivElement>) => {
    const actual = activo ?? cantidad - 1
    if (event.key === 'ArrowLeft') { event.preventDefault(); setActivo(Math.max(0, actual - 1)) }
    else if (event.key === 'ArrowRight') { event.preventDefault(); setActivo(Math.min(cantidad - 1, actual + 1)) }
    else if (event.key === 'Home') { event.preventDefault(); setActivo(0) }
    else if (event.key === 'End') { event.preventDefault(); setActivo(cantidad - 1) }
    else if (event.key === 'Escape') setActivo(null)
  }

  const lineasRecuadro = activo === null ? 0 : series.length + (detalle?.(activo) ? 1 : 0)
  const altoRecuadro = 30 + 18 * lineasRecuadro
  const puntaActiva = activo === null ? 0 : Math.min(...series.map((serie) => y(Math.max(0, serie.valores[activo]))))
  const leido = activo === null ? '' : `${titulos[activo]}: ${series.map((serie) => `${serie.nombre} ${money(serie.valores[activo])}`).join(', ')}${detalle?.(activo) ? `, ${detalle(activo)}` : ''}`

  return (
    <div
      ref={ref}
      className="adm-chart"
      role="group"
      tabIndex={0}
      aria-label={`${descripcion} Usa las flechas izquierda y derecha para recorrer los valores.`}
      onPointerMove={(event) => { if (event.pointerType === 'mouse') setActivo(indiceDesde(event)) }}
      onPointerDown={(event) => setActivo(indiceDesde(event))}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActivo(null) }}
      onFocus={(event) => { if (event.target === event.currentTarget && activo === null && event.currentTarget.matches(':focus-visible')) setActivo(cantidad - 1) }}
      onBlur={() => setActivo(null)}
      onKeyDown={alTeclear}
    >
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        {activo !== null && <rect className="adm-chart-band" x={xCasilla(activo)} y={margen.arriba} width={casilla} height={altoZona} rx={4} />}
        {marcas.map((marca) => (
          <g key={marca}>
            <line className={marca === 0 ? 'adm-chart-base' : 'adm-chart-grid'} x1={margen.izquierda} x2={W - margen.derecha} y1={Math.round(y(marca)) + 0.5} y2={Math.round(y(marca)) + 0.5} />
            <text x={margen.izquierda - 8} y={y(marca)} textAnchor="end" dominantBaseline="middle">{textoEje(marca)}</text>
          </g>
        ))}
        {titulos.map((_, indice) => {
          const inicio = xCasilla(indice) + (casilla - grupo) / 2
          return (
            <g key={indice} opacity={activo === null || activo === indice ? 1 : 0.5}>
              {series.map((serie, numero) => {
                const valor = serie.valores[indice]
                if (!valor) return null
                return <path key={serie.nombre} d={trazoBarra(inicio + numero * (anchoBarra + separacion), anchoBarra, y(0), y(valor))} fill={serie.color} />
              })}
            </g>
          )
        })}
        {etiquetas.map((etiqueta, indice) => {
          if (!verEtiqueta(indice)) return null
          const alFinal = indice === cantidad - 1 && cantidad > 12
          return <text key={indice} x={alFinal ? xCasilla(indice) + casilla : xCasilla(indice) + casilla / 2} y={H - 6} textAnchor={alFinal ? 'end' : 'middle'}>{etiqueta}</text>
        })}
      </svg>
      {activo !== null && (
        <div className="adm-chart-tip" style={{ left: Math.min(W - 82, Math.max(82, xCasilla(activo) + casilla / 2)), top: Math.max(altoRecuadro, puntaActiva - 6) }}>
          <strong>{titulos[activo]}</strong>
          {series.map((serie) => (
            <span key={serie.nombre}>
              {series.length > 1 && <i style={{ background: serie.color }} />}
              {series.length > 1 && `${serie.nombre} `}<b className="num">{money(serie.valores[activo])}</b>
            </span>
          ))}
          {detalle?.(activo) && <span>{detalle(activo)}</span>}
        </div>
      )}
      <p className="sr-only" aria-live="polite">{leido}</p>
    </div>
  )
}

function Leyenda({ series }: { series: Array<{ nombre: string; color: string }> }) {
  return <ul className="adm-legend">{series.map((serie) => <li key={serie.nombre}><i style={{ background: serie.color }} aria-hidden="true" />{serie.nombre}</li>)}</ul>
}

function TablaDatos({ children }: { children: ReactNode }) {
  return <details className="adm-chart-data"><summary>Ver los números</summary><div className="adm-chart-data-scroll">{children}</div></details>
}

/** Ventas pagadas de cada día de los últimos 30 días. */
export function VentasDiarias({ dias }: { dias: DiaVentas[] }) {
  const total = dias.reduce((sum, dia) => sum + dia.total, 0)
  const pedidos = dias.reduce((sum, dia) => sum + dia.pedidos, 0)
  const conVentas = dias.filter((dia) => dia.pedidos > 0)
  return (
    <section className="adm-card adm-chart-card" aria-labelledby="adm-ventas-dia">
      <header className="adm-chart-head">
        <div>
          <h2 id="adm-ventas-dia">Ventas de los últimos 30 días</h2>
          <p className="adm-muted">Pedidos ya pagados, en RD$</p>
        </div>
        <p className="adm-chart-total"><strong className="num">{money(total)}</strong><span>{pedidos === 1 ? '1 venta' : `${pedidos} ventas`}</span></p>
      </header>
      {pedidos === 0 ? (
        <p className="adm-chart-empty">Todavía no hay ventas pagadas en estos 30 días. Cuando marques un pedido como «Pagado», aparece aquí.</p>
      ) : <>
        <Barras
          descripcion={`Ventas pagadas por día, últimos 30 días. Total ${money(total)} en ${pedidos} ventas.`}
          series={[{ nombre: 'Ventas', color: SERIE_1, valores: dias.map((dia) => dia.total) }]}
          titulos={dias.map((dia) => mayuscula(diaConSemana.format(dia.fecha)))}
          etiquetas={dias.map((dia) => diaCorto.format(dia.fecha))}
          verEtiqueta={(indice) => (dias.length - 1 - indice) % 7 === 0}
          detalle={(indice) => (dias[indice].pedidos === 1 ? '1 venta' : `${dias[indice].pedidos} ventas`)}
        />
        <TablaDatos>
          <table>
            <thead><tr><th scope="col">Día</th><th scope="col">Ventas</th><th scope="col">Total</th></tr></thead>
            <tbody>{[...conVentas].reverse().map((dia) => <tr key={dia.fecha.getTime()}><th scope="row">{mayuscula(diaConSemana.format(dia.fecha))}</th><td className="num">{dia.pedidos}</td><td className="num">{money(dia.total)}</td></tr>)}</tbody>
          </table>
          <p className="adm-muted">Los días que no salen no tuvieron ventas pagadas.</p>
        </TablaDatos>
      </>}
    </section>
  )
}

/** Lo vendido y lo ganado en cada uno de los últimos meses. */
export function VentasMensuales({ meses }: { meses: MesVentas[] }) {
  const hayDatos = meses.some((mes) => mes.pedidos > 0)
  const series = [
    { nombre: 'Ventas', color: SERIE_1, valores: meses.map((mes) => mes.ventas) },
    { nombre: 'Ganancia', color: SERIE_2, valores: meses.map((mes) => mes.ganancia) },
  ]
  return (
    <section className="adm-card adm-chart-card" aria-labelledby="adm-ventas-mes">
      <header className="adm-chart-head">
        <div>
          <h2 id="adm-ventas-mes">Ventas y ganancia por mes</h2>
          <p className="adm-muted">Últimos {meses.length} meses, pedidos ya pagados, en RD$</p>
        </div>
        <Leyenda series={series} />
      </header>
      {!hayDatos ? (
        <p className="adm-chart-empty">Todavía no hay ventas pagadas en estos meses.</p>
      ) : <>
        <Barras
          descripcion={`Ventas y ganancia por mes, últimos ${meses.length} meses.`}
          series={series}
          titulos={meses.map((mes) => mayuscula(mesLargo.format(mes.fecha)))}
          etiquetas={meses.map((mes) => mesCorto.format(mes.fecha).replace('.', ''))}
          verEtiqueta={() => true}
          detalle={(indice) => (meses[indice].pedidos === 1 ? '1 venta' : `${meses[indice].pedidos} ventas`)}
          alto={220}
        />
        <TablaDatos>
          <table>
            <thead><tr><th scope="col">Mes</th><th scope="col">Ventas</th><th scope="col">Vendido</th><th scope="col">Ganancia</th></tr></thead>
            <tbody>{[...meses].reverse().map((mes) => <tr key={mes.fecha.getTime()}><th scope="row">{mayuscula(mesLargo.format(mes.fecha))}</th><td className="num">{mes.pedidos}</td><td className="num">{money(mes.ventas)}</td><td className="num">{money(mes.ganancia)}</td></tr>)}</tbody>
          </table>
        </TablaDatos>
      </>}
    </section>
  )
}

/** Los productos con más unidades vendidas: barras con su número al lado. */
export function MasVendidos({ filas }: { filas: MasVendido[] }) {
  const mayor = Math.max(1, ...filas.map((fila) => fila.unidades))
  return (
    <section className="adm-card adm-chart-card" aria-labelledby="adm-mas-vendidos">
      <header className="adm-chart-head">
        <div>
          <h2 id="adm-mas-vendidos">Lo que más se vende</h2>
          <p className="adm-muted">Unidades pagadas en los últimos 30 días</p>
        </div>
      </header>
      {!filas.length ? (
        <p className="adm-chart-empty">Cuando haya ventas pagadas, aquí salen los productos que más se mueven.</p>
      ) : (
        <ol className="adm-rank">
          {filas.map((fila) => (
            <li key={fila.id}>
              <div className="adm-rank-row">
                <span className="adm-rank-name">{fila.nombre}</span>
                <span className="adm-rank-value num"><b>{fila.unidades}</b> {fila.unidades === 1 ? 'unidad' : 'unidades'} · {money(fila.total)}</span>
              </div>
              <div className="adm-rank-track" aria-hidden="true"><span style={{ width: `${Math.max(2, (fila.unidades / mayor) * 100)}%` }} /></div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** `serie`: el color de esa parte (siempre el mismo para la misma parte). */
export type ParteReparto = { nombre: string; valor: number; nota?: string; serie: 1 | 2 | 3 }

/** Cómo se divide la ganancia: una sola barra partida y la lista con cada
 * parte. Si alguna parte es negativa no se dibuja la barra (no se puede
 * partir algo en trozos negativos): queda solo la lista con los números. */
export function RepartoGanancia({ partes }: { partes: ParteReparto[] }) {
  const color = (parte: ParteReparto) => (parte.serie === 1 ? SERIE_1 : parte.serie === 2 ? SERIE_2 : SERIE_3)
  const total = partes.reduce((sum, parte) => sum + parte.valor, 0)
  const dibujable = total > 0 && partes.every((parte) => parte.valor >= 0)
  // Porcentajes enteros que suman 100: se redondea hacia abajo y los puntos que
  // faltan van a las partes con el resto más grande (solo es la etiqueta).
  const porcentajes = partes.map((parte) => (dibujable ? Math.floor((parte.valor / total) * 100) : 0))
  if (dibujable) {
    const porResto = partes
      .map((parte, index) => ({ index, resto: (parte.valor / total) * 100 - porcentajes[index] }))
      .sort((a, b) => b.resto - a.resto)
    const faltan = 100 - porcentajes.reduce((sum, value) => sum + value, 0)
    for (let i = 0; i < faltan && i < porResto.length; i += 1) porcentajes[porResto[i].index] += 1
  }
  return (
    <div className="adm-split">
      {dibujable && (
        <div className="adm-split-bar" aria-hidden="true">
          {partes.map((parte) => (parte.valor > 0 ? <span key={parte.nombre} style={{ flexGrow: parte.valor, background: color(parte) }} /> : null))}
        </div>
      )}
      <ul className="adm-split-list">
        {partes.map((parte, index) => (
          <li key={parte.nombre}>
            <i style={{ background: color(parte) }} aria-hidden="true" />
            <span className="adm-split-name">{parte.nombre}{parte.nota && <small>{parte.nota}</small>}</span>
            <b className="num">{money(parte.valor)}</b>
            {dibujable && <span className="adm-split-pct num">{porcentajes[index]}%</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
