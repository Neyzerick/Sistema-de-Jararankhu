-- CreateEnum
CREATE TYPE "MenuCategory" AS ENUM ('BEBIDA_CALIENTE', 'BEBIDA_CALIENTE_ADICIONAL', 'BEBIDA_EMBOTELLADA', 'BEBIDA_FRIA', 'COCTEL_SIN_ALCOHOL', 'COMIDA_RAPIDA', 'FRAPPE', 'LICUADO', 'SANDWICH', 'SNACK', 'SNACK_LIQUIDO', 'OTRO');

-- CreateEnum
CREATE TYPE "MenuSubcategory" AS ENUM ('AGUA', 'CAFE', 'CASCADA', 'CASCADITA', 'COCTEL', 'COMBO', 'ENERGIZANTE', 'FRAPPE', 'FRAPPE_GRANDE', 'FRAPPE_PEQUENO', 'GASEOSA', 'INFUSION', 'LICUADO_GRANDE', 'LICUADO_PEQUENO', 'MATE', 'NOODLES', 'RAMEN', 'SANDWICH', 'SNACK_DULCE', 'SNACK_SALADO', 'SODA', 'TE', 'YELI', 'YOGUR', 'OTRO');

-- DropForeignKey
ALTER TABLE "detalles_pago" DROP CONSTRAINT IF EXISTS "detalles_pago_order_item_id_fkey";
ALTER TABLE "detalles_pago" DROP CONSTRAINT IF EXISTS "detalles_pago_payment_id_fkey";
ALTER TABLE "detalles_pago" DROP CONSTRAINT IF EXISTS "detalles_pago_stay_member_id_fkey";
ALTER TABLE "estadia_miembros" DROP CONSTRAINT IF EXISTS "estadia_miembros_stay_id_fkey";
ALTER TABLE "items_pedido" DROP CONSTRAINT IF EXISTS "items_pedido_payment_id_fkey";
ALTER TABLE "pagos" DROP CONSTRAINT IF EXISTS "pagos_cash_shift_id_fkey";
ALTER TABLE "pagos" DROP CONSTRAINT IF EXISTS "pagos_stay_id_fkey";
ALTER TABLE "pagos" DROP CONSTRAINT IF EXISTS "pagos_stay_member_id_fkey";

-- AlterTable items_menu preservando los datos existentes mediante casting explícito
ALTER TABLE "items_menu" 
  ALTER COLUMN "category" TYPE "MenuCategory" USING ("category"::"MenuCategory"),
  ALTER COLUMN "category" SET DEFAULT 'BEBIDA_FRIA',
  ALTER COLUMN "category" SET NOT NULL,
  ALTER COLUMN "subcategory" TYPE "MenuSubcategory" USING ("subcategory"::"MenuSubcategory");

-- CreateIndex
CREATE INDEX "detalles_pago_payment_id_idx" ON "detalles_pago"("payment_id");
CREATE INDEX "detalles_pago_stay_member_id_idx" ON "detalles_pago"("stay_member_id");
CREATE INDEX "detalles_pago_order_item_id_idx" ON "detalles_pago"("order_item_id");
CREATE INDEX "detalles_pago_type_idx" ON "detalles_pago"("type");
CREATE INDEX "estadia_miembros_stay_id_idx" ON "estadia_miembros"("stay_id");
CREATE INDEX "estadia_miembros_stay_id_payment_status_idx" ON "estadia_miembros"("stay_id", "payment_status");
CREATE INDEX "estadia_miembros_status_idx" ON "estadia_miembros"("status");
CREATE INDEX "estadias_status_start_time_idx" ON "estadias"("status", "start_time");
CREATE INDEX "estadias_status_payment_status_idx" ON "estadias"("status", "payment_status");
CREATE INDEX "estadias_created_at_idx" ON "estadias"("created_at");
CREATE INDEX "estadias_user_id_idx" ON "estadias"("user_id");
CREATE INDEX "items_menu_category_is_available_display_order_idx" ON "items_menu"("category", "is_available", "display_order");
CREATE INDEX "items_pedido_order_id_status_idx" ON "items_pedido"("order_id", "status");
CREATE INDEX "items_pedido_menu_item_id_idx" ON "items_pedido"("menu_item_id");
CREATE INDEX "items_pedido_payment_id_idx" ON "items_pedido"("payment_id");
CREATE INDEX "items_pedido_is_paid_idx" ON "items_pedido"("is_paid");
CREATE INDEX "movimientos_caja_cash_shift_id_idx" ON "movimientos_caja"("cash_shift_id");
CREATE INDEX "movimientos_caja_user_id_idx" ON "movimientos_caja"("user_id");
CREATE INDEX "movimientos_caja_created_at_idx" ON "movimientos_caja"("created_at");
CREATE INDEX "pagos_stay_id_idx" ON "pagos"("stay_id");
CREATE INDEX "pagos_cash_shift_id_idx" ON "pagos"("cash_shift_id");
CREATE INDEX "pagos_stay_member_id_idx" ON "pagos"("stay_member_id");
CREATE INDEX "pagos_user_id_idx" ON "pagos"("user_id");
CREATE INDEX "pagos_status_idx" ON "pagos"("status");
CREATE INDEX "pagos_created_at_idx" ON "pagos"("created_at");
CREATE INDEX "pedidos_stay_id_status_idx" ON "pedidos"("stay_id", "status");
CREATE INDEX "pedidos_status_sent_at_idx" ON "pedidos"("status", "sent_at");
CREATE INDEX "pedidos_user_id_idx" ON "pedidos"("user_id");
CREATE INDEX "registros_auditoria_entity_entity_id_idx" ON "registros_auditoria"("entity", "entity_id");
CREATE INDEX "registros_auditoria_user_id_idx" ON "registros_auditoria"("user_id");
CREATE INDEX "registros_auditoria_created_at_idx" ON "registros_auditoria"("created_at");
CREATE INDEX "turnos_caja_status_idx" ON "turnos_caja"("status");
CREATE INDEX "turnos_caja_user_id_idx" ON "turnos_caja"("user_id");
CREATE INDEX "turnos_caja_opened_at_idx" ON "turnos_caja"("opened_at");
CREATE INDEX "usuarios_access_status_idx" ON "usuarios"("access_status");

