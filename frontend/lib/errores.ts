/**
 * Extrae un mensaje legible de un error desconocido (throw/catch en TS).
 * Evita el uso de `any` y centraliza el manejo de errores del frontend.
 */
export function obtenerMensajeError(error: unknown, valorAlternativo: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim()) {
    return error;
  }
  return valorAlternativo;
}
