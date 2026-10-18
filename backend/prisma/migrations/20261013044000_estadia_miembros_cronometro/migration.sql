-- CreateEnum
CREATE TYPE "StayMemberStatus" AS ENUM ('ACTIVO', 'FINALIZADO', 'EXONERADO');

-- CreateTable
CREATE TABLE "estadia_miembros" (
    "id" TEXT NOT NULL,
    "stay_id" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Persona',
    "start_time" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "end_time" TIMESTAMP(3),
    "total_minutes" INTEGER,
    "time_cost" DECIMAL(10,2),
    "paid_amount" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "status" "StayMemberStatus" NOT NULL DEFAULT 'ACTIVO',
    "payment_status" "StayPaymentStatus" NOT NULL DEFAULT 'PENDIENTE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "estadia_miembros_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "pagos" ADD COLUMN "stay_member_id" TEXT;

-- AddForeignKey
ALTER TABLE "estadia_miembros" ADD CONSTRAINT "estadia_miembros_stay_id_fkey" FOREIGN KEY ("stay_id") REFERENCES "estadias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_stay_member_id_fkey" FOREIGN KEY ("stay_member_id") REFERENCES "estadia_miembros"("id") ON DELETE SET NULL ON UPDATE CASCADE;
