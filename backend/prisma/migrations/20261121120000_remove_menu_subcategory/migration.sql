BEGIN;

ALTER TABLE "items_menu" DROP COLUMN "subcategory";
DROP TYPE "MenuSubcategory";

COMMIT;
