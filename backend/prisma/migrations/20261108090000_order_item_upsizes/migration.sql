ALTER TABLE "tarifarios"
  ADD COLUMN "upsize_price" DECIMAL(10, 2) NOT NULL DEFAULT 4.00;

ALTER TABLE "items_pedido"
  ADD COLUMN "upsize_quantity" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "upsize_unit_price" DECIMAL(10, 2) NOT NULL DEFAULT 0.00;
