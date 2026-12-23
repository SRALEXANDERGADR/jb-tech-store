-- Compras con varias cajas, ganancia pasada a capital y % de reinversión que
-- no cambia lo anterior. La app también crea estas columnas sola al arrancar
-- (ver ensureSchema en src/lib/store.ts), así que correr esto a mano es opcional.

-- Clave de cada envío del formulario «Reponer»: si se va la señal y se manda
-- otra vez, la compra no se registra dos veces.
ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "request_key" text NOT NULL DEFAULT '';
-- true = no se le entregó dinero al socio: su ganancia pasó a su capital.
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "to_capital" boolean NOT NULL DEFAULT false;
-- % de reinversión con el que ya se repartió este pedido (NULL = el actual).
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "reinvest_percent" integer;
-- Lote pagado con varias cajas: cuánto puso cada una y cuánto sigue sin vender
-- (NULL = lo pagó una sola, la de `fund`).
ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "funding" jsonb;
