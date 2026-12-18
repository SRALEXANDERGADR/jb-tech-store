// Ilustraciones propias para los productos de la prueba local. No son fotos
// de productos reales ni de ninguna marca: se dibujan aquí mismo, en SVG,
// con distintas proporciones y fondos para probar cómo se ven en la tienda.

export const COLORES = {
  negro: '#1d2026', blanco: '#f2f3f5', gris: '#9aa1ac', plateado: '#c9ced6', grafito: '#454a54',
  azul: '#2f6fe0', marino: '#1c3566', celeste: '#8cc4f2', rojo: '#d63a3a', vino: '#7a2238',
  rosado: '#f2a7c0', lila: '#b9a2e8', morado: '#6d4bc4', verde: '#2f9e6b', menta: '#9fdcc3',
  oliva: '#6b7a45', amarillo: '#f2c84b', naranja: '#f08a3c', arena: '#d9c6a5', cafe: '#7a573d',
  transparente: '#dfe6ee',
}

const hex = (c) => COLORES[c] || c
const mezcla = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [p(hex(a)), p(hex(b))]
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
const oscuro = (c, t = 0.28) => mezcla(c, '#000000', t)
const claro = (c, t = 0.35) => mezcla(c, '#ffffff', t)

const lente = (x, y, r = 13) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#0c1018" stroke="#39404d" stroke-width="3"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.22}" fill="#5b6b8a" opacity=".8"/>`

