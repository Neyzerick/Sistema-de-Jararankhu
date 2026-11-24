/**
 * Clasificación y validación de contraseñas para el frontend
 * Alineada con las recomendaciones modernas de NIST y OWASP.
 */

export type NivelFortalezaClave = 'débil' | 'intermedio' | 'fuerte';

export interface ResultadoFortalezaClave {
  nivel: NivelFortalezaClave;
  esValida: boolean;
  puntuacion: 1 | 2 | 3;
  cumpleLongitudMinima: boolean;
  cumpleLongitudFuerte: boolean;
  tieneMinusculas: boolean;
  tieneMayusculas: boolean;
  tieneNumero: boolean;
  tieneSimbolo: boolean;
  cantidadTipos: number;
  contieneSecuenciaObvia: boolean;
  avisos: string[];
}

/**
 * Detecta patrones repetitivos, palabras comunes o secuencias numéricas/alfabéticas obvias.
 */
export function tieneSecuenciasObvias(clave: string): boolean {
  if (!clave) return false;
  const minusculas = clave.toLowerCase();

  // 1. Repetición consecutiva de caracteres 3 o más veces
  if (/(.)\1{2,}/i.test(clave)) {
    return true;
  }

  // 2. Patrones predecibles comunes
  const patronesComunes = [
    '1234', '2345', '3456', '4567', '5678', '6789', '7890',
    '4321', '5432', '6543', '7654', '8765', '9876',
    'abcd', 'bcde', 'cdef', 'defg', 'qwer', 'asdf', 'zxcv',
    'admin', 'password', 'pass123', 'jararankhu', 'anticafe'
  ];
  for (const patron of patronesComunes) {
    if (minusculas.includes(patron)) {
      return true;
    }
  }

  // 3. Secuencias alfanuméricas continuas ascendentes o descendentes de 4 o más caracteres
  for (let i = 0; i <= clave.length - 4; i++) {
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
export function evaluarFortalezaClave(clave: string): ResultadoFortalezaClave {
  const contrasena = clave || '';
  const longitud = contrasena.length;

  const tieneMinusculas = /[a-z]/.test(contrasena);
  const tieneMayusculas = /[A-Z]/.test(contrasena);
  const tieneNumero = /[0-9]/.test(contrasena);
  const tieneSimbolo = /[^a-zA-Z0-9]/.test(contrasena);

  const cantidadTipos = [tieneMinusculas, tieneMayusculas, tieneNumero, tieneSimbolo].filter(Boolean).length;
  const contieneSecuenciaObvia = tieneSecuenciasObvias(contrasena);

  const aviso: string[] = [];

  if (longitud < 8) {
    aviso.push('Mínimo 8 caracteres');
  }
  if (cantidadTipos <= 1) {
    aviso.push('Combina al menos 2 tipos de caracteres (letras, números o símbolos)');
  }
  if (contieneSecuenciaObvia) {
    aviso.push('Evita secuencias obvias (ej. 1234, abcd) o caracteres repetidos');
  }

  let nivel: NivelFortalezaClave;
  let puntuacion: 1 | 2 | 3;

  // 1. Débil: Menos de 8 caracteres o uso exclusivo de un solo tipo de carácter.
  if (longitud < 8 || cantidadTipos <= 1) {
    nivel = 'débil';
    puntuacion = 1;
  }
  // 3. Fuerte: 12 o más caracteres, combinando obligatoriamente 4 tipos de caracteres y sin secuencias obvias.
  else if (longitud >= 12 && cantidadTipos === 4 && !contieneSecuenciaObvia) {
    nivel = 'fuerte';
    puntuacion = 3;
  }
  // 2. Intermedio: De 8 a 11 caracteres con al menos 2 o 3 tipos (o >= 12 que no cumple todos los criterios de fuerte).
  else {
    nivel = 'intermedio';
    puntuacion = 2;
  }

  const esValido = nivel !== 'débil';

  return {
    nivel,
    esValida: esValido,
    puntuacion,
    cumpleLongitudMinima: longitud >= 8,
    cumpleLongitudFuerte: longitud >= 12,
    tieneMinusculas,
    tieneMayusculas,
    tieneNumero,
    tieneSimbolo,
    cantidadTipos,
    contieneSecuenciaObvia,
    avisos: aviso,
  };
}
