ALTER TABLE "movimientos_caja"
  ADD COLUMN "amount_cash" DECIMAL(10, 2),
  ADD COLUMN "amount_qr" DECIMAL(10, 2);

-- Los movimientos históricos no tienen desglose. Los nuevos mixtos guardan ambos importes.
ALTER TABLE "movimientos_caja"
  ADD CONSTRAINT "movimientos_caja_importes_mixtos"
  CHECK (
    ("amount_cash" IS NULL AND "amount_qr" IS NULL AND "payment_method" <> 'MIXTO')
    OR (
      "payment_method" = 'MIXTO'
      AND "amount_cash" IS NOT NULL AND "amount_qr" IS NOT NULL
      AND "amount_cash" > 0 AND "amount_qr" > 0 AND "amount_cash" + "amount_qr" = "amount"
    )
  ) NOT VALID;
