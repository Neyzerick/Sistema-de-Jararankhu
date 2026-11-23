BEGIN;

CREATE TABLE "categorias_menu" (
  "id" TEXT NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "normalized_name" TEXT NOT NULL,
  CONSTRAINT "categorias_menu_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "categorias_menu_normalized_name_key"
  ON "categorias_menu"("normalized_name");

INSERT INTO "categorias_menu" ("id", "name", "normalized_name") VALUES
  ('BEBIDA_CALIENTE', 'Bebidas Calientes', 'bebidas calientes'),
  ('BEBIDA_CALIENTE_ADICIONAL', 'Bebidas Calientes Especiales', 'bebidas calientes especiales'),
  ('BEBIDA_EMBOTELLADA', 'Bebidas Embotelladas', 'bebidas embotelladas'),
  ('BEBIDA_FRIA', 'Bebidas Frías', 'bebidas frías'),
  ('COCTEL_SIN_ALCOHOL', 'Cócteles', 'cócteles'),
  ('COMIDA_RAPIDA', 'Comida Rápida', 'comida rápida'),
  ('FRAPPE', 'Frappés', 'frappés'),
  ('LICUADO', 'Licuados', 'licuados'),
  ('SANDWICH', 'Sándwiches', 'sándwiches'),
  ('SNACK', 'Snacks', 'snacks'),
  ('SNACK_LIQUIDO', 'Snacks Líquidos / Yogur', 'snacks líquidos / yogur'),
  ('OTRO', 'Otros', 'otros');

ALTER TABLE "items_menu" ALTER COLUMN "category" DROP DEFAULT;
ALTER TABLE "items_menu" ALTER COLUMN "category" TYPE TEXT USING "category"::TEXT;
ALTER TABLE "items_menu"
  ALTER COLUMN "category" SET DEFAULT 'BEBIDA_FRIA',
  ADD CONSTRAINT "items_menu_category_fkey"
    FOREIGN KEY ("category") REFERENCES "categorias_menu"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

DROP TYPE "MenuCategory";

COMMIT;
