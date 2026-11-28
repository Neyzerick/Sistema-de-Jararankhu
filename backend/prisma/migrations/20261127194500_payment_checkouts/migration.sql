CREATE TABLE "cobros_pendientes" (
    "id" TEXT NOT NULL,
    "stay_id" TEXT NOT NULL,
    "cutoff_at" TIMESTAMP(3) NOT NULL,
    "pricing_scheme_id" TEXT NOT NULL,
    "pricing_version_name" TEXT NOT NULL,
    "members" JSONB NOT NULL,

    CONSTRAINT "cobros_pendientes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cobros_pendientes_stay_id_key" ON "cobros_pendientes"("stay_id");
ALTER TABLE "cobros_pendientes" ADD CONSTRAINT "cobros_pendientes_stay_id_fkey" FOREIGN KEY ("stay_id") REFERENCES "estadias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pagos" ADD COLUMN "checkout_attempt_id" TEXT;
CREATE UNIQUE INDEX "pagos_checkout_attempt_id_key" ON "pagos"("checkout_attempt_id");
