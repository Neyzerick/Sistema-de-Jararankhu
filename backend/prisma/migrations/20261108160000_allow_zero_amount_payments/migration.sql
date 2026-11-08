-- Un cobro autorizado puede exonerarse por completo (Bs 0.00).
ALTER TABLE "pagos"
  DROP CONSTRAINT IF EXISTS "pagos_amount_positive",
  ADD CONSTRAINT "pagos_amount_non_negative" CHECK ("amount" >= 0);
