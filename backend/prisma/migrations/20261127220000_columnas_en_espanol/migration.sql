-- Renombrar columnas en sitio conserva datos, tipos, restricciones y valores por defecto.
BEGIN;

SET LOCAL lock_timeout = '5s';

-- usuarios
ALTER TABLE "usuarios" RENAME COLUMN "username" TO "nombre_usuario";
ALTER TABLE "usuarios" RENAME COLUMN "first_name" TO "nombres";
ALTER TABLE "usuarios" RENAME COLUMN "last_name" TO "apellidos";
ALTER TABLE "usuarios" RENAME COLUMN "email" TO "correo_electronico";
ALTER TABLE "usuarios" RENAME COLUMN "password_hash" TO "hash_contrasena";
ALTER TABLE "usuarios" RENAME COLUMN "access_status" TO "estado_acceso";
ALTER TABLE "usuarios" RENAME COLUMN "must_change_password" TO "debe_cambiar_contrasena";
ALTER TABLE "usuarios" RENAME COLUMN "failed_login_attempts" TO "intentos_fallidos_acceso";
ALTER TABLE "usuarios" RENAME COLUMN "locked_until" TO "bloqueado_hasta";
ALTER TABLE "usuarios" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "usuarios" RENAME COLUMN "updated_at" TO "actualizado_en";
ALTER INDEX "usuarios_username_key" RENAME TO "usuarios_nombre_usuario_key";
ALTER INDEX "usuarios_email_key" RENAME TO "usuarios_correo_electronico_key";
ALTER INDEX "usuarios_access_status_idx" RENAME TO "usuarios_estado_acceso_idx";

-- roles
ALTER TABLE "roles" RENAME COLUMN "name" TO "nombre";
ALTER TABLE "roles" RENAME COLUMN "description" TO "descripcion";
ALTER INDEX "roles_name_key" RENAME TO "roles_nombre_key";

-- usuario_roles
ALTER TABLE "usuario_roles" RENAME COLUMN "user_id" TO "usuario_id";
ALTER TABLE "usuario_roles" RENAME COLUMN "role_id" TO "rol_id";
ALTER TABLE "usuario_roles" RENAME COLUMN "assigned_at" TO "asignado_en";
ALTER TABLE "usuario_roles" RENAME CONSTRAINT "usuario_roles_user_id_fkey" TO "usuario_roles_usuario_id_fkey";
ALTER TABLE "usuario_roles" RENAME CONSTRAINT "usuario_roles_role_id_fkey" TO "usuario_roles_rol_id_fkey";
ALTER INDEX "usuario_roles_user_id_role_id_key" RENAME TO "usuario_roles_usuario_id_rol_id_key";

-- estadias
ALTER TABLE "estadias" RENAME COLUMN "client_name" TO "nombre_cliente";
ALTER TABLE "estadias" RENAME COLUMN "people_count" TO "cantidad_personas";
ALTER TABLE "estadias" RENAME COLUMN "requested_hours" TO "horas_solicitadas";
ALTER TABLE "estadias" RENAME COLUMN "user_id" TO "usuario_id";
ALTER TABLE "estadias" RENAME COLUMN "start_time" TO "hora_inicio";
ALTER TABLE "estadias" RENAME COLUMN "end_time" TO "hora_fin";
ALTER TABLE "estadias" RENAME COLUMN "status" TO "estado";
ALTER TABLE "estadias" RENAME COLUMN "payment_status" TO "estado_pago";
ALTER TABLE "estadias" RENAME COLUMN "total_minutes" TO "minutos_totales";
ALTER TABLE "estadias" RENAME COLUMN "time_cost" TO "costo_tiempo";
ALTER TABLE "estadias" RENAME COLUMN "paid_amount" TO "monto_pagado";
ALTER TABLE "estadias" RENAME COLUMN "tv_fee" TO "cargo_tv";
ALTER TABLE "estadias" RENAME COLUMN "tv_fee_paid" TO "cargo_tv_pagado";
ALTER TABLE "estadias" RENAME COLUMN "yapa_thresholds" TO "umbrales_yapa";
ALTER TABLE "estadias" RENAME COLUMN "notes" TO "notas";
ALTER TABLE "estadias" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "estadias" RENAME COLUMN "updated_at" TO "actualizado_en";
ALTER TABLE "estadias" RENAME CONSTRAINT "estadias_user_id_fkey" TO "estadias_usuario_id_fkey";
ALTER INDEX "estadias_status_start_time_idx" RENAME TO "estadias_estado_hora_inicio_idx";
ALTER INDEX "estadias_status_payment_status_idx" RENAME TO "estadias_estado_estado_pago_idx";
ALTER INDEX "estadias_created_at_idx" RENAME TO "estadias_creado_en_idx";
ALTER INDEX "estadias_user_id_idx" RENAME TO "estadias_usuario_id_idx";

