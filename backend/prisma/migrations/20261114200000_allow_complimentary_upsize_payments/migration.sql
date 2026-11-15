-- Una cortesía no cobra la bebida base, pero su agrandado sí puede cobrarse.
-- La restricción anterior impedía registrar ese pago porque paid_quantity queda
-- en cero para una cortesía. Se mantiene la relación bebida/agrandado para los
-- productos adicionales normales.
ALTER TABLE "items_pedido"
  DROP CONSTRAINT IF EXISTS "items_pedido_paid_upsize_quantity_valid";

ALTER TABLE "items_pedido"
  ADD CONSTRAINT "items_pedido_paid_upsize_quantity_valid"
    CHECK (
      "paid_upsize_quantity" >= 0
      AND "paid_upsize_quantity" <= "upsize_quantity"
      AND ("is_complimentary" OR "paid_upsize_quantity" <= "paid_quantity")
    );
