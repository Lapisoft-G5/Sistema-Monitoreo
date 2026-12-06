import { useState } from 'react';
import { safeSetLocalStorage } from '@/shared/lib/utils';
import { huellaDeFicha } from '../lib/huella-ficha';
import { claveEstadoLocal, leerEstadoGuardado } from '../lib/estado-formulario';
import type { FuenteDeEstado } from '../lib/estado-formulario';

/**
 * Carga la ficha una vez por visita abierta.
 *
 * La fuente es el estado recibido, o el borrador local, o el formulario en
 * blanco. Un borrador ilegible se descarta: impedir abrir la ficha sería peor
 * que perderlo.
 *
 * Si hay un autoguardado y el servidor ya no es el que le sirvió de base, no se
 * decide solo: se muestra el servidor, la copia local queda intacta en el
 * navegador y se devuelve como `copiaEnConflicto` para que el usuario elija.
 * Mientras tanto el autoguardado debe estar inactivo.
 *
 * Se ajusta durante el render en vez de diferirse con `setTimeout(…, 0)` dentro
 * de un efecto. La condición de «una vez por visita» queda escrita en el código
 * y no depende de que las dependencias de un efecto se mantengan estables: hoy
 * lo son —`initialState` viene memoizado desde `ReportesGrid`— pero nada lo
 * garantizaba, y volver a hidratar borraría lo que el evaluador llevara escrito.
 */

interface Opciones {
  abierta: boolean;
  visitaId?: string;
  templateId?: string;
  /** Estado con el que abrir la ficha, si se reabre una ya cargada. */
  initialState?: FuenteDeEstado | null;
  hidratar: (fuente: FuenteDeEstado | null) => void;
}

export function useHidratacionDeFicha({
  abierta,
  visitaId,
  templateId,
  initialState,
  hidratar,
}: Opciones) {
  const [hidratadaPara, setHidratadaPara] = useState<string | null>(null);
  const claveHidratacion = `${visitaId ?? ''}:${templateId ?? ''}`;
  const [copiaEnConflicto, setCopiaEnConflicto] = useState<FuenteDeEstado | null>(null);

  if (abierta && visitaId && hidratadaPara !== claveHidratacion) {
    setHidratadaPara(claveHidratacion);
    const local = leerEstadoGuardado(localStorage.getItem(claveEstadoLocal(visitaId, templateId)));
    let fuente: FuenteDeEstado | null;
    let conflicto: FuenteDeEstado | null = null;
    if (initialState?.estado === 'FINALIZADO') {
      fuente = initialState;
    } else if (
      local?.autoguardadoEn &&
      // `undefined` = servidor desconocido (apertura en frío, ficha aún sin cargar,
      // sin red): no hay con qué comparar y no se descarta nada. `null` = servidor
      // confirmado sin ficha. Un autoguardado sin base se escribió sin conocer
      // el servidor y tampoco puede refutarse.
      (initialState === undefined || !local.base || local.base === huellaDeFicha(initialState))
    ) {
      // Autoguardado local: son ediciones posteriores al último guardado manual
      // (que borra la marca) y el servidor sigue igual que cuando se empezó a
      // editar (misma huella): nadie guardó en otro lado. Lo local gana entero.
      fuente = local;
    } else if (local?.autoguardadoEn) {
      // El servidor cambió (otro equipo, o un guardado a medias): se muestra,
      // pero la copia local no se toca hasta que el usuario decida.
      conflicto = local;
      fuente = initialState ?? null;
    } else if (initialState && local) {
      fuente = {
        ...local,
        ...initialState,
        generalComments: initialState.generalComments || local.generalComments || '',
        sugerencias: initialState.sugerencias || local.sugerencias || '',
        compromisos: initialState.compromisos || local.compromisos || '',
        evidenciaUrls: { ...(local.evidenciaUrls ?? {}), ...(initialState.evidenciaUrls ?? {}) },
        observacionesEjeItem: { ...(local.observacionesEjeItem ?? {}), ...(initialState.observacionesEjeItem ?? {}) },
        rubricComments: { ...(local.rubricComments ?? {}), ...(initialState.rubricComments ?? {}) },
      };
    } else {
      fuente = initialState ?? local;
    }
    setCopiaEnConflicto(conflicto);
    hidratar(fuente);
  }

  // Al cerrar se olvida, para que la próxima apertura vuelva a cargar.
  if (!abierta && hidratadaPara !== null) {
    setHidratadaPara(null);
    setCopiaEnConflicto(null);
  }

  /** Carga la copia local y la rebasa sobre el servidor actual, para que siga ganando. */
  const recuperarCopiaLocal = () => {
    if (!visitaId || !copiaEnConflicto) return;
    // `BORRADOR`: el servidor no está cerrado y el autoguardado no pisa un `FINALIZADO`.
    const copia: FuenteDeEstado = {
      ...copiaEnConflicto,
      estado: 'BORRADOR',
      base: huellaDeFicha(initialState),
      baseEn: Date.now(),
    };
    safeSetLocalStorage(claveEstadoLocal(visitaId, templateId), JSON.stringify(copia));
    hidratar(copia);
    setCopiaEnConflicto(null);
  };

  const descartarCopiaLocal = () => {
    if (!visitaId) return;
    localStorage.removeItem(claveEstadoLocal(visitaId, templateId));
    setCopiaEnConflicto(null);
  };

  return { copiaEnConflicto, recuperarCopiaLocal, descartarCopiaLocal };
}
