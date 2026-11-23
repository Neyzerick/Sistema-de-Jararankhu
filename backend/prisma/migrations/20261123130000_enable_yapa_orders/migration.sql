BEGIN;

ALTER TABLE "estadias" ADD COLUMN "yapa_thresholds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

-- Las estadías activas anteriores al cambio toman las reglas que están vigentes al desplegarlo.
UPDATE "estadias"
SET "yapa_thresholds" = ARRAY(
  SELECT DISTINCT "after_minutes"
  FROM "tarifario_cortesias"
  WHERE "pricing_scheme_id" = (
    SELECT "id" FROM "tarifarios" WHERE "is_active" ORDER BY "start_date" DESC, "id" LIMIT 1
  )
  ORDER BY "after_minutes"
)
WHERE "status" = 'ACTIVA' AND "requested_hours" > 0
  AND COALESCE("notes", '') NOT LIKE '%VENTA_EXTERNA%';

ALTER TABLE "items_pedido"
  ADD COLUMN "yapa_member_id" TEXT,
  ADD COLUMN "yapa_after_minutes" INTEGER,
  ADD CONSTRAINT "items_pedido_yapa_member_id_fkey"
    FOREIGN KEY ("yapa_member_id") REFERENCES "estadia_miembros"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "items_pedido_yapa_valida_check" CHECK (
    ("yapa_member_id" IS NULL AND "yapa_after_minutes" IS NULL)
    OR ("yapa_member_id" IS NOT NULL AND "yapa_after_minutes" IS NOT NULL AND "yapa_after_minutes" > 0
      AND "quantity" = 1 AND "upsize_quantity" = 0 AND "unit_price" = 0 AND "upsize_unit_price" = 0
      AND "is_complimentary")
  );

CREATE UNIQUE INDEX "items_pedido_yapa_member_id_yapa_after_minutes_key"
  ON "items_pedido"("yapa_member_id", "yapa_after_minutes");

COMMIT;
