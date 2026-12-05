import { useCallback, useEffect, useRef } from 'react';
import { safeSetLocalStorage } from '@/shared/lib/utils';
import { marcarFichaAbierta, marcarFichaCerrada } from '@/shared/lib/ficha-abierta';
import {
  aDatosFicha,
  claveEstadoLocal,
  leerEstadoGuardado,
  type ContextoDeAula,
  type EstadoFormularioFicha,
} from '../lib/estado-formulario';
import { huellaDeFicha } from '../lib/huella-ficha';

/** Espera tras el último cambio antes de escribir en el navegador. */
export const RETARDO_AUTOGUARDADO_MS = 1500;

interface Opciones {
  /** Ficha abierta y editable: falso en solo lectura o finalizada. */
  activo: boolean;
  visitId?: string;
  templateId?: string;
  tipoVisita?: Parameters<typeof aDatosFicha>[1];
  estado: EstadoFormularioFicha;
  /**
   * Huella de la ficha del servidor tal como se cargó (la de «vacío» si se confirmó
   * que no existe). `null` si no se conoce el servidor: no se inventa una base.
   */
  huellaBase: string | null;
}

/**
 * Autoguardado local de la ficha en llenado.
 *
 * Solo escribe en `localStorage`, con la misma clave y formato que lee la
 * hidratación; no llama a la API ni encola nada (eso sigue siendo «Guardar
 * borrador» y «Finalizar»). Evita perder lo llenado si la página se recarga.
 * Además registra la ficha como abierta para diferir la recarga por nueva versión.
 *
 * Cada autoguardado lleva la `base`: la huella del servidor de la que parten los
 * cambios. Un guardado manual online la reemplaza por la de lo guardado; con la
 * cola offline no cambia hasta que se sincronice. No se escribe nada si el
 * formulario no difiere de la base.
 */
export function useAutoguardadoLocal({
  activo,
  visitId,
  templateId,
  tipoVisita,
  estado,
  huellaBase,
}: Opciones) {
  /** Primer estado visto (el hidratado): no se escribe hasta que cambie. */
  const base = useRef<EstadoFormularioFicha | null>(null);
  const pendiente = useRef<EstadoFormularioFicha | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autocompletado = useRef<Partial<ContextoDeAula>>({});
  const montadoEn = useRef(0);

  /** Registra lo que el autocompletado escribió, para no tomarlo como edición. */
  const alAutocompletar = useCallback((sugerido: Partial<ContextoDeAula>) => {
    autocompletado.current = { ...autocompletado.current, ...sugerido };
  }, []);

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

    // La base es la del servidor al cargar, salvo que en esta sesión un guardado
    // manual online la haya fijado de nuevo.
    const baseVigente =
      previo?.base && previo.baseEn && previo.baseEn >= montadoEn.current
        ? previo.base
        : huellaBase;

    // Lo que solo escribió el autocompletado no cuenta como edición.
    const comparable: EstadoFormularioFicha = { ...aEscribir, contexto: { ...aEscribir.contexto } };
    for (const [campo, valor] of Object.entries(autocompletado.current)) {
      const k = campo as keyof ContextoDeAula;
      if (comparable.contexto[k] === valor && base.current) {
        (comparable.contexto as unknown as Record<string, unknown>)[k] = base.current.contexto[k];
      }
    }
    // Sin servidor conocido se compara contra lo hidratado al abrir.
    const referencia =
      baseVigente ?? (base.current ? huellaDeFicha(aDatosFicha(base.current, tipoVisita)) : null);
    const difiere = huellaDeFicha(aDatosFicha(comparable, tipoVisita)) !== referencia;

    // Sin diferencias no se deja marca; si había una, se retira conservando el contenido.
    if (!difiere && !previo?.autoguardadoEn) return;

    safeSetLocalStorage(
      clave,
      JSON.stringify({
        ...aDatosFicha(aEscribir, tipoVisita),
        estado: aEscribir.estado ?? previo?.estado ?? 'BORRADOR',
        ...(difiere ? { autoguardadoEn: Date.now() } : {}),
        ...(baseVigente ? { base: baseVigente, baseEn: Date.now() } : {}),
      }),
    );
  }, [visitId, templateId, tipoVisita, huellaBase]);

  useEffect(() => {
    if (!activo) return;
    if (!montadoEn.current) montadoEn.current = Date.now();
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

  /** Escribe de inmediato un estado (p. ej. tras subir una evidencia), con la misma lógica. */
  const guardarAhora = useCallback(
    (nuevo: EstadoFormularioFicha) => {
      pendiente.current = nuevo;
      vaciar();
    },
    [vaciar],
  );

  return { alAutocompletar, guardarAhora };
}
