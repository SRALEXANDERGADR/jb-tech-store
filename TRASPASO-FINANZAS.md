# Traspaso: cambios de Finanzas (21 de diciembre de 2026)

Estado: **corregido, probado en local y sin publicar.** Publicar necesita la autorización expresa de Ale. Borrar este archivo antes de publicar (lo permanente está en `CLAUDE.md`).

## Dónde está
- Repositorio: `SRALEXANDERGADR/jb-tech-store`, rama `claude/project-thread-37vjcx`.
- Ya incluye el `main` del 20 de diciembre (`1a4407b` y `6912994`).
- Carpeta: `C:\Proyectos\jb-tech-store\worktree-finanzas`. No tocar la carpeta principal: tenía cambios sin guardar de otra conversación.

## Errores del traspaso anterior: reproducidos y corregidos
1. La compra se cargaba a la caja equivocada (el negocio quedaba en -RD$1,500).
2. Se registraban 7 unidades de 10 compradas.
3. Una compra dejaba una caja en negativo: el servidor no comprobaba saldos.
4. Borrar «Ganancia pasada a capital» le dejaba RD$500 de más al socio.
5. Repetir el envío pasaba la ganancia dos veces, y un corte la dejaba a medias.
6. La tienda pública recibía `reinvestFrozen`. Esos valores ya no existen.
7. Finanzas y Socios enseñaban textos que no eran exactos.

## Otros dos encontrados en esta revisión, también corregidos
- Cancelar una venta anterior al cambio de % descuadraba «Puedes retirar» (llegaba a -RD$700).
- Al reponer un producto agotado no se actualizaba su costo actual.

## Pendiente
- **Pregunta para Ale:** ¿«Puedes retirar» debe poder usarse para completar una compra? Hoy no está entre las opciones.
- Una unidad no se puede pagar entre dos cajas: un teléfono de RD$5,000 no se compra con RD$3,000 de una y RD$2,000 de otra.
- Al publicar, si alguna caja real está en negativo, no se podrá comprar con ella hasta que tenga dinero. Conviene mirar los saldos antes.
- Los cambios de % hechos antes de publicar no se reconstruyen.
- No se ha probado contra Neon ni con datos reales.

## Probado en local (datos inventados)
- Compilación, `npx tsc --noEmit` y `node demo/probar.mjs` completo, ya con `main` unido.
- Revisión con capturas de Finanzas, Socios y «Reponer» en teléfono, tableta y computadora.
- El capital inventado subió a RD$260,000: antes el negocio salía en -RD$38,575 y el panel, con razón, no dejaba comprar.

`package-lock.json` y `demo/package-lock.json` salen sin guardar en Git: los creó `npm install` y no se suben.
