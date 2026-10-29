import crypto from 'crypto';

/**
 * Genera una contraseña temporal aleatoria segura que cumple con los requisitos del sistema:
 * - 10 caracteres combinando letras mayúsculas, minúsculas, números y símbolos
 * - No predecible y validada por la política de seguridad
 */
export function generateTemporaryPassword(): string {
  const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lowers = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';

  const chars = [
    uppers[crypto.randomInt(0, uppers.length)],
    uppers[crypto.randomInt(0, uppers.length)],
    lowers[crypto.randomInt(0, lowers.length)],
    lowers[crypto.randomInt(0, lowers.length)],
    lowers[crypto.randomInt(0, lowers.length)],
    digits[crypto.randomInt(0, digits.length)],
    digits[crypto.randomInt(0, digits.length)],
    symbols[crypto.randomInt(0, symbols.length)],
    symbols[crypto.randomInt(0, symbols.length)],
    digits[crypto.randomInt(0, digits.length)],
  ];

  // Algoritmo Fisher-Yates para barajar los caracteres
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}
