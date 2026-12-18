// Comprueba el uso con teclado del panel: orden de foco, foco visible,
// abrir y cerrar una capa con el teclado.
//   node demo/pruebas/teclado.mjs
import { abrirNavegador, BASE, clavePanel } from './comun.mjs'
const clave = clavePanel()
const browser = await abrirNavegador()
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'es-DO' })
const page = await ctx.newPage()
const errores = []
page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 200)) })
page.on('pageerror', (e) => errores.push('pageerror: ' + String(e.message).slice(0, 200)))
let bien = 0, mal = 0
const ok = (cond, texto, extra = '') => { if (cond) { bien += 1; console.log('  bien ·', texto) } else { mal += 1; console.log('  FALLO ·', texto, extra) } }
const foco = () => page.evaluate(() => {
  const el = document.activeElement
  if (!el || el === document.body) return { nombre: '(nada)', visible: false, dentroCapa: false }
  const cs = getComputedStyle(el)
  const nombre = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)
  const visible = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none')
  return { nombre, etiqueta: el.tagName.toLowerCase(), visible: Boolean(visible), dentroCapa: Boolean(el.closest('.layer')) }
})

await page.goto('http://127.0.0.1:3100/admin', { waitUntil: 'networkidle' })
console.log('Acceso con teclado')
let f = await foco()
if (f.etiqueta !== 'input') { await page.keyboard.press('Tab'); f = await foco() }
ok(f.etiqueta === 'input', 'el campo de la contraseña recibe el foco (al cargar o con el primer Tab)', JSON.stringify(f))
await page.keyboard.type(clave)
await page.keyboard.press('Enter')
await page.waitForSelector('.adm-main', { timeout: 15000 })
ok(true, 'Enter en el campo entra al panel')
await page.waitForTimeout(800)

console.log('Orden de foco en el panel')
const orden = []
for (let i = 0; i < 12; i += 1) { await page.keyboard.press('Tab'); orden.push(await foco()) }
console.log('  ', orden.map((o) => o.nombre).join(' → '))
ok(/contenido/i.test(orden[0].nombre), 'el primer Tab es el enlace para saltar al contenido', orden[0].nombre)
ok(orden.every((o) => o.visible), 'todos los elementos con foco muestran un aro de foco', orden.filter((o) => !o.visible).map((o) => o.nombre).join(', '))
ok(orden.slice(1, 9).map((o) => o.nombre).join('|').startsWith('Inicio|Pedidos'), 'después va el menú en su orden (Inicio, Pedidos, …)')

console.log('Capa con teclado')
await page.goto('http://127.0.0.1:3100/admin?tab=catalogo', { waitUntil: 'networkidle' })
await page.waitForSelector('.adm-main'); await page.waitForTimeout(600)
await page.locator('.adm-head button', { hasText: 'Nuevo producto' }).focus()
await page.keyboard.press('Enter'); await page.waitForTimeout(700)
f = await foco()
ok(f.dentroCapa, 'al abrir el formulario, el foco entra en él', JSON.stringify(f))
let fuera = 0
for (let i = 0; i < 40; i += 1) { await page.keyboard.press('Tab'); if (!(await foco()).dentroCapa) fuera += 1 }
ok(fuera === 0, 'con Tab el foco no se sale del formulario abierto', `se salió ${fuera} veces`)
await page.keyboard.press('Escape'); await page.waitForTimeout(700)
ok(await page.locator('.layer[data-state="open"]').count() === 0, 'Escape cierra el formulario')
f = await foco()
ok(/Nuevo producto/.test(f.nombre), 'al cerrar, el foco vuelve al botón que lo abrió', JSON.stringify(f))

console.log(`\nResultado: ${bien} comprobaciones bien, ${mal} con fallo.`)
console.log(errores.length ? 'Errores de consola:\n  ' + [...new Set(errores)].join('\n  ') : 'Consola sin errores.')
await browser.close()