-- estadia_miembros
ALTER TABLE "estadia_miembros" RENAME COLUMN "stay_id" TO "estadia_id";
ALTER TABLE "estadia_miembros" RENAME COLUMN "name" TO "nombre";
ALTER TABLE "estadia_miembros" RENAME COLUMN "start_time" TO "hora_inicio";
ALTER TABLE "estadia_miembros" RENAME COLUMN "end_time" TO "hora_fin";
ALTER TABLE "estadia_miembros" RENAME COLUMN "total_minutes" TO "minutos_totales";
ALTER TABLE "estadia_miembros" RENAME COLUMN "time_cost" TO "costo_tiempo";
ALTER TABLE "estadia_miembros" RENAME COLUMN "paid_amount" TO "monto_pagado";
ALTER TABLE "estadia_miembros" RENAME COLUMN "status" TO "estado";
ALTER TABLE "estadia_miembros" RENAME COLUMN "payment_status" TO "estado_pago";
ALTER TABLE "estadia_miembros" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "estadia_miembros" RENAME COLUMN "updated_at" TO "actualizado_en";
ALTER TABLE "estadia_miembros" RENAME CONSTRAINT "estadia_miembros_stay_id_fkey" TO "estadia_miembros_estadia_id_fkey";
ALTER INDEX "estadia_miembros_stay_id_idx" RENAME TO "estadia_miembros_estadia_id_idx";
ALTER INDEX "estadia_miembros_stay_id_payment_status_idx" RENAME TO "estadia_miembros_estadia_id_estado_pago_idx";
ALTER INDEX "estadia_miembros_status_idx" RENAME TO "estadia_miembros_estado_idx";

-- turnos_caja
ALTER TABLE "turnos_caja" RENAME COLUMN "user_id" TO "usuario_id";
ALTER TABLE "turnos_caja" RENAME COLUMN "closed_by_user_id" TO "usuario_cierre_id";
ALTER TABLE "turnos_caja" RENAME COLUMN "shift_type" TO "tipo_turno";
ALTER TABLE "turnos_caja" RENAME COLUMN "opened_at" TO "abierto_en";
ALTER TABLE "turnos_caja" RENAME COLUMN "closed_at" TO "cerrado_en";
ALTER TABLE "turnos_caja" RENAME COLUMN "initial_cash" TO "efectivo_inicial";
ALTER TABLE "turnos_caja" RENAME COLUMN "expected_cash" TO "efectivo_esperado";
ALTER TABLE "turnos_caja" RENAME COLUMN "actual_cash" TO "efectivo_contado";
ALTER TABLE "turnos_caja" RENAME COLUMN "difference" TO "diferencia";
ALTER TABLE "turnos_caja" RENAME COLUMN "subtotal_cash" TO "subtotal_efectivo";
ALTER TABLE "turnos_caja" RENAME COLUMN "total_sales" TO "total_ventas";
ALTER TABLE "turnos_caja" RENAME COLUMN "cash_carryover" TO "fondo_siguiente_turno";
ALTER TABLE "turnos_caja" RENAME COLUMN "cash_count_details" TO "detalle_arqueo";
ALTER TABLE "turnos_caja" RENAME COLUMN "status" TO "estado";
ALTER TABLE "turnos_caja" RENAME COLUMN "notes" TO "notas";
ALTER TABLE "turnos_caja" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "turnos_caja" RENAME COLUMN "updated_at" TO "actualizado_en";
ALTER TABLE "turnos_caja" RENAME CONSTRAINT "turnos_caja_user_id_fkey" TO "turnos_caja_usuario_id_fkey";
ALTER TABLE "turnos_caja" RENAME CONSTRAINT "turnos_caja_closed_by_user_id_fkey" TO "turnos_caja_usuario_cierre_id_fkey";
ALTER INDEX "turnos_caja_status_idx" RENAME TO "turnos_caja_estado_idx";
ALTER INDEX "turnos_caja_user_id_idx" RENAME TO "turnos_caja_usuario_id_idx";
ALTER INDEX "turnos_caja_opened_at_idx" RENAME TO "turnos_caja_abierto_en_idx";

