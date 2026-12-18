// Arranca la prueba local: la base de datos de esta computadora y la tienda
// en http://127.0.0.1:3100. Uso:  node demo/iniciar.mjs
//   --reiniciar    borra los datos de prueba y los vuelve a crear
//   --desarrollo   recarga la página con cada cambio del código (más lenta). Sin
//                  esto se compila primero y se ve igual que quedaría publicada.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { iniciarBase } from './base-de-datos.mjs'

const raiz = fileURLToPath(new URL('..', import.meta.url))

// La configuración local (con el acceso ficticio del panel) no va al repositorio:
// la primera vez se crea desde la plantilla, con claves al azar.
const configuracion = new URL('./wrangler.jsonc', import.meta.url)
if (!existsSync(configuracion)) {
  const azar = (bytes) => randomBytes(bytes).toString('base64url')
  const plantilla = readFileSync(new URL('./wrangler.ejemplo.jsonc', import.meta.url), 'utf8')
  writeFileSync(configuracion, plantilla
    .replace('CLAVE_DE_LA_BASE_LOCAL', azar(9))
    .replace('CLAVE_FICTICIA_DEL_PANEL', `prueba-${azar(6)}`)
    .replace('SECRETO_DE_SESION_LOCAL', azar(32)))
  console.log('Se creó demo/wrangler.jsonc. Ahí está la clave ficticia para entrar al panel de prueba (ADMIN_PASSWORD).')
}
await iniciarBase({ reiniciar: process.argv.includes('--reiniciar') })

const orden = (accion) => [raiz + 'node_modules/vite/bin/vite.js', accion, '--config', 'demo/vite.config.ts']
const desarrollo = process.argv.includes('--desarrollo')
if (!desarrollo) {
  console.log('Compilando la tienda…')
  const compila = spawnSync(process.execPath, [...orden('build'), '--logLevel', 'warn'], { cwd: raiz, stdio: 'inherit' })
  if (compila.status !== 0) process.exit(compila.status ?? 1)
}
const vite = spawn(process.execPath, orden(desarrollo ? 'dev' : 'preview'), { cwd: raiz, stdio: 'inherit' })
vite.on('exit', (codigo) => process.exit(codigo ?? 0))
for (const señal of ['SIGINT', 'SIGTERM']) process.on(señal, () => { vite.kill(); process.exit(0) })
