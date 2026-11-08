ALTER TABLE "items_pedido"
  ADD COLUMN "prepared_regular_quantity" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "prepared_upsize_quantity" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "delivered_regular_quantity" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "delivered_upsize_quantity" INTEGER NOT NULL DEFAULT 0;
