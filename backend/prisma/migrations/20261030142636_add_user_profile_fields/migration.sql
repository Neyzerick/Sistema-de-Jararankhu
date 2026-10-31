-- DropIndex
DROP INDEX "pedidos_stay_id_key";

-- AlterTable
ALTER TABLE "items_menu" ADD COLUMN     "image_url" TEXT,
ADD COLUMN     "price" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "pedidos" ADD COLUMN     "batch_number" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "sent_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "first_name" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "last_name" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT true,
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "access_status" SET DEFAULT 'ACTIVE';
