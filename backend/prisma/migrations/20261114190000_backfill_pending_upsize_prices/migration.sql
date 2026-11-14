-- Algunos pedidos antiguos podían tener agrandados agregados al editarse,
-- pero con el precio de agrandado aún en cero. Solo se corrigen agrandados
-- que siguen pendientes de cobro; los pagos históricos no se reescriben.
UPDATE "items_pedido"
SET "upsize_unit_price" = COALESCE(
  (
    SELECT "upsize_price"
    FROM "tarifarios"
    WHERE "is_active" = true
    ORDER BY "updated_at" DESC
    LIMIT 1
  ),
  4.00
)
WHERE "is_paid" = false
  AND "upsize_quantity" > "paid_upsize_quantity"
  AND "upsize_unit_price" = 0;
