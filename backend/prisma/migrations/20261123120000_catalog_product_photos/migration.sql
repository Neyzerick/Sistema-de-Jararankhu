CREATE TABLE "fotos_items_menu" (
    "id" UUID NOT NULL,
    "menu_item_id" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,

    CONSTRAINT "fotos_items_menu_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fotos_items_menu_menu_item_id_key" ON "fotos_items_menu"("menu_item_id");

ALTER TABLE "fotos_items_menu" ADD CONSTRAINT "fotos_items_menu_menu_item_id_fkey"
    FOREIGN KEY ("menu_item_id") REFERENCES "items_menu"("id") ON DELETE CASCADE ON UPDATE CASCADE;
