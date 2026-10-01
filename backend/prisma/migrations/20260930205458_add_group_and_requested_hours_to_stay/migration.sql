-- DropForeignKey
ALTER TABLE "stays" DROP CONSTRAINT "stays_table_id_fkey";

-- AlterTable
ALTER TABLE "stays" ADD COLUMN     "requested_hours" INTEGER NOT NULL DEFAULT 1,
ALTER COLUMN "table_id" DROP NOT NULL,
ALTER COLUMN "price_per_hour" SET DEFAULT 6.00;

-- AddForeignKey
ALTER TABLE "stays" ADD CONSTRAINT "stays_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "tables"("id") ON DELETE SET NULL ON UPDATE CASCADE;