-- movimientos_caja
ALTER TABLE "movimientos_caja" RENAME COLUMN "cash_shift_id" TO "turno_caja_id";
ALTER TABLE "movimientos_caja" RENAME COLUMN "user_id" TO "usuario_id";
ALTER TABLE "movimientos_caja" RENAME COLUMN "type" TO "tipo";
ALTER TABLE "movimientos_caja" RENAME COLUMN "payment_method" TO "metodo_pago";
ALTER TABLE "movimientos_caja" RENAME COLUMN "amount" TO "monto";
ALTER TABLE "movimientos_caja" RENAME COLUMN "amount_cash" TO "monto_efectivo";
ALTER TABLE "movimientos_caja" RENAME COLUMN "amount_qr" TO "monto_qr";
ALTER TABLE "movimientos_caja" RENAME COLUMN "reason" TO "motivo";
ALTER TABLE "movimientos_caja" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "movimientos_caja" RENAME CONSTRAINT "movimientos_caja_cash_shift_id_fkey" TO "movimientos_caja_turno_caja_id_fkey";
ALTER TABLE "movimientos_caja" RENAME CONSTRAINT "movimientos_caja_user_id_fkey" TO "movimientos_caja_usuario_id_fkey";
ALTER INDEX "movimientos_caja_cash_shift_id_idx" RENAME TO "movimientos_caja_turno_caja_id_idx";
ALTER INDEX "movimientos_caja_user_id_idx" RENAME TO "movimientos_caja_usuario_id_idx";
ALTER INDEX "movimientos_caja_created_at_idx" RENAME TO "movimientos_caja_creado_en_idx";

-- cobros_pendientes
ALTER TABLE "cobros_pendientes" RENAME COLUMN "stay_id" TO "estadia_id";
ALTER TABLE "cobros_pendientes" RENAME COLUMN "cutoff_at" TO "hora_corte";
ALTER TABLE "cobros_pendientes" RENAME COLUMN "pricing_scheme_id" TO "tarifario_id";
ALTER TABLE "cobros_pendientes" RENAME COLUMN "pricing_version_name" TO "nombre_version_tarifario";
ALTER TABLE "cobros_pendientes" RENAME COLUMN "members" TO "integrantes";
ALTER INDEX "cobros_pendientes_stay_id_key" RENAME TO "cobros_pendientes_estadia_id_key";
ALTER TABLE "cobros_pendientes" RENAME CONSTRAINT "cobros_pendientes_stay_id_fkey" TO "cobros_pendientes_estadia_id_fkey";

