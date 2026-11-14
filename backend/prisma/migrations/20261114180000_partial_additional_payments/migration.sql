-- Permite liquidar parte de una línea de pedido sin perder el historial de cada pago.
ALTER TABLE "items_pedido"
  ADD COLUMN IF NOT EXISTS "paid_quantity" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "paid_upsize_quantity" INTEGER NOT NULL DEFAULT 0;

-- Los pedidos históricos que ya estaban totalmente pagados conservan su estado.
UPDATE "items_pedido"
SET
  "paid_quantity" = "quantity",
  "paid_upsize_quantity" = "upsize_quantity"
WHERE "is_paid" = true;

ALTER TABLE "items_pedido"
  ADD CONSTRAINT "items_pedido_paid_quantity_valid"
    CHECK ("paid_quantity" >= 0 AND "paid_quantity" <= "quantity"),
  ADD CONSTRAINT "items_pedido_paid_upsize_quantity_valid"
    CHECK (
      "paid_upsize_quantity" >= 0
      AND "paid_upsize_quantity" <= "upsize_quantity"
      AND "paid_upsize_quantity" <= "paid_quantity"
    );
