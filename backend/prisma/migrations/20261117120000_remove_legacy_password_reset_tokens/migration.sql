-- Retira exclusivamente los tokens del flujo de recuperación pública abandonado.
-- Los usuarios, hashes de contraseña y registros de auditoría se conservan.
-- Al aplicar esta migración se eliminan los tokens antiguos, si los hubiera.
DROP TABLE "tokens_recuperacion";