-- AddForeignKey con ON DELETE RESTRICT para integridad financiera
ALTER TABLE "estadia_miembros" ADD CONSTRAINT "estadia_miembros_stay_id_fkey" FOREIGN KEY ("stay_id") REFERENCES "estadias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_stay_id_fkey" FOREIGN KEY ("stay_id") REFERENCES "estadias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_stay_member_id_fkey" FOREIGN KEY ("stay_member_id") REFERENCES "estadia_miembros"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_cash_shift_id_fkey" FOREIGN KEY ("cash_shift_id") REFERENCES "turnos_caja"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "detalles_pago" ADD CONSTRAINT "detalles_pago_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "pagos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "detalles_pago" ADD CONSTRAINT "detalles_pago_stay_member_id_fkey" FOREIGN KEY ("stay_member_id") REFERENCES "estadia_miembros"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "detalles_pago" ADD CONSTRAINT "detalles_pago_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "items_pedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "items_pedido" ADD CONSTRAINT "items_pedido_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "pagos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Validaciones a nivel base de datos (CHECK constraints)

-- 1. Validaciones en estadias: montos no negativos, personas > 0, horas > 0, salida >= entrada
ALTER TABLE "estadias"
  ADD CONSTRAINT "estadias_people_count_positive" CHECK ("people_count" > 0),
  ADD CONSTRAINT "estadias_requested_hours_positive" CHECK ("requested_hours" > 0),
  ADD CONSTRAINT "estadias_end_time_valid" CHECK ("end_time" IS NULL OR "end_time" >= "start_time"),
  ADD CONSTRAINT "estadias_paid_amount_non_negative" CHECK ("paid_amount" >= 0),
  ADD CONSTRAINT "estadias_time_cost_non_negative" CHECK ("time_cost" IS NULL OR "time_cost" >= 0);

-- 2. Validaciones en estadia_miembros: salida >= entrada, montos no negativos
ALTER TABLE "estadia_miembros"
  ADD CONSTRAINT "estadia_miembros_end_time_valid" CHECK ("end_time" IS NULL OR "end_time" >= "start_time"),
  ADD CONSTRAINT "estadia_miembros_paid_amount_non_negative" CHECK ("paid_amount" >= 0),
  ADD CONSTRAINT "estadia_miembros_time_cost_non_negative" CHECK ("time_cost" IS NULL OR "time_cost" >= 0);

-- 3. Validaciones en turnos_caja: montos no negativos, cierre >= apertura
ALTER TABLE "turnos_caja"
  ADD CONSTRAINT "turnos_caja_initial_cash_non_negative" CHECK ("initial_cash" >= 0),
  ADD CONSTRAINT "turnos_caja_closed_at_valid" CHECK ("closed_at" IS NULL OR "closed_at" >= "opened_at");

-- 4. Validaciones en movimientos_caja: montos positivos
ALTER TABLE "movimientos_caja"
  ADD CONSTRAINT "movimientos_caja_amount_positive" CHECK ("amount" > 0);

-- 5. Validaciones en pagos: montos positivos, personas > 0, salida >= entrada
ALTER TABLE "pagos"
  ADD CONSTRAINT "pagos_amount_positive" CHECK ("amount" > 0),
  ADD CONSTRAINT "pagos_people_count_positive" CHECK ("people_count" > 0),
  ADD CONSTRAINT "pagos_amount_cash_non_negative" CHECK ("amount_cash" IS NULL OR "amount_cash" >= 0),
  ADD CONSTRAINT "pagos_amount_qr_non_negative" CHECK ("amount_qr" IS NULL OR "amount_qr" >= 0),
  ADD CONSTRAINT "pagos_amount_received_non_negative" CHECK ("amount_received" IS NULL OR "amount_received" >= 0),
  ADD CONSTRAINT "pagos_change_non_negative" CHECK ("change" IS NULL OR "change" >= 0),
  ADD CONSTRAINT "pagos_end_time_valid" CHECK ("end_time" IS NULL OR "start_time" IS NULL OR "end_time" >= "start_time");

-- 6. Validaciones en detalles_pago: cantidades > 0, precios no negativos, subtotales no negativos, salida >= entrada
ALTER TABLE "detalles_pago"
  ADD CONSTRAINT "detalles_pago_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "detalles_pago_unit_price_non_negative" CHECK ("unit_price" >= 0),
  ADD CONSTRAINT "detalles_pago_subtotal_non_negative" CHECK ("subtotal" >= 0),
  ADD CONSTRAINT "detalles_pago_end_time_valid" CHECK ("end_time" IS NULL OR "start_time" IS NULL OR "end_time" >= "start_time");

-- 7. Validaciones en items_menu: precios no negativos
ALTER TABLE "items_menu"
  ADD CONSTRAINT "items_menu_price_non_negative" CHECK ("price" IS NULL OR "price" >= 0);

-- 8. Validaciones en items_pedido: cantidades mayores a cero
ALTER TABLE "items_pedido"
  ADD CONSTRAINT "items_pedido_quantity_positive" CHECK ("quantity" > 0);
