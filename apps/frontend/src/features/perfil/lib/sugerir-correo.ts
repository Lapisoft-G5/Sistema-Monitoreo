/**
 * Errores de tipeo frecuentes en dominios de correo personal.
 * Clave: dominio mal escrito (minusculas); valor: dominio correcto.
 */
const DOMINIOS_CORREGIDOS: Record<string, string> = {
  'gamail.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.com.pe': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outloock.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
};

/** Devuelve el correo corregido si el dominio parece un error de tipeo; si no, null. */
export const sugerirCorreo = (correo: string): string | null => {
  const limpio = correo.trim();
  const arroba = limpio.lastIndexOf('@');
  if (arroba <= 0) return null;

  const local = limpio.slice(0, arroba);
  const dominio = limpio.slice(arroba + 1).toLowerCase();
  const corregido = DOMINIOS_CORREGIDOS[dominio];

  return corregido ? `${local}@${corregido}` : null;
};
