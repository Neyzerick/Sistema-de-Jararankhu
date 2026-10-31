-- AlterTable
ALTER TABLE "pagos" ADD COLUMN     "is_amount_modified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "modification_reason" TEXT,
ADD COLUMN     "original_amount" DECIMAL(10,2);
