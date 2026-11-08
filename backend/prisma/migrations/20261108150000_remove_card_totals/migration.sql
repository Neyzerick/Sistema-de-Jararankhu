-- Tarjeta dejó de ser un medio operativo. Se elimina su acumulado de cierres.
-- Los métodos históricos se preservan como texto para no falsificar auditoría,
-- pero el backend solo permite crear EFECTIVO, QR o MIXTO.
ALTER TABLE "turnos_caja" DROP COLUMN IF EXISTS "total_card";

ALTER TABLE "pagos" ALTER COLUMN "method" TYPE TEXT USING "method"::TEXT;
ALTER TABLE "movimientos_caja" ALTER COLUMN "payment_method" DROP DEFAULT;
ALTER TABLE "movimientos_caja" ALTER COLUMN "payment_method" TYPE TEXT USING "payment_method"::TEXT;
ALTER TABLE "movimientos_caja" ALTER COLUMN "payment_method" SET DEFAULT 'EFECTIVO';

DROP TYPE IF EXISTS "PaymentMethod";
