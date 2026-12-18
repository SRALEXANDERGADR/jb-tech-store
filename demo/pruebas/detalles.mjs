// Detalles de la revisión de Ale: crédito de GADR, animaciones, garantías y fotos.
import { abrirNavegador, BASE } from './comun.mjs'
const nav = await abrirNavegador()
const ok = (nombre, pasa, detalle = '') => console.log(pasa ? 'PASA ' : 'FALLA', nombre, detalle)
for (const [tam, opciones] of Object.entries({ movil: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, pc: { viewport: { width: 1366, height: 768 } } })) {
  const ctx = await nav.newContext({ ...opciones, locale: 'es-DO' }); const p = await ctx.newPage(); const errores = []
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 160)) }); p.on('pageerror', (e) => errores.push(String(e).slice(0, 160)))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })

  // Animaciones: lo de abajo espera, entra de transparente a visible y nada se queda escondido.
  const esperando = await p.locator('#tienda .grid .pcard[data-espera]').count()
  const curva = await p.evaluate(() => new Promise((fin) => {
    const tarjeta = document.querySelector('#tienda .grid .pcard'); const valores = []; const t0 = performance.now()
    tarjeta.scrollIntoView({ block: 'center', behavior: 'instant' })
    const mirar = () => { valores.push(Number(getComputedStyle(tarjeta).opacity)); performance.now() - t0 < 1800 ? requestAnimationFrame(mirar) : fin(valores) }; mirar()
  }))
  ok(`[${tam}] los productos entran animados al llegar a la pantalla`, esperando > 0 && curva[0] === 0 && curva.at(-1) === 1 && curva.every((v, i) => i === 0 || v >= curva[i - 1] - 0.001), `${esperando} en espera; opacidad ${curva[0]} a ${curva.at(-1)}`)
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  const alto = await p.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < alto; y += 350) { await p.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y); await p.waitForTimeout(45) }
  await p.waitForTimeout(1000)
  const escondidos = await p.evaluate(() => [...document.querySelectorAll('[data-espera]')].filter((e) => !e.closest('.st-rail')).length)
  ok(`[${tam}] al recorrer la página no queda nada escondido`, escondidos === 0, `${escondidos} escondidos`)
  ok(`[${tam}] títulos, productos y textos terminan visibles`, await p.evaluate(() => [...document.querySelectorAll('.store .sec h2, .store .sec h3, .store .sec p, .store .grid .pcard, .store .ftr p')].every((e) => { let n = e; while (n && !n.closest?.('.st-rail')) { if (getComputedStyle(n).opacity === '0') return false; n = n.parentElement } return true })))

  // Crédito de GADR: medidas y colores de la tienda publicada.
  const credito = await p.evaluate(() => { const de = (s, seudo) => getComputedStyle(document.querySelector(s), seudo); return {
    texto: document.querySelector('.gadr-credit-text').textContent, enlace: document.querySelector('.gadr-credit').href, gris: de('.gadr-credit-text').color, signo: de('.gadr-mark-icon').color, punto: de('.gadr-mark-icon i').backgroundColor, nombre: de('.gadr-mark-word').color, net: de('.gadr-mark-word small').color, ancho: Math.round(document.querySelector('.gadr-credit').getBoundingClientRect().width), letra: document.fonts.check('800 13px "Inter GADR"') } })
  ok(`[${tam}] el crédito de GADR es el original`, credito.texto === 'Diseño y desarrollo de la tienda: GADR Net | gadrnet.com' && credito.enlace === 'https://gadrnet.com/' && credito.gris === 'rgb(119, 131, 156)' && credito.signo === 'rgb(216, 205, 176)' && credito.punto === 'rgb(178, 96, 60)' && credito.nombre === 'rgb(234, 240, 251)' && credito.net === 'rgb(159, 173, 144)' && credito.ancho === 298 && credito.letra, `${credito.ancho} px`)

  // Fotos de varias proporciones: enteras, sin deformar y con el hueco lleno.
  const fotos = await p.evaluate(() => [...document.querySelectorAll('.store .grid .pcard .gal-slide:first-child img')].filter((i) => /\.(jpg|webp)$/.test(i.src)).map((i) => ({ r: +(i.naturalWidth / i.naturalHeight).toFixed(2), entera: getComputedStyle(i).objectFit === 'contain', lleno: Boolean(i.previousElementSibling?.matches('.foto-fondo')) || /recorte/.test(i.src) || Math.abs(i.naturalWidth / i.naturalHeight - 1) < 0.04, cuadro: Math.abs(i.closest('.pcard-media').getBoundingClientRect().width - i.closest('.pcard-media').getBoundingClientRect().height) < 1.5 })))
  ok(`[${tam}] las fotos de distinta proporción salen enteras y sin franjas`, fotos.length > 2 && fotos.every((f) => f.entera && f.lleno && f.cuadro), `proporciones ${fotos.map((f) => f.r).join(', ')}`)

  // Garantía: la ficha solo la promete si el producto la tiene.
  const productos = await p.evaluate(() => [...document.querySelectorAll('.store .grid .pcard-name a')].map((a) => a.getAttribute('href')))
  let con = 0, sin = 0, mal = []
  for (const ruta of productos) {
    await p.goto(BASE + ruta, { waitUntil: 'load' }); await p.locator('.pd-specs').waitFor()
    const d = await p.evaluate(() => ({ etiqueta: [...document.querySelectorAll('.pd-status .badge')].some((e) => /Garantía/.test(e.textContent)), ventajas: document.querySelector('.pd-trust').textContent, fila: [...document.querySelectorAll('.pd-specs div')].find((e) => /Garantía/.test(e.textContent))?.querySelector('dd').textContent }))
    if (d.etiqueta) { con++; if (!/Garantía: /.test(d.ventajas) || /no tiene/.test(d.fila)) mal.push(ruta) } else { sin++; if (/garant/i.test(d.ventajas) || !/no tiene garantía/.test(d.fila)) mal.push(ruta) }
  }
  ok(`[${tam}] la ficha solo promete garantía si el producto la tiene`, con > 0 && sin > 0 && mal.length === 0, `${con} con garantía, ${sin} sin garantía ${mal.join(' ')}`)
  ok(`[${tam}] sin errores en la consola (detalles)`, errores.length === 0, errores.slice(0, 3).join(' | '))
  await ctx.close()
}
// Quien pide menos movimiento en su aparato lo ve todo quieto desde el principio.
const quieto = await nav.newPage({ reducedMotion: 'reduce' }); await quieto.goto(BASE + '/', { waitUntil: 'networkidle' })
ok('[accesibilidad] con «reducir movimiento» nada espera ni se esconde', (await quieto.locator('[data-espera]').count()) === 0)
await nav.close()