const DIBUJOS = {
  cover(c, { estilo = 'liso' } = {}) {
    const base = estilo === 'transparente' ? `<rect x="112" y="38" width="176" height="328" rx="36" fill="#ffffff" opacity=".55" stroke="${oscuro(c, 0.15)}" stroke-width="5"/>` : `<rect x="112" y="38" width="176" height="328" rx="36" fill="${hex(c)}"/>`
    const adorno = {
      liso: '',
      transparente: `<path d="M150 190 L250 330" stroke="#fff" stroke-width="10" opacity=".7" stroke-linecap="round"/>`,
      magsafe: `<circle cx="200" cy="232" r="52" fill="none" stroke="${claro(c, 0.55)}" stroke-width="9"/><rect x="195" y="292" width="10" height="34" rx="5" fill="${claro(c, 0.55)}"/>`,
      puntos: Array.from({ length: 15 }, (_, i) => `<circle cx="${146 + (i % 3) * 54}" cy="${176 + Math.floor(i / 3) * 40}" r="9" fill="${claro(c, 0.6)}"/>`).join(''),
      franja: `<rect x="112" y="210" width="176" height="46" fill="${claro(c, 0.55)}"/><rect x="112" y="268" width="176" height="14" fill="${oscuro(c, 0.3)}"/>`,
      ondas: `<path d="M112 230 q44 -40 88 0 t88 0 v136 h-176z" fill="${claro(c, 0.4)}" opacity=".9"/><path d="M112 280 q44 -40 88 0 t88 0 v60 q0 26 -30 26 h-116 q-30 0 -30 -26z" fill="${oscuro(c, 0.2)}" opacity=".7"/>`,
    }[estilo] || ''
    return `${base}<clipPath id="k"><rect x="112" y="38" width="176" height="328" rx="36"/></clipPath><g clip-path="url(#k)">${adorno}<rect x="112" y="38" width="70" height="328" fill="#fff" opacity=".1"/></g>
      <rect x="126" y="52" width="80" height="84" rx="22" fill="${estilo === 'transparente' ? '#cfd6df' : oscuro(c, 0.22)}"/>${lente(149, 76)}${lente(183, 76)}${lente(149, 112)}<circle cx="183" cy="110" r="5" fill="#f0e9c9"/>`
  },
  cable(c) {
    const trazo = (color) => `fill="none" stroke="${color}" stroke-width="13" stroke-linecap="round"`
    const s = trazo(hex(c))
    const punta = (x, y, g) => `<g transform="translate(${x} ${y}) rotate(${g})"><rect x="-12" y="-4" width="24" height="44" rx="7" fill="${claro(c, 0.75)}" stroke="${oscuro(c, 0.2)}" stroke-width="2"/><rect x="-7" y="38" width="14" height="16" rx="3" fill="#b9bfc9"/></g>`
    return `<ellipse cx="196" cy="206" rx="112" ry="82" ${s}/><ellipse cx="196" cy="206" rx="92" ry="64" ${trazo(oscuro(c, 0.12))}/><ellipse cx="196" cy="206" rx="72" ry="46" ${s}/>
      <path d="M296 246 C338 276 338 322 308 344" ${s}/><path d="M98 168 C56 140 62 96 96 78" ${s}/>${punta(304, 346, 40)}${punta(100, 76, 215)}`
  },
  cargador(c, { texto = '20 W' } = {}) {
    return `<rect x="170" y="52" width="14" height="58" rx="4" fill="#c2c8d1"/><rect x="216" y="52" width="14" height="58" rx="4" fill="#c2c8d1"/>
      <rect x="118" y="100" width="164" height="218" rx="34" fill="${hex(c)}"/><rect x="118" y="100" width="62" height="218" rx="30" fill="#fff" opacity=".16"/>
      <rect x="170" y="286" width="60" height="16" rx="8" fill="${oscuro(c, 0.45)}"/><text x="200" y="226" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="34" fill="${oscuro(c, 0.35)}" opacity=".7">${texto}</text>`
  },
  audifonos(c) {
    const bud = (x, g) => `<g transform="translate(${x} 150) rotate(${g})"><rect x="-9" y="6" width="18" height="74" rx="9" fill="${hex(c)}"/><ellipse cx="0" cy="0" rx="25" ry="29" fill="${hex(c)}"/><ellipse cx="-7" cy="-8" rx="9" ry="11" fill="#fff" opacity=".25"/><circle cx="6" cy="6" r="6" fill="${oscuro(c, 0.5)}"/></g>`
    return `<rect x="110" y="196" width="180" height="150" rx="52" fill="${hex(c)}"/><rect x="110" y="196" width="180" height="150" rx="52" fill="#fff" opacity=".1"/><path d="M112 244 h176" stroke="${oscuro(c, 0.3)}" stroke-width="3"/><circle cx="200" cy="270" r="5" fill="#57d38c"/>${bud(158, -14)}${bud(244, 14)}`
  },
  diadema(c) {
    const copa = (x) => `<rect x="${x}" y="186" width="74" height="132" rx="34" fill="${hex(c)}"/><rect x="${x + 12}" y="202" width="50" height="100" rx="24" fill="${oscuro(c, 0.3)}"/>`
    return `<path d="M108 214 C108 62 292 62 292 214" fill="none" stroke="${hex(c)}" stroke-width="22" stroke-linecap="round"/><path d="M134 150 C150 96 250 96 266 150" fill="none" stroke="${oscuro(c, 0.3)}" stroke-width="10" stroke-linecap="round"/>${copa(72)}${copa(254)}`
  },
  reloj(c, { hora = '10:09' } = {}) {
    return `<rect x="150" y="18" width="100" height="364" rx="30" fill="${hex(c)}"/><rect x="150" y="18" width="36" height="364" rx="18" fill="#fff" opacity=".12"/>
      <rect x="118" y="112" width="164" height="182" rx="44" fill="#232831"/><rect x="130" y="124" width="140" height="158" rx="34" fill="#0b0f16"/><rect x="282" y="176" width="10" height="34" rx="5" fill="#3a414d"/>
      <text x="200" y="208" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="38" fill="#fff">${hora}</text><path d="M158 240 h84" stroke="${claro(c === 'negro' ? 'azul' : c, 0.2)}" stroke-width="8" stroke-linecap="round"/><path d="M158 258 h52" stroke="#57d38c" stroke-width="8" stroke-linecap="round"/>`
  },
  powerbank(c, { texto = '20000 mAh' } = {}) {
    return `<rect x="104" y="60" width="192" height="290" rx="30" fill="${hex(c)}"/><rect x="104" y="60" width="70" height="290" rx="28" fill="#fff" opacity=".12"/>
      ${[0, 1, 2, 3].map((i) => `<circle cx="${164 + i * 24}" cy="104" r="6" fill="${i < 3 ? '#7fd0ff' : oscuro(c, 0.4)}"/>`).join('')}
      <text x="200" y="232" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="26" fill="${claro(c, 0.7)}" opacity=".85">${texto}</text><rect x="150" y="326" width="38" height="12" rx="6" fill="${oscuro(c, 0.5)}"/><rect x="212" y="326" width="38" height="12" rx="6" fill="${oscuro(c, 0.5)}"/>`
  },
  laptop(c) {
    return `<rect x="76" y="92" width="248" height="166" rx="14" fill="#1f242d"/><rect x="88" y="104" width="224" height="142" rx="6" fill="url(#pantalla)"/><path d="M88 214 q60 -50 112 -10 t112 -24 v66 h-224z" fill="#fff" opacity=".14"/>
      <path d="M44 262 h312 l-18 34 q-4 8 -14 8 h-248 q-10 0 -14 -8z" fill="${hex(c)}"/><rect x="164" y="262" width="72" height="9" rx="4" fill="${oscuro(c, 0.3)}"/>`
  },
  telefono(c) {
    return `<rect x="112" y="30" width="176" height="344" rx="38" fill="${hex(c)}"/><rect x="122" y="40" width="156" height="324" rx="30" fill="url(#pantalla)"/><rect x="170" y="52" width="60" height="16" rx="8" fill="#0b0f16"/>
      <path d="M122 268 q52 -60 100 -16 t56 -30 v112 q0 30 -30 30 h-96 q-30 0 -30 -30z" fill="#fff" opacity=".16"/><rect x="170" y="346" width="60" height="5" rx="2.5" fill="#fff" opacity=".8"/>`
  },
  control(c) {
    return `<path d="M96 150 q104 -34 208 0 q44 12 58 106 q10 72 -34 74 q-28 0 -58 -58 h-140 q-30 58 -58 58 q-44 -2 -34 -74 q14 -94 58 -106z" fill="${hex(c)}"/>
      <circle cx="140" cy="204" r="26" fill="${oscuro(c, 0.4)}"/><circle cx="140" cy="204" r="14" fill="${oscuro(c, 0.6)}"/><circle cx="236" cy="252" r="22" fill="${oscuro(c, 0.4)}"/>
      ${[[262, 180, '#f2c84b'], [290, 204, '#d63a3a'], [262, 228, '#2f9e6b'], [234, 204, '#2f6fe0']].map(([x, y, f]) => `<circle cx="${x}" cy="${y}" r="10" fill="${f}"/>`).join('')}<rect x="186" y="170" width="28" height="9" rx="4" fill="${oscuro(c, 0.5)}"/>`
  },
  bocina(c) {
    const malla = Array.from({ length: 77 }, (_, i) => `<circle cx="${134 + (i % 11) * 13.2}" cy="${150 + Math.floor(i / 11) * 22}" r="3.4" fill="${oscuro(c, 0.45)}"/>`).join('')
    return `<rect x="110" y="72" width="180" height="270" rx="60" fill="${hex(c)}"/><rect x="110" y="72" width="60" height="270" rx="40" fill="#fff" opacity=".12"/>${malla}<rect x="176" y="96" width="48" height="10" rx="5" fill="${claro(c, 0.5)}"/><path d="M270 110 q40 30 16 90" fill="none" stroke="${oscuro(c, 0.2)}" stroke-width="9" stroke-linecap="round"/>`
  },
  protector() {
    const hoja = (x, y, o) => `<rect x="${x}" y="${y}" width="150" height="290" rx="24" fill="#cfe6f7" opacity="${o}" stroke="#7fb4dc" stroke-width="3"/><path d="M${x + 26} ${y + 60} l60 -34 M${x + 26} ${y + 96} l96 -54" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".9"/>`
    return `${hoja(98, 68, 0.75)}${hoja(152, 44, 0.9)}<circle cx="227" cy="62" r="6" fill="#5c8fb8"/>`
  },
  caja(c, { texto = 'SSD' } = {}) {
    return `<rect x="96" y="120" width="208" height="160" rx="22" fill="${hex(c)}"/><rect x="96" y="120" width="208" height="54" rx="22" fill="#fff" opacity=".12"/><text x="200" y="232" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="40" fill="${claro(c, 0.72)}">${texto}</text><circle cx="276" cy="146" r="5" fill="#7fd0ff"/><rect x="178" y="280" width="44" height="12" rx="4" fill="${oscuro(c, 0.4)}"/>`
  },
  mouse(c) {
    return `<path d="M200 60 c66 0 92 60 92 132 c0 92 -40 148 -92 148 s-92 -56 -92 -148 c0 -72 26 -132 92 -132z" fill="${hex(c)}"/><path d="M200 60 v112" stroke="${oscuro(c, 0.4)}" stroke-width="4"/><rect x="191" y="98" width="18" height="42" rx="9" fill="${oscuro(c, 0.5)}"/><path d="M132 150 q-22 80 20 156" fill="none" stroke="#fff" stroke-width="10" opacity=".18" stroke-linecap="round"/>`
  },
  teclado(c) {
    const tonos = ['#2f6fe0', '#6d4bc4', '#d63a3a', '#f08a3c', '#2f9e6b']
    const teclas = Array.from({ length: 48 }, (_, i) => `<rect x="${70 + (i % 12) * 22}" y="${150 + Math.floor(i / 12) * 26}" width="18" height="20" rx="4" fill="${claro(c, 0.2)}" stroke="${tonos[(i % 12 + Math.floor(i / 12)) % 5]}" stroke-width="1.6"/>`).join('')
    return `<rect x="52" y="128" width="296" height="134" rx="16" fill="${hex(c)}"/>${teclas}`
  },
  bombillo(c) {
    return `<path d="M200 56 c64 0 104 46 104 100 c0 46 -30 70 -44 108 h-120 c-14 -38 -44 -62 -44 -108 c0 -54 40 -100 104 -100z" fill="${claro(c, 0.2)}"/><path d="M152 150 q48 -70 96 0" fill="none" stroke="#fff" stroke-width="8" opacity=".6" stroke-linecap="round"/><rect x="146" y="264" width="108" height="62" rx="12" fill="#c2c8d1"/><path d="M146 286 h108 M146 306 h108" stroke="#8d95a1" stroke-width="5"/><rect x="176" y="326" width="48" height="18" rx="8" fill="#5c6470"/>`
  },
  aro(c) {
    return `<circle cx="200" cy="140" r="92" fill="none" stroke="#fff7df" stroke-width="26"/><circle cx="200" cy="140" r="92" fill="none" stroke="${hex(c)}" stroke-width="5"/><circle cx="200" cy="140" r="106" fill="none" stroke="${hex(c)}" stroke-width="5"/><rect x="182" y="110" width="36" height="62" rx="8" fill="#1f242d"/><path d="M200 246 v60 M200 306 l-64 66 M200 306 l64 66 M200 306 v66" stroke="${hex(c)}" stroke-width="10" stroke-linecap="round"/>`
  },
  hub(c) {
    return `<rect x="70" y="170" width="220" height="74" rx="18" fill="${hex(c)}"/><rect x="70" y="170" width="220" height="24" rx="12" fill="#fff" opacity=".14"/>${[0, 1, 2, 3].map((i) => `<rect x="${92 + i * 46}" y="218" width="30" height="12" rx="3" fill="${oscuro(c, 0.55)}"/>`).join('')}<path d="M290 206 q52 0 52 -52 v-34" fill="none" stroke="${oscuro(c, 0.2)}" stroke-width="10" stroke-linecap="round"/><rect x="328" y="88" width="28" height="36" rx="7" fill="${claro(c, 0.5)}"/>`
  },
  soporte(c) {
    return `<circle cx="200" cy="170" r="84" fill="${hex(c)}"/><circle cx="200" cy="170" r="54" fill="none" stroke="${claro(c, 0.45)}" stroke-width="10"/><circle cx="200" cy="170" r="18" fill="${oscuro(c, 0.4)}"/><rect x="186" y="246" width="28" height="64" rx="10" fill="${oscuro(c, 0.25)}"/><rect x="130" y="302" width="140" height="42" rx="18" fill="${hex(c)}"/>`
  },
  correa(c) {
    return `<rect x="162" y="24" width="76" height="352" rx="30" fill="${hex(c)}"/><rect x="162" y="24" width="26" height="352" rx="13" fill="#fff" opacity=".14"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="200" cy="${262 + i * 22}" r="5" fill="${oscuro(c, 0.45)}"/>`).join('')}<rect x="150" y="150" width="100" height="26" rx="9" fill="#b9bfc9"/>`
  },
}

const FONDOS = {
  blanco: ['#ffffff', '#ffffff'],
  gris: ['#f6f7f9', '#e6e9ee'],
  calido: ['#fbf6ee', '#efe4d2'],
  noche: ['#2a3040', '#141821'],
}

/** Devuelve el SVG completo de una foto de producto.
 * proporcion: '1:1' | '3:4' | '4:3'. fondo: blanco | gris | calido | noche | tinte. */
export function foto(tipo, color = 'negro', { proporcion = '1:1', fondo = 'gris', ...resto } = {}) {
  const [ancho, alto] = { '1:1': [800, 800], '3:4': [750, 1000], '4:3': [1000, 750] }[proporcion]
  const [f1, f2] = fondo === 'tinte' ? [claro(color, 0.86), claro(color, 0.66)] : FONDOS[fondo] || FONDOS.gris
  const lado = Math.min(ancho, alto) * 0.86
  const escala = lado / 400
  const dx = (ancho - lado) / 2
  const dy = (alto - lado) / 2
  const cuerpo = (DIBUJOS[tipo] || DIBUJOS.caja)(color, resto)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">
<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${f1}"/><stop offset="1" stop-color="${f2}"/></linearGradient>
<linearGradient id="pantalla" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b8df5"/><stop offset=".55" stop-color="#7c5ce0"/><stop offset="1" stop-color="#f08a8a"/></linearGradient>
<filter id="difuso" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="9"/></filter></defs>
<rect width="${ancho}" height="${alto}" fill="url(#f)"/>
<g transform="translate(${dx} ${dy}) scale(${escala})"><ellipse cx="200" cy="376" rx="120" ry="11" fill="#000" opacity="${fondo === 'noche' ? 0.5 : 0.16}" filter="url(#difuso)"/>${cuerpo}</g></svg>`
}
