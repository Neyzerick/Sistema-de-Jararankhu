-- Efectivo físico reservado para abrir el siguiente turno. No es un egreso.
ALTER TABLE "turnos_caja"
  ADD COLUMN "cash_carryover" DECIMAL(10, 2);
