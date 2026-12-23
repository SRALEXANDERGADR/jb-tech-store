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

## Segunda entrega (mismo día): fondos separados
- **Compras:** se puede pagar con cinco dineros distintos (negocio, reinvertir, «Puedes retirar», capital del socio y ganancia del socio), eligiendo cuánto sale de cada uno, también en una sola unidad. Al vender, cancelar, corregir o borrar, cada uno recupera lo suyo.
- **Ganancia del socio a su capital:** 5,000 y 3,050 pasan a 8,050 y 0. Sube lo disponible para comprar y el total no cambia.
- **% de reinversión:** el error está reproducido. En la versión publicada, con RD$12,000 de ganancia ya gastada, pasar de 0% a 25% hace aparecer RD$3,000 para reinvertir (y deja «Puedes retirar» en -RD$3,000). Con el cambio, no se mueve nada.
- **Saldos:** gastos, retiros, pagos a socios y cambios de capital tampoco pueden dejar una caja en negativo.
- Base de datos: una columna más, `purchases.funding`. Se crea sola.

## Decisiones tomadas
- **Reparto de la ganancia de una compra pagada entre varios (Yeilin, 23-dic-2026: «Está bien así»):** en proporción a lo que puso cada uno, y cada parte con la regla de ese dinero. Ejemplo: 1,500 suyos para reinvertir y 500 del socio (al 50%), vendido en RD$3,000: cada uno recupera lo suyo, ella gana RD$875 y el socio RD$125. La prueba «Ejemplos del cliente» de `demo/pruebas/cuentas.mjs` lo comprueba.

## Decisiones pendientes
- Los saldos reales se miraron solo en modo lectura el 21-dic. Hay diferencias de antes que se le informaron a Ale en el chat (no se escriben aquí: este repositorio es público). No se corrigió nada y **el capital inicial no se cambia**: Yeilin explicó que el saldo negativo del negocio viene de compras que pagó con dinero de otras cajas, pero falta saber cuánto salió de cada una.
- **Revisado el 23-dic, solo en lectura (consola de Neon de Yeilin):** el dinero del negocio estaba en positivo hasta el 19-dic; lo dejó en negativo una sola compra de ese día, registrada entera con el dinero del negocio aunque parte se pagó con otras cajas. Falta que Yeilin diga de qué cajas salió el resto (detalle en el chat; los importes reales no van aquí). Dos productos tienen existencias que no cuadran con sus compras: uno en la papelera y otro con una unidad comprada que no aparece en existencias. Nada se corrigió.

## Límites conocidos
- Los cambios de % hechos antes de publicar no se reconstruyen.
- Cambiar el % de un socio vuelve a calcular toda su historia (ya era así).
- Si se vuelve a la versión anterior después de registrar compras repartidas, esa versión las contaría como dinero del negocio.
- No se ha probado la app completa contra Neon. Sí se probó en Neon, sin datos reales, lo que cambia la base (ver abajo).

## Probado en local (datos inventados)
- Compilación, `npx tsc --noEmit` y `node demo/probar.mjs` completo: 388 de 388.
- 20,000 negocios al azar con datos de antes: las cuentas dan lo mismo que la versión publicada.
- 16,000 operaciones al azar (comprar, vender, cancelar, corregir): no aparece ni se pierde un centavo.
- Una base sin la columna nueva: se creó sola al abrir la tienda.
- **Migración en Neon (23-dic), en un proyecto de prueba aparte (`jb-prueba-finanzas-cajas`, sin datos reales):** con el esquema de la versión publicada y compras y pedidos inventados del formato antiguo, se ejecutó lo que hace la app al arrancar, dos veces. Se crean las cuatro columnas, la comprobación del arranque pasa a 14 y los datos de antes quedan intactos. También funcionan en Neon el guardado de un lote repartido, el rechazo cuando otro lo cambió a la vez y la búsqueda de un socio dentro de una compra repartida.
- **Negocio en negativo (23-dic):** con el dinero del negocio en -RD$2,503, se puede registrar una compra pagada entera con otros dineros (repartida o con uno solo), y el servidor sigue rechazando la parte que salga del negocio. Paso «Con el dinero del negocio en negativo» de `node demo/probar.mjs finanzas`.
- Capturas de Finanzas, Socios y «Reponer» en teléfono, tableta y computadora.

`package-lock.json` y `demo/package-lock.json` salen sin guardar en Git: los creó `npm install` y no se suben.