-- pagos
ALTER TABLE "pagos" RENAME COLUMN "payment_number" TO "numero_pago";
ALTER TABLE "pagos" RENAME COLUMN "stay_id" TO "estadia_id";
ALTER TABLE "pagos" RENAME COLUMN "stay_member_id" TO "integrante_estadia_id";
ALTER TABLE "pagos" RENAME COLUMN "checkout_attempt_id" TO "intento_cobro_id";
ALTER TABLE "pagos" RENAME COLUMN "cash_shift_id" TO "turno_caja_id";
ALTER TABLE "pagos" RENAME COLUMN "user_id" TO "usuario_id";
ALTER TABLE "pagos" RENAME COLUMN "people_count" TO "cantidad_personas";
ALTER TABLE "pagos" RENAME COLUMN "start_time" TO "hora_inicio";
ALTER TABLE "pagos" RENAME COLUMN "end_time" TO "hora_fin";
ALTER TABLE "pagos" RENAME COLUMN "total_minutes" TO "minutos_totales";
ALTER TABLE "pagos" RENAME COLUMN "method" TO "metodo_pago";
ALTER TABLE "pagos" RENAME COLUMN "amount" TO "monto";
ALTER TABLE "pagos" RENAME COLUMN "amount_cash" TO "monto_efectivo";
ALTER TABLE "pagos" RENAME COLUMN "amount_qr" TO "monto_qr";
ALTER TABLE "pagos" RENAME COLUMN "amount_received" TO "monto_recibido";
ALTER TABLE "pagos" RENAME COLUMN "change" TO "cambio";
ALTER TABLE "pagos" RENAME COLUMN "status" TO "estado";
ALTER TABLE "pagos" RENAME COLUMN "is_amount_modified" TO "monto_modificado";
ALTER TABLE "pagos" RENAME COLUMN "original_amount" TO "monto_original";
ALTER TABLE "pagos" RENAME COLUMN "modification_reason" TO "motivo_modificacion";
ALTER TABLE "pagos" RENAME COLUMN "pricing_scheme_id" TO "tarifario_id";
ALTER TABLE "pagos" RENAME COLUMN "pricing_version_name" TO "nombre_version_tarifario";
ALTER TABLE "pagos" RENAME COLUMN "notes" TO "notas";
ALTER TABLE "pagos" RENAME COLUMN "created_at" TO "creado_en";
ALTER INDEX "pagos_checkout_attempt_id_key" RENAME TO "pagos_intento_cobro_id_key";
ALTER TABLE "pagos" RENAME CONSTRAINT "pagos_stay_id_fkey" TO "pagos_estadia_id_fkey";
ALTER TABLE "pagos" RENAME CONSTRAINT "pagos_stay_member_id_fkey" TO "pagos_integrante_estadia_id_fkey";
ALTER TABLE "pagos" RENAME CONSTRAINT "pagos_cash_shift_id_fkey" TO "pagos_turno_caja_id_fkey";
ALTER TABLE "pagos" RENAME CONSTRAINT "pagos_pricing_scheme_id_fkey" TO "pagos_tarifario_id_fkey";
ALTER TABLE "pagos" RENAME CONSTRAINT "pagos_user_id_fkey" TO "pagos_usuario_id_fkey";
ALTER INDEX "pagos_stay_id_idx" RENAME TO "pagos_estadia_id_idx";
ALTER INDEX "pagos_cash_shift_id_idx" RENAME TO "pagos_turno_caja_id_idx";
ALTER INDEX "pagos_stay_member_id_idx" RENAME TO "pagos_integrante_estadia_id_idx";
ALTER INDEX "pagos_pricing_scheme_id_idx" RENAME TO "pagos_tarifario_id_idx";
ALTER INDEX "pagos_user_id_idx" RENAME TO "pagos_usuario_id_idx";
ALTER INDEX "pagos_status_idx" RENAME TO "pagos_estado_idx";
ALTER INDEX "pagos_created_at_idx" RENAME TO "pagos_creado_en_idx";

-- detalles_pago
ALTER TABLE "detalles_pago" RENAME COLUMN "payment_id" TO "pago_id";
ALTER TABLE "detalles_pago" RENAME COLUMN "type" TO "tipo";
ALTER TABLE "detalles_pago" RENAME COLUMN "description" TO "descripcion";
ALTER TABLE "detalles_pago" RENAME COLUMN "quantity" TO "cantidad";
ALTER TABLE "detalles_pago" RENAME COLUMN "unit_price" TO "precio_unitario";
ALTER TABLE "detalles_pago" RENAME COLUMN "start_time" TO "hora_inicio";
ALTER TABLE "detalles_pago" RENAME COLUMN "end_time" TO "hora_fin";
ALTER TABLE "detalles_pago" RENAME COLUMN "total_minutes" TO "minutos_totales";
ALTER TABLE "detalles_pago" RENAME COLUMN "stay_member_id" TO "integrante_estadia_id";
ALTER TABLE "detalles_pago" RENAME COLUMN "order_item_id" TO "item_pedido_id";
ALTER TABLE "detalles_pago" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "detalles_pago" RENAME CONSTRAINT "detalles_pago_payment_id_fkey" TO "detalles_pago_pago_id_fkey";
ALTER TABLE "detalles_pago" RENAME CONSTRAINT "detalles_pago_stay_member_id_fkey" TO "detalles_pago_integrante_estadia_id_fkey";
ALTER TABLE "detalles_pago" RENAME CONSTRAINT "detalles_pago_order_item_id_fkey" TO "detalles_pago_item_pedido_id_fkey";
ALTER INDEX "detalles_pago_payment_id_idx" RENAME TO "detalles_pago_pago_id_idx";
ALTER INDEX "detalles_pago_stay_member_id_idx" RENAME TO "detalles_pago_integrante_estadia_id_idx";
ALTER INDEX "detalles_pago_order_item_id_idx" RENAME TO "detalles_pago_item_pedido_id_idx";
ALTER INDEX "detalles_pago_type_idx" RENAME TO "detalles_pago_tipo_idx";

