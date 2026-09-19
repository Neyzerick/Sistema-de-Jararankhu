-- CreateEnum
CREATE TYPE "ShiftType" AS ENUM ('MANANA', 'TARDE');

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'TARJETA_PREPAGO';

-- AlterTable
ALTER TABLE "cash_movements" ADD COLUMN     "payment_method" "PaymentMethod" NOT NULL DEFAULT 'EFECTIVO';

-- AlterTable
ALTER TABLE "cash_shifts" ADD COLUMN     "cash_count_details" JSONB,
ADD COLUMN     "shift_type" "ShiftType" NOT NULL DEFAULT 'MANANA',
ADD COLUMN     "subtotal_cash" DECIMAL(10,2),
ADD COLUMN     "subtotal_qr" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "stays" ADD COLUMN     "paid_amount" DECIMAL(10,2) NOT NULL DEFAULT 0.00;
