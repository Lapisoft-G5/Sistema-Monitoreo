import { useCallback, useEffect, useRef } from 'react';
import { safeSetLocalStorage } from '@/shared/lib/utils';
import { marcarFichaAbierta, marcarFichaCerrada } from '@/shared/lib/ficha-abierta';
import {
  aDatosFicha,
  claveEstadoLocal,
  leerEstadoGuardado,
  type EstadoFormularioFicha,
} from '../lib/estado-formulario';

/** Espera tras el último cambio antes de escribir en el navegador. */
export const RETARDO_AUTOGUARDADO_MS = 1500;

interface Opciones {
  /** Ficha abierta y editable: falso en solo lectura o finalizada. */
  activo: boolean;
  visitId?: string;
  templateId?: string;
  tipoVisita?: Parameters<typeof aDatosFicha>[1];
  estado: EstadoFormularioFicha;
}

/**
 * Autoguardado local de la ficha en llenado.
 *
 * Solo escribe en `localStorage`, con la misma clave y formato que lee la
 * hidratación; no llama a la API ni encola nada (eso sigue siendo «Guardar
 * borrador» y «Finalizar»). Evita perder lo llenado si la página se recarga.
 * Además registra la ficha como abierta para diferir la recarga por nueva versión.
 */
export function useAutoguardadoLocal({ activo, visitId, templateId, tipoVisita, estado }: Opciones) {
  /** Primer estado visto (el hidratado): no se escribe hasta que cambie. */
  const base = useRef<EstadoFormularioFicha | null>(null);
  const pendiente = useRef<EstadoFormularioFicha | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const vaciar = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
    const aEscribir = pendiente.current;
    pendiente.current = null;
    if (!aEscribir || !visitId || !tipoVisita) return;

    const clave = claveEstadoLocal(visitId, templateId);
    const previo = leerEstadoGuardado(localStorage.getItem(clave));
    // Una ficha ya finalizada no se reabre con un autoguardado tardío.
    if (previo?.estado === 'FINALIZADO') return;

    safeSetLocalStorage(
      clave,
      JSON.stringify({
        ...aDatosFicha(aEscribir, tipoVisita),
        estado: aEscribir.estado ?? previo?.estado ?? 'BORRADOR',
        autoguardadoEn: Date.now(),
      }),
    );
  }, [visitId, templateId, tipoVisita]);

  useEffect(() => {
    if (!activo) return;
    marcarFichaAbierta(vaciar);
    return () => {
      vaciar();
      marcarFichaCerrada(vaciar);
    };
  }, [activo, vaciar]);

  useEffect(() => {
    if (!activo) {
      base.current = null;
      return;
    }
    if (base.current === null) {
      base.current = estado;
      return;
    }
    if (estado === base.current) return;

    pendiente.current = estado;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(vaciar, RETARDO_AUTOGUARDADO_MS);
  }, [activo, estado, vaciar]);
}
