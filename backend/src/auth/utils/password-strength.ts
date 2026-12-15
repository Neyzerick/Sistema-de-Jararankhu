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
export function tieneSecuenciasObvias(contrasena: string): boolean {
  if (!contrasena) return false;
  const minusculas = contrasena.toLowerCase();

  // 1. Repetición consecutiva del mismo carácter 3 o más veces (ej. "aaa", "111", "@@@")
  if (/(.)\1{2,}/i.test(contrasena)) {
    return true;
  }

  // 2. Patrones de teclado o palabras predecibles comunes
  const patronesComunes = [
    '1234', '2345', '3456', '4567', '5678', '6789', '7890',
    '4321', '5432', '6543', '7654', '8765', '9876',
    'abcd', 'bcde', 'cdef', 'defg', 'qwer', 'asdf', 'zxcv',
    'admin', 'password', 'pass123', 'jararankhu', 'anticafe'
  ];
  for (const pattern of patronesComunes) {
    if (minusculas.includes(pattern)) {
      return true;
    }
  }

  // 3. Secuencias alfanuméricas continuas ascendentes o descendentes de 4 o más caracteres
  for (let i = 0; i <= contrasena.length - 4; i++) {
    const c1 = minusculas.charCodeAt(i);
    const c2 = minusculas.charCodeAt(i + 1);
    const c3 = minusculas.charCodeAt(i + 2);
    const c4 = minusculas.charCodeAt(i + 3);

    const esAlfanumerico = (c: number) =>
      (c >= 48 && c <= 57) || (c >= 97 && c <= 122);

    if (esAlfanumerico(c1) && esAlfanumerico(c2) && esAlfanumerico(c3) && esAlfanumerico(c4)) {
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
export function evaluarFortalezaClave(contrasena: string): PasswordStrengthResult {
  const clave = contrasena || '';
  const longitud = clave.length;

  const tieneMinusculas = /[a-z]/.test(clave);
  const tieneMayusculas = /[A-Z]/.test(clave);
  const tieneNumero = /[0-9]/.test(clave);
  const tieneSimbolo = /[^a-zA-Z0-9]/.test(clave);

  const cantidadDeTipos = [tieneMinusculas, tieneMayusculas, tieneNumero, tieneSimbolo].filter(Boolean).length;
  const contieneSecuenciaObvia = tieneSecuenciasObvias(clave);

  const recomendaciones: string[] = [];

  if (longitud < 8) {
    recomendaciones.push('Debe tener al menos 8 caracteres');
  }
  if (cantidadDeTipos <= 1) {
    recomendaciones.push('Debe combinar diferentes tipos de caracteres (mayúsculas, minúsculas, números o símbolos)');
  }
  if (contieneSecuenciaObvia) {
    recomendaciones.push('Evita secuencias obvias (ej. 1234, abcd) o caracteres repetidos');
  }

  let nivel: PasswordStrengthLevel;
  let puntuacion: 1 | 2 | 3;

  // 1. Débil: Menos de 8 caracteres o uso exclusivo de un solo tipo de carácter.
  if (longitud < 8 || cantidadDeTipos <= 1) {
    nivel = 'débil';
    puntuacion = 1;
  }
  // 3. Fuerte: 12 o más caracteres, combinando obligatoriamente 4 tipos de caracteres y sin secuencias obvias.
  else if (longitud >= 12 && cantidadDeTipos === 4 && !contieneSecuenciaObvia) {
    nivel = 'fuerte';
    puntuacion = 3;
  }
  // 2. Intermedio: De 8 a 11 caracteres con al menos 2 o 3 tipos (o >= 12 que no cumple todos los criterios de fuerte).
  else {
    nivel = 'intermedio';
    puntuacion = 2;
  }

  // De acuerdo con OWASP/NIST, las contraseñas "débiles" deben ser rechazadas.
  const esValida = nivel !== 'débil';

  return {
    level: nivel,
    isValid: esValida,
    score: puntuacion,
    hasMinLength: longitud >= 8,
    isStrongLength: longitud >= 12,
    hasLower: tieneMinusculas,
    hasUpper: tieneMayusculas,
    hasNumber: tieneNumero,
    hasSymbol: tieneSimbolo,
    typesCount: cantidadDeTipos,
    hasObviousSequence: contieneSecuenciaObvia,
    feedback: recomendaciones,
  };
}
