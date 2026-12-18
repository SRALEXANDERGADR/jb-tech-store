// Base de datos de la prueba: PostgreSQL completo dentro de esta computadora
// (PGlite), con la misma forma de responder que usa Neon por internet.
// Escucha solo en 127.0.0.1 y guarda todo en demo/.datos/base.
import { createServer } from 'node:http'
import { readdirSync, readFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { sembrar } from './datos-ficticios.mjs'

const PUERTO = 5499
const carpeta = fileURLToPath(new URL('./.datos/base', import.meta.url))
const migraciones = fileURLToPath(new URL('../db/migrations/', import.meta.url))

// Neon manda y recibe los valores como texto; así el controlador los convierte igual que en producción.
const comoTexto = Object.fromEntries(Array.from({ length: 6000 }, (_, oid) => [oid, (valor) => valor]))

export async function iniciarBase({ reiniciar = false } = {}) {
  mkdirSync(carpeta, { recursive: true })
  const db = new PGlite(carpeta)
  await db.waitReady
  if (reiniciar) await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;')
  const { rows } = await db.query("select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name = 'products'")
  if (!rows[0].n) {
    for (const archivo of readdirSync(migraciones).filter((f) => f.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(migraciones + archivo, 'utf8'))
    }
    await sembrar(db)
    console.log('Base de datos de prueba creada con datos ficticios.')
  }

  const ejecutar = async (cliente, { query, params = [] }, enArreglo) => {
    const r = await cliente.query(query, params, { rowMode: enArreglo ? 'array' : 'object', parsers: comoTexto, serializers: comoTexto })
    return {
      command: query.trim().split(/\s+/)[0].toUpperCase(),
      rowCount: r.affectedRows || r.rows.length,
      fields: r.fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })),
      rows: r.rows,
      rowAsArray: enArreglo,
    }
  }

  const servidor = createServer(async (peticion, respuesta) => {
    const partes = []
    for await (const parte of peticion) partes.push(parte)
    const enArreglo = peticion.headers['neon-array-mode'] === 'true'
    respuesta.setHeader('content-type', 'application/json')
    try {
      const cuerpo = JSON.parse(Buffer.concat(partes).toString('utf8') || '{}')
      const datos = cuerpo.queries
        ? { results: await db.transaction(async (tx) => { const lista = []; for (const q of cuerpo.queries) lista.push(await ejecutar(tx, q, enArreglo)); return lista }) }
        : await ejecutar(db, cuerpo, enArreglo)
      respuesta.end(JSON.stringify(datos))
    } catch (error) {
      respuesta.statusCode = 400
      respuesta.end(JSON.stringify({ message: error.message, code: error.code, severity: error.severity, detail: error.detail }))
    }
  })
  await new Promise((listo, fallo) => { servidor.once('error', fallo); servidor.listen(PUERTO, '127.0.0.1', listo) })
  console.log(`Base de datos de prueba lista en 127.0.0.1:${PUERTO}`)
  return { db, servidor }
}
