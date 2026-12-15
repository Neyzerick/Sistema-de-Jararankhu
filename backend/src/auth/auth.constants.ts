export const CONSTANTES_AUTENTICACION = {
  /**
   * Factor de costo de bcrypt para generar el hash.
   */
  RONDAS_BCRYPT: 10,

  /**
   * Longitud mínima de la contraseña.
   */
  LONGITUD_MINIMA_CLAVE: 8,

  /**
   * Algoritmo de firma de los tokens JWT.
   */
  ALGORITMO_JWT: 'HS256' as const,

  /**
   * Número máximo de intentos fallidos consecutivos antes de bloquear la cuenta.
   */
  MAXIMO_INTENTOS_FALLIDOS: 3,

  /**
   * Longitud máxima admitida en el formulario de cambio de contraseña.
   */
  LONGITUD_MAXIMA_CLAVE: 128,

  /**
   * Duración del bloqueo temporal de la cuenta, en minutos.
   */
  MINUTOS_DE_BLOQUEO: 5,
};
