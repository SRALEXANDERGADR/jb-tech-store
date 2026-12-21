# Traspaso: cambios de Finanzas (21 de diciembre de 2026)

Estado: **implementado, sin publicar y con errores por corregir. No unir con `main` todavía.**
Borrar este archivo antes de publicar.

## Dónde está
- Repositorio: `SRALEXANDERGADR/jb-tech-store`
- Rama: `claude/project-thread-37vjcx` (sale de `704a515`)
- Commit con el código: `0366ecc`. Después solo se añadió este archivo.
- Carpeta: `C:\Proyectos\jb-tech-store\worktree-finanzas`
- `main` avanzó dos commits desde que salió la rama (`1a4407b` y `6912994`, de otra conversación). Una unión simulada no dio conflictos, pero el resultado no se ha compilado ni probado.
- La carpeta principal `C:\Proyectos\jb-tech-store` tenía cambios sin guardar de otra conversación: no tocarla.

## Qué se implementó
1. **Comprar con varias cajas.** Si la caja elegida no alcanza, «Completar con» deja marcar otras. Cada caja paga unidades enteras y crea su propio lote. `allocatePurchase` (`admin/modelo.ts`), `FormCompra` (`admin/Formularios.tsx`), `handleSavePurchase` (`admin/usePanel.tsx`), `recordPurchase` (`lib/store.ts`).
2. **Pasar ganancia del socio a capital.** Botón en Socios: sube `partners.capital` y anota un gasto de tipo `socio` por el mismo monto. `capitalizePartnerProfit` (`lib/store.ts`).
3. **El % de reinversión no cambia lo anterior.** Al cambiarlo se guardan `reinvestFrozen` y `reinvestFrozenProfit` en `content`; solo la ganancia posterior usa el % nuevo. `admin/cuentas.ts` y `handleSaveFinanceSettings` (`admin/usePanel.tsx`).

## Qué se comprobó de verdad
- `npm run build` terminó bien.
- Con datos inventados, en pantalla: una compra de RD$10,000 se repartió en 7 unidades de reinversión y 3 de una socia. **No se llegó a guardar.**
- El botón «Pasar ganancia a capital» aparece con la socia que tiene ganancia pendiente y no se vio en el socio que tiene RD$0. **No se pulsó.**
- La rama y el commit `0366ecc` están en GitHub.

El resto de la revisión fue solo lectura del código.

## Errores encontrados al leer el código (sin corregir ni reproducir)
1. **La compra puede cargarse a la caja equivocada.** Si la caja principal no paga ni una unidad y otra las paga todas, el reparto tiene una sola caja y `handleSavePurchase` (exige más de una) lo ignora: carga todo a la principal y queda en negativo.
2. **Se pueden registrar menos unidades de las compradas.** Si ni sumando las cajas marcadas alcanza, el botón sigue activo y con dos o más cajas en el reparto solo se guardan las unidades cubiertas.
3. **Todavía se puede quedar en negativo.** Sin marcar otra caja, la compra se guarda entera con la principal. El servidor no comprueba saldos.
4. **Se puede duplicar dinero del socio.** Al borrar el gasto «Ganancia pasada a capital», `deleteExpense` no baja el capital que se subió.
5. **Pasar a capital no es un solo paso.** Son dos escrituras sueltas: si se corta entre ellas, sube el capital sin anotarse el gasto. Tampoco evita repetir el envío ni comprueba en el servidor cuánto le queda al socio.
6. **Dato privado a la vista.** `reinvestFrozen` y `reinvestFrozenProfit` faltan en `PRIVATE_CONTENT_KEYS` (`lib/store.ts`), así que `getStorefront` los mandaría a la tienda pública tras el primer cambio de %.
7. **Textos que dejarían de ser exactos.** Finanzas dice «El X% de la ganancia» aunque haya tramos con distinto %. Socios mostraría como «Ya se le entregó» lo que pasó a capital.

Además, por confirmar con Ale: «Completar con» ofrece negocio, reinversión y socios, pero no «Puedes retirar», que el dueño mencionó en su primer mensaje.

## Qué falta probar
- Guardar compras con dos y tres cajas, con y sin opciones, y revisar los lotes creados.
- FIFO y que, al vender, el costo vuelva a cada caja.
- Cancelar, reactivar, editar y mandar a la papelera un pedido con varias cajas; borrar una compra repartida.
- Pasar ganancia a capital: que la caja no cambie, doble toque y corte a mitad.
- Cambiar el % varias veces seguidas, y qué pasa al cancelar después un pedido anterior al cambio (hoy ese ajuste usa el % nuevo).
- Que guardar «Textos» no sobrescriba el % ni los valores congelados.
- Doble envío o corte al registrar una compra (`recordPurchase` no tiene clave contra repetidos).
- Compatibilidad: sin valores congelados la fórmula es la de antes, pero falta comparar los números con datos ya existentes. Si el % ya se cambió antes de publicar, este arreglo no reconstruye ese historial.
- `npx tsc --noEmit` y `node demo/probar.mjs`: no se ejecutaron en esta rama.
- Compilar y probar la rama junto con el `main` actual.

## Cómo seguir
1. Corregir los errores 1 a 7.
2. Traer `origin/main` a esta rama y comprobar que se conservan los cambios de `1a4407b` y `6912994`.
3. Encender la prueba local con `node demo/iniciar.mjs --reiniciar` (tienda en `http://127.0.0.1:3100`, panel en `/admin`; solo datos inventados) y hacer las pruebas pendientes.
4. Entregar el informe a Ale. Publicar necesita su autorización expresa.

`package-lock.json` y `demo/package-lock.json` salen sin guardar en Git: los creó `npm install` y no se suben.
