// Piezas compartidas por las pruebas. Solo hablan con la tienda de esta computadora.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

export const BASE = 'http://127.0.0.1:3100'

/** Clave ficticia del panel, la de demo/wrangler.jsonc. Nunca se muestra. */
export const clavePanel = () => /"ADMIN_PASSWORD":\s*"([^"]+)"/.exec(readFileSync(fileURLToPath(new URL('../wrangler.jsonc', import.meta.url)), 'utf8'))[1]

/** Usa el Edge, Chrome o Brave ya instalado, sin ventana. No descarga ningún navegador. */
export function abrirNavegador() {
  const { 'ProgramFiles(x86)': x86 = '', ProgramFiles: pf = '', LOCALAPPDATA: local = '' } = process.env
  const ruta = [`${x86}/Microsoft/Edge/Application/msedge.exe`, `${pf}/Microsoft/Edge/Application/msedge.exe`, `${pf}/Google/Chrome/Application/chrome.exe`, `${local}/BraveSoftware/Brave-Browser/Application/brave.exe`].find((r) => existsSync(r))
  if (!ruta) throw new Error('No encontré Edge, Chrome ni Brave en esta computadora.')
  return chromium.launch({ executablePath: ruta })
}
