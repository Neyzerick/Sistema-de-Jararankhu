-- AlterTable
ALTER TABLE "items_menu" ADD COLUMN     "is_archived" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "pagos" ADD COLUMN     "pricing_scheme_id" TEXT,
ADD COLUMN     "pricing_version_name" TEXT;

-- CreateTable
CREATE TABLE "tarifarios" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "start_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "end_date" TIMESTAMP(3),
    "all_day_rate" DECIMAL(10,2) NOT NULL DEFAULT 30.00,
    "drinks_per_person" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tarifarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarifario_tramos" (
    "id" TEXT NOT NULL,
    "pricing_scheme_id" TEXT NOT NULL,
    "from_minutes" INTEGER NOT NULL,
    "to_minutes" INTEGER NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "order_index" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "tarifario_tramos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarifario_cortesias" (
    "id" TEXT NOT NULL,
    "pricing_scheme_id" TEXT NOT NULL,
    "after_minutes" INTEGER NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "tarifario_cortesias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tarifarios_is_active_idx" ON "tarifarios"("is_active");

-- CreateIndex
CREATE INDEX "tarifario_tramos_pricing_scheme_id_idx" ON "tarifario_tramos"("pricing_scheme_id");

-- CreateIndex
CREATE INDEX "tarifario_cortesias_pricing_scheme_id_idx" ON "tarifario_cortesias"("pricing_scheme_id");

-- CreateIndex
CREATE INDEX "items_menu_is_archived_idx" ON "items_menu"("is_archived");

-- CreateIndex
CREATE INDEX "pagos_pricing_scheme_id_idx" ON "pagos"("pricing_scheme_id");

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_pricing_scheme_id_fkey" FOREIGN KEY ("pricing_scheme_id") REFERENCES "tarifarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifarios" ADD CONSTRAINT "tarifarios_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifario_tramos" ADD CONSTRAINT "tarifario_tramos_pricing_scheme_id_fkey" FOREIGN KEY ("pricing_scheme_id") REFERENCES "tarifarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifario_cortesias" ADD CONSTRAINT "tarifario_cortesias_pricing_scheme_id_fkey" FOREIGN KEY ("pricing_scheme_id") REFERENCES "tarifarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
