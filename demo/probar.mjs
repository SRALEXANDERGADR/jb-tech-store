// Ejecuta todas las pruebas contra la tienda de esta computadora y enseña el
// resultado de cada una. Antes hay que encenderla:  node demo/iniciar.mjs
//   node demo/probar.mjs            todas
//   node demo/probar.mjs tienda     solo un grupo: tienda, detalles, atras, panel, cuentas, finanzas, teclado, app, instalar
// Deja el resultado en demo/resultados.txt. No toca nada real ni envía mensajes.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const GRUPOS = [
  ['tienda', 'Comprar en la tienda', 'tienda.mjs'],
  ['detalles', 'Crédito de GADR, animaciones, fotos y garantías', 'detalles.mjs'],
  ['atras', 'Botón Atrás y filtros que se recuerdan', 'atras.mjs'],
  ['panel', 'Panel en teléfono (390 px)', 'panel.mjs', '390'],
  ['panel', 'Panel en tableta (768 px)', 'panel.mjs', '768'],
  ['panel', 'Panel en computadora (1366 px)', 'panel.mjs', '1366'],
  ['cuentas', 'Las cuentas del dinero, con operaciones al azar', 'cuentas.mjs'],
  ['finanzas', 'Cajas, socios y % de reinversión', 'finanzas.mjs'],
  ['teclado', 'Panel solo con el teclado', 'teclado.mjs'],
  ['app', 'Fotos, instalación y avisos simulados', 'app.mjs'],
  ['instalar', '«Instalar la app» en cada teléfono y navegador', 'instalar.mjs'],
]
try { await fetch('http://127.0.0.1:3100/') } catch { console.log('La prueba local está apagada. Enciéndela primero con: node demo/iniciar.mjs'); process.exit(1) }

const pedido = process.argv[2]
const lineas = []
const escribir = (texto) => { console.log(texto); lineas.push(texto) }
let numero = 0, fallos = 0
escribir(`Pruebas de JB Tech Store, ${new Date().toLocaleString('es-DO')}`)
for (const [id, titulo, archivo, ...args] of GRUPOS) {
  if (pedido && pedido !== id) continue
  escribir(`\n${titulo}`)
  const antes = numero; let resto = ''; let error = ''
  const leer = (linea) => {
    const m = /^\s*(PASA|FALLA|bien ·|FALLO(?: \(excepción\))? ·)\s*(.*)$/.exec(linea)
    if (!m) return
    const pasa = m[1] === 'PASA' || m[1].startsWith('bien')
    numero += 1; if (!pasa) fallos += 1
    escribir(`  ${String(numero).padStart(3)}. ${pasa ? 'PASA ' : 'FALLA'}  ${m[2].trim()}`)
  }
  await new Promise((fin) => {
    const hijo = spawn(process.execPath, [fileURLToPath(new URL('./pruebas/' + archivo, import.meta.url)), ...args])
    hijo.stdout.on('data', (d) => { const partes = (resto + d).split(/\r?\n/); resto = partes.pop(); partes.forEach(leer) })
    hijo.stderr.on('data', (d) => { error += d })
    hijo.on('close', (codigo) => { leer(resto); if (codigo && (error || numero === antes)) { fallos += 1; escribir(`  El grupo se detuvo: ${error.split('\n').find((l) => /Error/.test(l)) || 'código ' + codigo}`) } fin() })
  })
}
escribir(`\n${numero - Math.min(fallos, numero)} de ${numero} pruebas pasaron${fallos ? `, con ${fallos} fallos` : ''}.`)
writeFileSync(fileURLToPath(new URL('./resultados.txt', import.meta.url)), lineas.join('\n') + '\n')
process.exit(fallos ? 1 : 0)
