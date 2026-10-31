-- CreateEnum
CREATE TYPE "PaymentDetailType" AS ENUM ('ESTADIA', 'PRODUCTO', 'OTRO');

-- AlterTable
ALTER TABLE "items_pedido" ADD COLUMN     "payment_id" TEXT;

-- AlterTable
ALTER TABLE "pagos" ADD COLUMN     "end_time" TIMESTAMP(3),
ADD COLUMN     "payment_number" INTEGER,
ADD COLUMN     "people_count" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "start_time" TIMESTAMP(3),
ADD COLUMN     "total_minutes" INTEGER;

-- CreateTable
CREATE TABLE "detalles_pago" (
    "id" TEXT NOT NULL,
    "payment_id" TEXT NOT NULL,
    "type" "PaymentDetailType" NOT NULL DEFAULT 'ESTADIA',
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "start_time" TIMESTAMP(3),
    "end_time" TIMESTAMP(3),
    "total_minutes" INTEGER,
    "stay_member_id" TEXT,
    "order_item_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "detalles_pago_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "detalles_pago" ADD CONSTRAINT "detalles_pago_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "pagos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_pago" ADD CONSTRAINT "detalles_pago_stay_member_id_fkey" FOREIGN KEY ("stay_member_id") REFERENCES "estadia_miembros"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_pago" ADD CONSTRAINT "detalles_pago_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "items_pedido"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_pedido" ADD CONSTRAINT "items_pedido_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "pagos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
