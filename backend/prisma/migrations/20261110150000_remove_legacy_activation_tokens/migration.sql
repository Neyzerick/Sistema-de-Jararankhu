-- El flujo de activación por enlace fue retirado; el alta usa claves temporales.
BEGIN;

DROP TABLE IF EXISTS "tokens_activacion";

-- Las cuentas pendientes no tenían acceso. Se conservan desactivadas hasta
-- que un administrador les genere una clave temporal.
UPDATE "usuarios" SET "access_status" = 'INACTIVE' WHERE "access_status" = 'PENDING_ACTIVATION';
ALTER TABLE "usuarios" ALTER COLUMN "access_status" DROP DEFAULT;
CREATE TYPE "AccessStatus_new" AS ENUM ('ACTIVE', 'INACTIVE');
ALTER TABLE "usuarios" ALTER COLUMN "access_status" TYPE "AccessStatus_new"
  USING ("access_status"::text::"AccessStatus_new");
DROP TYPE "AccessStatus";
ALTER TYPE "AccessStatus_new" RENAME TO "AccessStatus";
ALTER TABLE "usuarios" ALTER COLUMN "access_status" SET DEFAULT 'ACTIVE';

COMMIT;
