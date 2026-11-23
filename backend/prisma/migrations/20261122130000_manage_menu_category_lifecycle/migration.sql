BEGIN;

ALTER TABLE "categorias_menu"
  ADD COLUMN "is_archived" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "was_assigned" BOOLEAN NOT NULL DEFAULT FALSE;

-- Antes de esta migración no se registraban todas las asignaciones históricas.
UPDATE "categorias_menu" SET "was_assigned" = TRUE;

CREATE FUNCTION "registrar_asignacion_categoria_menu"() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "categorias_menu" WHERE "id" = NEW."category" AND NOT "is_archived"
  ) THEN
    RAISE foreign_key_violation USING MESSAGE = 'La categoría del producto debe existir y estar activa';
  END IF;

  UPDATE "categorias_menu"
  SET "was_assigned" = TRUE
  WHERE "id" = NEW."category" AND NOT "was_assigned";

  RETURN NEW;
END;
$$;

CREATE TRIGGER "registrar_asignacion_categoria_menu"
BEFORE INSERT OR UPDATE OF "category" ON "items_menu"
FOR EACH ROW EXECUTE FUNCTION "registrar_asignacion_categoria_menu"();

COMMIT;
