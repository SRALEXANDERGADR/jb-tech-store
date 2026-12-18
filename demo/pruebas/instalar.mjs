// «Instalar la app»: la ventana del navegador cuando se puede y, si no, los
// pasos de cada aparato. Los teléfonos son simulados (solo cambia cómo se
// presenta el navegador); el iPhone de verdad hay que probarlo aparte.
//   node demo/pruebas/instalar.mjs [carpeta para las capturas]
import { abrirNavegador, BASE, clavePanel } from './comun.mjs'
const capturas = process.argv[2]
const b = await abrirNavegador()
const ok = (nombre, pasa, detalle = '') => console.log(pasa ? 'PASA ' : 'FALLA', nombre, detalle)
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'
const movil = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, pc = { viewport: { width: 1366, height: 768 } }
const CASOS = [
  ['iphone-safari', { ...movil, userAgent: `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1` }, ['Compartir', 'Agregar a Inicio', 'Abrir como app web', 'Editar acciones']],
  ['iphone-chrome', { ...movil, userAgent: `${IPHONE} CriOS/159.0.0.0 Mobile/15E148 Safari/604.1` }, ['Compartir', 'No está en los tres puntos', 'Agregar a Inicio', 'Agregar a la pantalla principal', 'Editar acciones', 'iOS 16.4']],
  ['iphone-instagram', { ...movil, userAgent: `${IPHONE} Mobile/15E148 Instagram 400.0.0` }, ['dentro de otra app', 'Safari', 'Copiar el enlace']],
  ['android-chrome', { ...movil, userAgent: `${ANDROID} Chrome/159.0.0.0 Mobile Safari/537.36` }, ['Instalar y crear acceso directo']],
  ['android-samsung', { ...movil, viewport: { width: 320, height: 640 }, userAgent: `${ANDROID} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36` }, ['pantalla de inicio']],
  ['pc-chrome', { ...pc, userAgent: WINDOWS }, ['Transmitir, guardar y compartir', 'Instalar página como app', 'Crear acceso directo']],
  ['pc-edge', { ...pc, userAgent: `${WINDOWS} Edg/159.0.0.0` }, ['Más herramientas', 'Aplicaciones']],
]
const abrirMenu = async (p) => { await p.locator('.store button[aria-label*="menú" i]').first().click(); await p.waitForSelector('.st-menu[data-state="open"], .layer[data-state="open"]'); await p.waitForTimeout(350) }
const boton = (p) => p.locator('.layer[data-state="open"] button', { hasText: 'Instalar la app' })
const hoja = (p) => p.locator('.layer[data-state="open"]', { hasText: 'JB Tech Store' }).filter({ has: p.locator('.inst-pasos') })

for (const [nombre, opciones, textos] of CASOS) {
  const ctx = await b.newContext({ ...opciones, locale: 'es-DO' }); const p = await ctx.newPage(); p.setDefaultTimeout(9000); const errores = []
  p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 160)) })
  await p.goto(BASE, { waitUntil: 'networkidle' }); await abrirMenu(p)
  if (capturas && nombre === 'iphone-safari') { await boton(p).scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await p.screenshot({ path: `${capturas}/inst-menu.png` }) }
  await boton(p).click(); await hoja(p).waitFor(); await p.waitForTimeout(450)
  const texto = await hoja(p).innerText(); const faltan = textos.filter((t) => !texto.includes(t))
  const cabe = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.inst-body *')].every((e) => { const r = e.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1 }))
  ok(`[${nombre}] el menú abre los pasos correctos y caben en la pantalla`, !faltan.length && cabe && !errores.length, [faltan.join(', '), cabe ? '' : 'se sale', ...errores].filter(Boolean).join(' | '))
  if (capturas) await p.screenshot({ path: `${capturas}/inst-${nombre}.png` })
  if (nombre === 'iphone-safari') { await p.goBack(); await p.waitForTimeout(500); ok('«atrás» cierra los pasos y sigue en la tienda', await p.locator('.inst-pasos').count() === 0 && p.url().startsWith(BASE)) }
  await ctx.close()
}

// Si el navegador ofrece instalar, se abre su ventana, sin pasos.
{
  const ctx = await b.newContext({ ...movil, locale: 'es-DO' }); const p = await ctx.newPage(); p.setDefaultTimeout(9000)
  await p.goto(BASE, { waitUntil: 'networkidle' })
  await p.evaluate(() => { window.__veces = 0; const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.__veces++ }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); window.__cancelado = e.defaultPrevented })
  await abrirMenu(p); await boton(p).click(); await p.waitForTimeout(600)
  ok('en Chrome y Edge abre la ventana de instalar del navegador', await p.evaluate(() => window.__veces === 1 && !window.__cancelado) && await p.locator('.inst-pasos').count() === 0)
  await p.evaluate(() => window.dispatchEvent(new Event('appinstalled'))); await abrirMenu(p)
  ok('al quedar instalada, la opción sale del menú', await boton(p).count() === 0)
  await ctx.close()
}
// Dentro de la app ya instalada no se ofrece.
{
  const ctx = await b.newContext({ ...movil, locale: 'es-DO' }); const p = await ctx.newPage()
  await p.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }) })
  await p.goto(BASE, { waitUntil: 'networkidle' }); await abrirMenu(p)
  ok('dentro de la app instalada no se ofrece otra vez', await boton(p).count() === 0)
  await ctx.close()
}
// El panel enseña los pasos del iPhone, no los de Chrome.
{
  const ctx = await b.newContext({ ...CASOS[0][1], locale: 'es-DO' }); const p = await ctx.newPage(); p.setDefaultTimeout(12000)
  await p.goto(BASE + '/admin', { waitUntil: 'networkidle' }); await p.fill('#adm-clave', clavePanel()); await p.click('button:has-text("Entrar")'); await p.waitForSelector('.adm-app-head')
  if (await p.locator('.adm-app-head').getAttribute('aria-expanded') === 'false') await p.locator('.adm-app-head').click()
  await p.waitForSelector('.adm-app .inst-pasos'); const texto = await p.locator('.adm-app-body').innerText()
  ok('el panel enseña en iPhone los pasos del iPhone', texto.includes('Agregar a Inicio') && !texto.includes('en Chrome toca'))
  if (capturas) { await p.locator('.adm-app').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.screenshot({ path: `${capturas}/inst-panel.png` }) }
  await ctx.close()
}
await b.close()