-- registros_auditoria
ALTER TABLE "registros_auditoria" RENAME COLUMN "action" TO "accion";
ALTER TABLE "registros_auditoria" RENAME COLUMN "entity" TO "entidad";
ALTER TABLE "registros_auditoria" RENAME COLUMN "entity_id" TO "entidad_id";
ALTER TABLE "registros_auditoria" RENAME COLUMN "user_id" TO "usuario_id";
ALTER TABLE "registros_auditoria" RENAME COLUMN "details" TO "detalles";
ALTER TABLE "registros_auditoria" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "registros_auditoria" RENAME CONSTRAINT "registros_auditoria_user_id_fkey" TO "registros_auditoria_usuario_id_fkey";
ALTER INDEX "registros_auditoria_entity_entity_id_idx" RENAME TO "registros_auditoria_entidad_entidad_id_idx";
ALTER INDEX "registros_auditoria_user_id_idx" RENAME TO "registros_auditoria_usuario_id_idx";
ALTER INDEX "registros_auditoria_created_at_idx" RENAME TO "registros_auditoria_creado_en_idx";

-- categorias_menu
ALTER TABLE "categorias_menu" RENAME COLUMN "name" TO "nombre";
ALTER TABLE "categorias_menu" RENAME COLUMN "normalized_name" TO "nombre_normalizado";
ALTER TABLE "categorias_menu" RENAME COLUMN "is_archived" TO "archivado";
ALTER TABLE "categorias_menu" RENAME COLUMN "was_assigned" TO "tuvo_asignaciones";
ALTER INDEX "categorias_menu_normalized_name_key" RENAME TO "categorias_menu_nombre_normalizado_key";

-- items_menu
ALTER TABLE "items_menu" RENAME COLUMN "name" TO "nombre";
ALTER TABLE "items_menu" RENAME COLUMN "description" TO "descripcion";
ALTER TABLE "items_menu" RENAME COLUMN "category" TO "categoria_id";
ALTER TABLE "items_menu" RENAME COLUMN "price" TO "precio";
ALTER TABLE "items_menu" RENAME COLUMN "image_url" TO "url_imagen";
ALTER TABLE "items_menu" RENAME COLUMN "is_complimentary" TO "es_cortesia";
ALTER TABLE "items_menu" RENAME COLUMN "is_available" TO "disponible";
ALTER TABLE "items_menu" RENAME COLUMN "is_additional" TO "es_adicional";
ALTER TABLE "items_menu" RENAME COLUMN "is_yapa" TO "es_yapa";
ALTER TABLE "items_menu" RENAME COLUMN "destination" TO "destino";
ALTER TABLE "items_menu" RENAME COLUMN "complimentary_order" TO "orden_cortesia";
ALTER TABLE "items_menu" RENAME COLUMN "additional_order" TO "orden_adicional";
ALTER TABLE "items_menu" RENAME COLUMN "yapa_order" TO "orden_yapa";
ALTER TABLE "items_menu" RENAME COLUMN "is_archived" TO "archivado";
ALTER TABLE "items_menu" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "items_menu" RENAME COLUMN "updated_at" TO "actualizado_en";
ALTER TABLE "items_menu" RENAME CONSTRAINT "items_menu_category_fkey" TO "items_menu_categoria_id_fkey";
ALTER INDEX "items_menu_category_is_available_idx" RENAME TO "items_menu_categoria_id_disponible_idx";
ALTER INDEX "items_menu_is_archived_idx" RENAME TO "items_menu_archivado_idx";

-- fotos_items_menu
ALTER TABLE "fotos_items_menu" RENAME COLUMN "menu_item_id" TO "producto_menu_id";
ALTER TABLE "fotos_items_menu" RENAME COLUMN "content" TO "contenido";
ALTER INDEX "fotos_items_menu_menu_item_id_key" RENAME TO "fotos_items_menu_producto_menu_id_key";
ALTER TABLE "fotos_items_menu" RENAME CONSTRAINT "fotos_items_menu_menu_item_id_fkey" TO "fotos_items_menu_producto_menu_id_fkey";

