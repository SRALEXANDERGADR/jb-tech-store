# Pedidos, inventario, límites y fotos

Lee esto antes de tocar existencias, pedidos, límites de intentos, `src/start.ts` o las fotos.

## Pedidos e inventario en un solo paso (diciembre de 2026, rama `arreglos/seguridad-y-pedidos`)
Las cuentas no cambiaron: se repitieron 896 operaciones al azar en la versión anterior y en esta, y la base quedó idéntica después de cada una.

- **Todo lo que mueve existencias pasa por `saveTogether()`** (`src/lib/inventario.ts`): pedidos, ventas, cancelar, papelera, editar, reponer, repartir lotes y guardar producto. Lee lo que hace falta, calcula en memoria y guarda todo en un solo `db.batch`, que es una transacción. Si alguien cambió lo mismo mientras tanto, no guarda nada y vuelve a calcular. **No escribas existencias, lotes ni pedidos con `db.update` sueltos:** se descuadran cuando dos personas hacen algo a la vez.
- `consumeFifoCost` y `returnToFifo` ya no existen: ahora son `takeStock` y `returnStock`, y trabajan sobre el inventario leído, no sobre la base.
- Un pedido hace 3 consultas, lleve los artículos que lleve (el plan gratis de Cloudflare permite 50 por visita).
- El teléfono del cliente manda una clave por envío (`newOrderToken`): si se va la señal y toca «Enviar pedido» otra vez, queda un solo pedido.
- Al guardar un producto solo cambian las cantidades que se tocaron en el formulario (`seen`): si entró un pedido mientras estaba abierto, se respeta.
- **Límites** (`src/lib/limites.ts`): 6 pedidos por teléfono y 30 en total cada 10 minutos, y 10 intentos de contraseña cada 15 minutos. El aparato desde el que ya se entró al panel tiene su propia cuenta. Por el puente de jbtechstore.com todos los visitantes llegan con la misma dirección IP, así que limitar por IP bloquearía a todos. Los intentos se guardan en `content` con la clave `acceso:…`; nunca se mandan al navegador.
- **`src/start.ts`:** direcciones de la tienda desde las que se aceptan pedidos, cabeceras y mensajes de error. **Si la tienda estrena otro dominio, hay que añadirlo en `STORE_ORIGINS`** o los teléfonos viejos no podrán pedir.
- Un aviso para la pantalla se lanza con `throw new Error('…')` normal. Cualquier otro tipo de error sale como un mensaje general y el detalle queda en los registros de Cloudflare.
- **Copias ligeras de las fotos** (`src/lib/fotos.ts`, `src/lib/ancho.ts`): cada foto de R2 tiene una copia de 640 px (tarjetas) y otra de 1280 px (ficha) en `mini/`, que se piden con `/fotos/<nombre>?ancho=640`. Las hace el navegador del panel al subir la foto. La original no se toca y es la que sale al ampliar. Para las fotos de antes, Productos enseña un aviso con el botón «Crear copias ligeras»: se toca una sola vez.
- `public/_headers`: los archivos de la tienda se guardan en el teléfono del cliente entre visitas.
