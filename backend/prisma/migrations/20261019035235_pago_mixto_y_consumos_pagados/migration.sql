-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'MIXTO';

-- AlterTable
ALTER TABLE "estadias" ALTER COLUMN "client_name" SET DEFAULT '';

-- AlterTable
ALTER TABLE "items_pedido" ADD COLUMN     "is_paid" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paid_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "pagos" ADD COLUMN     "amount_cash" DECIMAL(10,2),
ADD COLUMN     "amount_qr" DECIMAL(10,2);
