import { hidratarFormulario, type FuenteDeEstado } from './estado-formulario';
import { fichaAEstadoFormulario, type FichaPersistida } from './ficha-estado';

/**
 * Huella determinista del contenido de una ficha tal como la ve el formulario.
 *
 * La ficha del servidor no trae fecha de modificación, así que el autoguardado
 * local guarda la huella de la ficha del servidor de la que partió (su `base`).
 * Al reabrir, si la huella actual del servidor coincide con esa base, nadie
 * guardó en otro lado y lo local es más reciente; si difiere, manda el servidor.
 *
 * Se normaliza para que sea la misma antes y después de ir y volver del backend:
 * se ignora `estado`, las entradas vacías o en falso (el servidor no las
 * distingue de las ausentes) y el contexto se compara con números.
 */
const podar = <T,>(registro: Record<string, T>, descartar: (v: T) => boolean) =>
  Object.fromEntries(Object.entries(registro).filter(([, v]) => !descartar(v)));

/** Serialización con claves ordenadas, estable entre ejecuciones. */
function estable(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(estable).join(',')}]`;
  if (valor && typeof valor === 'object') {
    const claves = Object.keys(valor).sort();
    return `{${claves
      .map((k) => `${JSON.stringify(k)}:${estable((valor as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(valor) ?? 'null';
}

/** Hash djb2 en hexadecimal. */
function hash(texto: string): string {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

/**
 * Huella de la ficha del servidor, por la misma ruta que sigue la hidratación:
 * `fichaAEstadoFormulario` y luego `huellaDeFicha`. Sin ficha, la de «vacío».
 * Úsese tanto al fijar la `base` como al compararla, para que no diverjan.
 */
export const huellaDelServidor = (ficha: FichaPersistida | null | undefined): string =>
  huellaDeFicha(ficha ? fichaAEstadoFormulario(ficha) : null);

export function huellaDeFicha(fuente: FuenteDeEstado | null | undefined): string {
  const f = hidratarFormulario(fuente);
  const vacio = (v: string) => v === '';
  return hash(
    estable({
      checkedAspects: podar(f.checkedAspects, (v) => !v),
      selectedLevels: podar(f.selectedLevels, vacio),
      generalComments: f.generalComments,
      sugerencias: f.sugerencias,
      compromisos: f.compromisos,
      rubricComments: podar(f.rubricComments, vacio),
      preguntaExtraAnswers: f.preguntaExtraAnswers,
      respuestasEjeItem: f.respuestasEjeItem,
      evidenciaUrls: podar(f.evidenciaUrls, vacio),
      observacionesEjeItem: podar(f.observacionesEjeItem, vacio),
      contexto: {
        area: f.contexto.area,
        grado: f.contexto.grado,
        seccion: f.contexto.seccion,
        alumnos: Number(f.contexto.alumnos) || 0,
        alumnosNee: Number(f.contexto.alumnosNee) || 0,
      },
    }),
  );
}