-- pedidos
ALTER TABLE "pedidos" RENAME COLUMN "stay_id" TO "estadia_id";
ALTER TABLE "pedidos" RENAME COLUMN "user_id" TO "usuario_id";
ALTER TABLE "pedidos" RENAME COLUMN "batch_number" TO "numero_comanda";
ALTER TABLE "pedidos" RENAME COLUMN "status" TO "estado";
ALTER TABLE "pedidos" RENAME COLUMN "notes" TO "notas";
ALTER TABLE "pedidos" RENAME COLUMN "sent_at" TO "enviado_en";
ALTER TABLE "pedidos" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "pedidos" RENAME COLUMN "updated_at" TO "actualizado_en";
ALTER TABLE "pedidos" RENAME CONSTRAINT "pedidos_stay_id_fkey" TO "pedidos_estadia_id_fkey";
ALTER TABLE "pedidos" RENAME CONSTRAINT "pedidos_user_id_fkey" TO "pedidos_usuario_id_fkey";
ALTER INDEX "pedidos_stay_id_status_idx" RENAME TO "pedidos_estadia_id_estado_idx";
ALTER INDEX "pedidos_status_sent_at_idx" RENAME TO "pedidos_estado_enviado_en_idx";
ALTER INDEX "pedidos_user_id_idx" RENAME TO "pedidos_usuario_id_idx";

-- items_pedido
ALTER TABLE "items_pedido" RENAME COLUMN "order_id" TO "pedido_id";
ALTER TABLE "items_pedido" RENAME COLUMN "menu_item_id" TO "producto_menu_id";
ALTER TABLE "items_pedido" RENAME COLUMN "quantity" TO "cantidad";
ALTER TABLE "items_pedido" RENAME COLUMN "upsize_quantity" TO "cantidad_agrandada";
ALTER TABLE "items_pedido" RENAME COLUMN "unit_price" TO "precio_unitario";
ALTER TABLE "items_pedido" RENAME COLUMN "destination" TO "destino";
ALTER TABLE "items_pedido" RENAME COLUMN "upsize_unit_price" TO "precio_unitario_agrandado";
ALTER TABLE "items_pedido" RENAME COLUMN "prepared_regular_quantity" TO "cantidad_normal_preparada";
ALTER TABLE "items_pedido" RENAME COLUMN "prepared_upsize_quantity" TO "cantidad_agrandada_preparada";
ALTER TABLE "items_pedido" RENAME COLUMN "delivered_regular_quantity" TO "cantidad_normal_entregada";
ALTER TABLE "items_pedido" RENAME COLUMN "delivered_upsize_quantity" TO "cantidad_agrandada_entregada";
ALTER TABLE "items_pedido" RENAME COLUMN "notes" TO "notas";
ALTER TABLE "items_pedido" RENAME COLUMN "is_complimentary" TO "es_cortesia";
ALTER TABLE "items_pedido" RENAME COLUMN "yapa_member_id" TO "integrante_yapa_id";
ALTER TABLE "items_pedido" RENAME COLUMN "yapa_after_minutes" TO "minutos_umbral_yapa";
ALTER TABLE "items_pedido" RENAME COLUMN "status" TO "estado";
ALTER TABLE "items_pedido" RENAME COLUMN "is_paid" TO "pagado";
ALTER TABLE "items_pedido" RENAME COLUMN "paid_quantity" TO "cantidad_pagada";
ALTER TABLE "items_pedido" RENAME COLUMN "paid_upsize_quantity" TO "cantidad_agrandada_pagada";
ALTER TABLE "items_pedido" RENAME COLUMN "paid_at" TO "pagado_en";
ALTER TABLE "items_pedido" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "items_pedido" RENAME COLUMN "updated_at" TO "actualizado_en";
ALTER TABLE "items_pedido" RENAME COLUMN "payment_id" TO "pago_id";
ALTER TABLE "items_pedido" RENAME CONSTRAINT "items_pedido_order_id_fkey" TO "items_pedido_pedido_id_fkey";
ALTER TABLE "items_pedido" RENAME CONSTRAINT "items_pedido_menu_item_id_fkey" TO "items_pedido_producto_menu_id_fkey";
ALTER TABLE "items_pedido" RENAME CONSTRAINT "items_pedido_payment_id_fkey" TO "items_pedido_pago_id_fkey";
ALTER TABLE "items_pedido" RENAME CONSTRAINT "items_pedido_yapa_member_id_fkey" TO "items_pedido_integrante_yapa_id_fkey";
ALTER INDEX "items_pedido_yapa_member_id_yapa_after_minutes_key" RENAME TO "items_pedido_integrante_yapa_id_minutos_umbral_yapa_key";
ALTER INDEX "items_pedido_order_id_status_idx" RENAME TO "items_pedido_pedido_id_estado_idx";
ALTER INDEX "items_pedido_menu_item_id_idx" RENAME TO "items_pedido_producto_menu_id_idx";
ALTER INDEX "items_pedido_payment_id_idx" RENAME TO "items_pedido_pago_id_idx";
ALTER INDEX "items_pedido_is_paid_idx" RENAME TO "items_pedido_pagado_idx";

