BEGIN;

CREATE TYPE "FulfillmentDestination" AS ENUM ('COCINA', 'ENTREGA_DIRECTA');

ALTER TABLE "items_menu"
  ADD COLUMN "is_additional" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "is_yapa" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "destination" "FulfillmentDestination" NOT NULL DEFAULT 'COCINA',
  ADD COLUMN "complimentary_order" INTEGER NOT NULL DEFAULT 2147483647,
  ADD COLUMN "additional_order" INTEGER NOT NULL DEFAULT 2147483647,
  ADD COLUMN "yapa_order" INTEGER NOT NULL DEFAULT 2147483647;

WITH ranked AS (
  SELECT "id", row_number() OVER (
    PARTITION BY "is_complimentary"
    ORDER BY
      CASE "category"::text
        WHEN 'BEBIDA_CALIENTE' THEN 0 WHEN 'BEBIDA_FRIA' THEN 1
        WHEN 'COCTEL_SIN_ALCOHOL' THEN 2 WHEN 'FRAPPE' THEN 3
        WHEN 'LICUADO' THEN 4 WHEN 'BEBIDA_CALIENTE_ADICIONAL' THEN 5
        WHEN 'BEBIDA_EMBOTELLADA' THEN 6 WHEN 'SANDWICH' THEN 7
        WHEN 'COMIDA_RAPIDA' THEN 8 WHEN 'SNACK' THEN 9 WHEN 'SNACK_LIQUIDO' THEN 10
        ELSE 11
      END,
      CASE WHEN "is_complimentary" THEN CASE "subcategory"::text
        WHEN 'COCTEL' THEN 1 WHEN 'SODA' THEN 2 WHEN 'FRAPPE' THEN 3
        WHEN 'CAFE' THEN 4 WHEN 'TE' THEN 5 WHEN 'INFUSION' THEN 6 ELSE 7 END
      ELSE 0 END,
      "display_order", "name", "id"
  )::integer AS position
  FROM "items_menu"
)
UPDATE "items_menu" AS menu
SET "is_additional" = NOT menu."is_complimentary",
    "complimentary_order" = CASE WHEN menu."is_complimentary" THEN ranked.position ELSE 2147483647 END,
    "additional_order" = CASE WHEN menu."is_complimentary" THEN 2147483647 ELSE ranked.position END
FROM ranked WHERE ranked."id" = menu."id";

DROP INDEX "items_menu_category_is_available_display_order_idx";
ALTER TABLE "items_menu" DROP COLUMN "display_order";
CREATE INDEX "items_menu_category_is_available_idx" ON "items_menu"("category", "is_available");

ALTER TABLE "items_pedido"
  ADD COLUMN "unit_price" DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN "destination" "FulfillmentDestination" NOT NULL DEFAULT 'COCINA',
  ADD CONSTRAINT "items_pedido_unit_price_non_negative" CHECK ("unit_price" >= 0);

UPDATE "items_pedido" AS item
SET "unit_price" = COALESCE(menu."price", 0)
FROM "items_menu" AS menu
WHERE item."menu_item_id" = menu."id" AND NOT item."is_complimentary";

COMMIT;
