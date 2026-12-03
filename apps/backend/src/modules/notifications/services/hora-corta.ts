/**
 * «HH:mm» de una hora guardada como «HH:mm:ss».
 *
 * `horaInicio` y `horaPropuesta` son texto con segundos; los mensajes mostraban
 * «09:50:00». Devuelve null si no hay hora, para que quien arma el texto decida
 * cómo omitirla.
 */
export function horaCorta(hora: string | null | undefined): string | null {
  const limpia = hora?.trim();
  return limpia ? limpia.slice(0, 5) : null;
}