-- tarifarios
ALTER TABLE "tarifarios" RENAME COLUMN "name" TO "nombre";
ALTER TABLE "tarifarios" RENAME COLUMN "description" TO "descripcion";
ALTER TABLE "tarifarios" RENAME COLUMN "is_active" TO "activo";
ALTER TABLE "tarifarios" RENAME COLUMN "start_date" TO "fecha_inicio";
ALTER TABLE "tarifarios" RENAME COLUMN "end_date" TO "fecha_fin";
ALTER TABLE "tarifarios" RENAME COLUMN "all_day_rate" TO "tarifa_dia_completo";
ALTER TABLE "tarifarios" RENAME COLUMN "drinks_per_person" TO "bebidas_por_persona";
ALTER TABLE "tarifarios" RENAME COLUMN "upsize_price" TO "precio_agrandado";
ALTER TABLE "tarifarios" RENAME COLUMN "created_by_id" TO "usuario_creador_id";
ALTER TABLE "tarifarios" RENAME COLUMN "created_at" TO "creado_en";
ALTER TABLE "tarifarios" RENAME COLUMN "updated_at" TO "actualizado_en";
ALTER TABLE "tarifarios" RENAME CONSTRAINT "tarifarios_created_by_id_fkey" TO "tarifarios_usuario_creador_id_fkey";
ALTER INDEX "tarifarios_is_active_idx" RENAME TO "tarifarios_activo_idx";

-- tarifario_tramos
ALTER TABLE "tarifario_tramos" RENAME COLUMN "pricing_scheme_id" TO "tarifario_id";
ALTER TABLE "tarifario_tramos" RENAME COLUMN "from_minutes" TO "desde_minutos";
ALTER TABLE "tarifario_tramos" RENAME COLUMN "to_minutes" TO "hasta_minutos";
ALTER TABLE "tarifario_tramos" RENAME COLUMN "price" TO "precio";
ALTER TABLE "tarifario_tramos" RENAME COLUMN "order_index" TO "orden";
ALTER TABLE "tarifario_tramos" RENAME CONSTRAINT "tarifario_tramos_pricing_scheme_id_fkey" TO "tarifario_tramos_tarifario_id_fkey";
ALTER INDEX "tarifario_tramos_pricing_scheme_id_idx" RENAME TO "tarifario_tramos_tarifario_id_idx";

-- tarifario_cortesias
ALTER TABLE "tarifario_cortesias" RENAME COLUMN "pricing_scheme_id" TO "tarifario_id";
ALTER TABLE "tarifario_cortesias" RENAME COLUMN "after_minutes" TO "despues_de_minutos";
ALTER TABLE "tarifario_cortesias" RENAME COLUMN "description" TO "descripcion";
ALTER TABLE "tarifario_cortesias" RENAME CONSTRAINT "tarifario_cortesias_pricing_scheme_id_fkey" TO "tarifario_cortesias_tarifario_id_fkey";
ALTER INDEX "tarifario_cortesias_pricing_scheme_id_idx" RENAME TO "tarifario_cortesias_tarifario_id_idx";

-- El cuerpo PL/pgSQL utiliza nombres de columnas y debe actualizarse junto al esquema.
CREATE OR REPLACE FUNCTION "registrar_asignacion_categoria_menu"() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "categorias_menu" WHERE "id" = NEW."categoria_id" AND NOT "archivado"
  ) THEN
    RAISE foreign_key_violation USING MESSAGE = 'La categoría del producto debe existir y estar activa';
  END IF;

  UPDATE "categorias_menu"
  SET "tuvo_asignaciones" = TRUE
  WHERE "id" = NEW."categoria_id" AND NOT "tuvo_asignaciones";

  RETURN NEW;
END;
$$;

COMMIT;
