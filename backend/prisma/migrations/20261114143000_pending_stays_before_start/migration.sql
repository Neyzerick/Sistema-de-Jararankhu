-- Un grupo puede registrarse y elegir sus consumos antes de que inicie su
-- estadía. PENDIENTE evita que su tiempo corra hasta la confirmación explícita.
ALTER TYPE "StayStatus" ADD VALUE IF NOT EXISTS 'PENDIENTE';
