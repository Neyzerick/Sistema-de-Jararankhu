/**
 * Utilidad de evaluación y clasificación de contraseñas
 * Alineada con las recomendaciones modernas de NIST SP 800-63B y OWASP ASVS.
 */

export type PasswordStrengthLevel = 'débil' | 'intermedio' | 'fuerte';

export interface PasswordStrengthResult {
  level: PasswordStrengthLevel;
  isValid: boolean;
  score: 1 | 2 | 3;
  hasMinLength: boolean;
  isStrongLength: boolean;
  hasLower: boolean;
  hasUpper: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  typesCount: number;
  hasObviousSequence: boolean;
  feedback: string[];
}

/**
 * Detecta patrones repetitivos, palabras comunes o secuencias numéricas/alfabéticas obvias.
 */
export function hasObviousSequences(password: string): boolean {
  if (!password) return false;
  const lower = password.toLowerCase();

  // 1. Repetición consecutiva del mismo carácter 3 o más veces (ej. "aaa", "111", "@@@")
  if (/(.)\1{2,}/i.test(password)) {
    return true;
  }

  // 2. Patrones de teclado o palabras predecibles comunes
  const commonPatterns = [
    '1234', '2345', '3456', '4567', '5678', '6789', '7890',
    '4321', '5432', '6543', '7654', '8765', '9876',
    'abcd', 'bcde', 'cdef', 'defg', 'qwer', 'asdf', 'zxcv',
    'admin', 'password', 'pass123', 'jararankhu', 'anticafe'
  ];
  for (const pattern of commonPatterns) {
    if (lower.includes(pattern)) {
      return true;
    }
  }

  // 3. Secuencias alfanuméricas continuas ascendentes o descendentes de 4 o más caracteres
  for (let i = 0; i <= password.length - 4; i++) {
    const c1 = lower.charCodeAt(i);
    const c2 = lower.charCodeAt(i + 1);
    const c3 = lower.charCodeAt(i + 2);
    const c4 = lower.charCodeAt(i + 3);

    const isAlphaNum = (c: number) =>
      (c >= 48 && c <= 57) || (c >= 97 && c <= 122);

    if (isAlphaNum(c1) && isAlphaNum(c2) && isAlphaNum(c3) && isAlphaNum(c4)) {
      if (c2 === c1 + 1 && c3 === c2 + 1 && c4 === c3 + 1) {
        return true;
      }
      if (c2 === c1 - 1 && c3 === c2 - 1 && c4 === c3 - 1) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Clasifica una contraseña en tres niveles exactos:
 * 1. Débil: Menos de 8 caracteres o uso exclusivo de un solo tipo de carácter.
 * 2. Intermedio: De 8 a 11 caracteres, combinando al menos 2 o 3 tipos de caracteres (letras mayúsculas, minúsculas, números).
 * 3. Fuerte: 12 o más caracteres, combinando obligatoriamente 4 tipos de caracteres (minúsculas, mayúsculas, números y símbolos) y sin secuencias obvias.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const pwd = password || '';
  const length = pwd.length;

  const hasLower = /[a-z]/.test(pwd);
  const hasUpper = /[A-Z]/.test(pwd);
  const hasNumber = /[0-9]/.test(pwd);
  const hasSymbol = /[^a-zA-Z0-9]/.test(pwd);

  const typesCount = [hasLower, hasUpper, hasNumber, hasSymbol].filter(Boolean).length;
  const hasObviousSequence = hasObviousSequences(pwd);

  const feedback: string[] = [];

  if (length < 8) {
    feedback.push('Debe tener al menos 8 caracteres');
  }
  if (typesCount <= 1) {
    feedback.push('Debe combinar diferentes tipos de caracteres (mayúsculas, minúsculas, números o símbolos)');
  }
  if (hasObviousSequence) {
    feedback.push('Evita secuencias obvias (ej. 1234, abcd) o caracteres repetidos');
  }

  let level: PasswordStrengthLevel;
  let score: 1 | 2 | 3;

  // 1. Débil: Menos de 8 caracteres o uso exclusivo de un solo tipo de carácter.
  if (length < 8 || typesCount <= 1) {
    level = 'débil';
    score = 1;
  }
  // 3. Fuerte: 12 o más caracteres, combinando obligatoriamente 4 tipos de caracteres y sin secuencias obvias.
  else if (length >= 12 && typesCount === 4 && !hasObviousSequence) {
    level = 'fuerte';
    score = 3;
  }
  // 2. Intermedio: De 8 a 11 caracteres con al menos 2 o 3 tipos (o >= 12 que no cumple todos los criterios de fuerte).
  else {
    level = 'intermedio';
    score = 2;
  }

  // De acuerdo con OWASP/NIST, las contraseñas "débiles" deben ser rechazadas.
  const isValid = level !== 'débil';

  return {
    level,
    isValid,
    score,
    hasMinLength: length >= 8,
    isStrongLength: length >= 12,
    hasLower,
    hasUpper,
    hasNumber,
    hasSymbol,
    typesCount,
    hasObviousSequence,
    feedback,
  };
}
