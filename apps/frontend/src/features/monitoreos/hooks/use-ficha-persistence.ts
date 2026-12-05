import { toast } from 'sonner';
import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Cronograma } from '@entities/model-cronogramas';
import { FEATURES } from '@shared/config/features';
import { ErrorDeApi } from '@shared/config/api';
import { safeSetLocalStorage } from '@/shared/lib/utils';
import { huellaDelServidor } from '../lib/huella-ficha';
import { leerEstadoGuardado, type FuenteDeEstado } from '../lib/estado-formulario';
import { fichaAEstadoFormulario, type DatosFicha } from '../lib/ficha-estado';
import {
  finalizarFichaCompleta,
  guardarBorradorFicha,
  type PayloadFinalizarFicha,
} from '../lib/ficha-envio';
import { encolar } from '@features/offline/outbox';
import { esErrorDeRed } from '@features/offline/errores';

/** Qué se consiguió al recuperar la ficha cerrada de una visita. */
export type ResultadoFichaLlena = 'cargada' | 'sin-respaldo' | 'error';

/**
 * Persistencia de la ficha de monitoreo: borrador y cierre.
 *
 * Fase 5 de PLAN_REMEDIACION.md. `CalendarioSidebar` tenía dos manejadores de
 * unas ochenta líneas cada uno que compartían casi todo su cuerpo —crear la
 * ficha si no existe, recorrer las tres colecciones de respuestas, interpretar
 * el 409 de plantilla versionada—. La única diferencia real es el estado al que
 * pasa la visita y si además se cierra la ficha.
 *
 * Vive fuera del componente porque no es maquetación: es la escritura del
 * resultado de un monitoreo.
 */

/** Estado local de la ficha en curso, para recuperarla al reabrir el modal. */
const claveEstadoLocal = (visitId: string, pId?: string) =>
  pId ? `sistema-monitoreo:ficha-state:${visitId}:${pId}` : `sistema-monitoreo:ficha-state:${visitId}`;

/** Datos que trae el 409 cuando la plantilla en uso pasó a histórico. */
export interface PlantillaVersionada {
  visitId: string;
  plantillaVigenteId: string | null;
  plantillaVigenteNombre: string;
}

/** Campos del cuerpo del 409 por plantilla versionada. */
interface CuerpoPlantillaVersionada {
  code?: string;
  plantillaVigenteId?: string;
  plantillaVigenteNombre?: string;
  message?: string;
}

interface UseFichaPersistenceOptions {
  /** Plantilla con la que se está evaluando, para vincularla a la ficha. */
  plantillaId?: string;
  /** Se invoca cuando la escritura terminó bien. */
  onPersistido: () => void;
  /** Se invoca cuando el backend rechazó por plantilla versionada (ILA-0046). */
  onPlantillaVersionada: (contexto: PlantillaVersionada) => void;
}

export function useFichaPersistence({
  plantillaId,
  onPersistido,
  onPlantillaVersionada,
}: UseFichaPersistenceOptions) {
  const qc = useQueryClient();

  /** Refleja el nuevo estado de la visita en la caché, sin esperar al servidor. */
  const marcarEstadoVisita = useCallback(
    (visitId: string, estado: Cronograma['estado']) => {
      qc.setQueryData<Cronograma[]>(['cronogramas'], (previo) =>
        Array.isArray(previo)
          ? previo.map((c) => (c.id === visitId ? { ...c, estado } : c))
          : previo,
      );
    },
    [qc],
  );

  /**
   * Guarda la ficha en la cola de envío para subirla al recuperar la conexión, y
   * deja el estado local como si ya se hubiera enviado. El especialista sigue
   * trabajando sin perder nada.
   */
  const encolarEnvio = useCallback(
    async (
      tipo: 'guardar-borrador' | 'finalizar-ficha',
      payload: PayloadFinalizarFicha,
      estadoLocal: 'BORRADOR' | 'FINALIZADO',
    ) => {
      await encolar(tipo, payload);
      const clave = claveEstadoLocal(payload.visitId, plantillaId);
      const previo = leerEstadoGuardado(localStorage.getItem(clave));
      // Lo encolado aún no está en el servidor: el local se marca como más
      // reciente y conserva la base anterior, para ganarle a la ficha vieja del
      // servidor hasta que se sincronice.
      safeSetLocalStorage(
        clave,
        JSON.stringify({
          ...payload.datos,
          estado: estadoLocal,
          autoguardadoEn: previo?.autoguardadoEn ?? Date.now(),
          base: previo?.base,
          baseEn: previo?.baseEn,
        }),
      );
      marcarEstadoVisita(payload.visitId, estadoLocal === 'FINALIZADO' ? 'COMPLETADO' : 'EN_PROCESO');
      toast.info(
        estadoLocal === 'FINALIZADO'
          ? 'Sin conexión: la ficha quedó guardada y se enviará al recuperar internet.'
          : 'Sin conexión: el borrador quedó guardado y se enviará al recuperar internet.',
        { duration: 8000 },
      );
      onPersistido();
    },
    [marcarEstadoVisita, onPersistido, plantillaId],
  );

  /**
   * Traduce el fallo del backend. El 409 por plantilla versionada no es un
   * error para el usuario: es una migración que hay que ofrecerle.
   */
  const manejarFallo = useCallback(
    (error: unknown, visitId: string, accion: string) => {
      // El cliente (`request`) lanza `ErrorDeApi`: estado HTTP y cuerpo JSON.
      const cuerpo = (error instanceof ErrorDeApi ? error.cuerpo : null) as CuerpoPlantillaVersionada | null;

      if (error instanceof ErrorDeApi && error.estado === 409 && cuerpo?.code === 'PLANTILLA_VERSIONADA') {
        onPlantillaVersionada({
          visitId,
          plantillaVigenteId: cuerpo.plantillaVigenteId ?? null,
          plantillaVigenteNombre: cuerpo.plantillaVigenteNombre ?? 'Plantilla vigente',
        });
        return;
      }

      const mensaje =
        cuerpo?.message ??
        (error instanceof Error ? error.message : undefined) ??
        `Error desconocido al ${accion}.`;

      // Antes era un `alert()`: bloqueaba la pestaña sobre una ficha a medio
      // llenar y desaparecía al aceptarlo. El aviso dura lo suficiente para
      // leerlo y no tapa el formulario.
      toast.error(`No se pudo ${accion}`, { description: mensaje, duration: 10_000 });
      console.warn(`No se pudo ${accion} en backend:`, error);
    },
    [onPlantillaVersionada],
  );

  const guardarBorrador = useCallback(
    async (visitId: string, datos: DatosFicha) => {
      marcarEstadoVisita(visitId, 'EN_PROCESO');
      const payload: PayloadFinalizarFicha = { visitId, plantillaId, datos };

      try {
        await guardarBorradorFicha(payload);
        if (!FEATURES.apiOnly) {
          const clave = claveEstadoLocal(visitId, plantillaId);
          const previo = leerEstadoGuardado(localStorage.getItem(clave));
          // La base pasa a ser lo que quedó en el servidor, releído y huellado por
          // la misma ruta que la hidratación (el backend puede normalizar lo
          // enviado). Si la relectura falla se deja la base anterior: es lo seguro.
          let base: Pick<FuenteDeEstado, 'base' | 'baseEn'> = {
            base: previo?.base,
            baseEn: previo?.baseEn,
          };
          try {
            const { fichasApi } = await import('@/features/monitoreos/api/fichas.api');
            const releida = plantillaId
              ? await fichasApi.findByVisitaYPlantilla(visitId, plantillaId)
              : await fichasApi.findByVisita(visitId);
            if (releida) base = { base: huellaDelServidor(releida), baseEn: Date.now() };
          } catch (error) {
            console.warn('No se pudo releer la ficha para fijar la base del autoguardado:', error);
          }
          // Sin marca de autoguardado: lo guardado ya está en el servidor.
          safeSetLocalStorage(clave, JSON.stringify({ ...datos, estado: 'BORRADOR', ...base }));
        }
        await qc.invalidateQueries({ queryKey: ['fichas'] });
        await qc.invalidateQueries({ queryKey: ['cronogramas'] });
        await qc.invalidateQueries({ queryKey: ['reportes'] });
        onPersistido();
      } catch (error) {
        // Sin señal, no es un fallo: la ficha se encola y se envía al reconectar.
        if (esErrorDeRed(error)) await encolarEnvio('guardar-borrador', payload, 'BORRADOR');
        else manejarFallo(error, visitId, 'guardar borrador');
      }
    },
    [encolarEnvio, manejarFallo, marcarEstadoVisita, onPersistido, plantillaId, qc],
  );

  const finalizar = useCallback(
    async (visitId: string, datos: DatosFicha) => {
      const payload: PayloadFinalizarFicha = { visitId, plantillaId, datos };

      try {
        await finalizarFichaCompleta(payload);
        safeSetLocalStorage(
          claveEstadoLocal(visitId, plantillaId),
          JSON.stringify({ ...datos, estado: 'FINALIZADO' }),
        );
        marcarEstadoVisita(visitId, 'COMPLETADO');
        await qc.invalidateQueries({ queryKey: ['fichas'] });
        await qc.invalidateQueries({ queryKey: ['cronogramas'] });
        await qc.invalidateQueries({ queryKey: ['reportes'] });
        onPersistido();
      } catch (error) {
        if (esErrorDeRed(error)) await encolarEnvio('finalizar-ficha', payload, 'FINALIZADO');
        else manejarFallo(error, visitId, 'finalizar la ficha');
      }
    },
    [encolarEnvio, manejarFallo, marcarEstadoVisita, onPersistido, plantillaId, qc],
  );

  /**
   * Deja lista en el estado local una ficha ya cerrada, para poder reabrirla.
   *
   * Si no hay estado local la reconstruye desde el backend; sólo si tampoco hay
   * ficha recurre al relleno de demostración, que no escribe nada en un
   * despliegue real.
   */
  /**
   * Deja lista la ficha ya cerrada de una visita, para abrirla en modo lectura.
   *
   * Antes, cuando el backend no tenía ficha o la consulta fallaba, se sembraba
   * un relleno de demostración —doce aspectos marcados, todos los niveles en
   * III y IV y un párrafo de observaciones redactado— y el evaluador lo abría
   * creyendo que era el monitoreo que alguien levantó. El guardia era
   * `FEATURES.apiOnly`, que depende de `VITE_PERSISTENCE_MODE`: esa variable no
   * está puesta en ningún .env ni en el despliegue, así que el modo cae en
   * `hybrid` y el guardia nunca llegaba a cerrar.
   *
   * Ahora devuelve qué pasó y quien llama decide qué decir. Una ficha que no
   * está no se inventa.
   */
  const prepararFichaLlena = useCallback(
    async (visitId: string, pId?: string): Promise<ResultadoFichaLlena> => {
      // Lo que ya está en curso localmente manda: no se pisa con lo del servidor.
      const clave = claveEstadoLocal(visitId, pId);
      if (localStorage.getItem(clave)) return 'cargada';

      try {
        const { fichasApi } = await import('@/features/monitoreos/api/fichas.api');
        const ficha = pId
          ? await fichasApi.findByVisitaYPlantilla(visitId, pId)
          : await fichasApi.findByVisita(visitId);
        if (!ficha) return 'sin-respaldo';

        safeSetLocalStorage(clave, JSON.stringify(fichaAEstadoFormulario(ficha)));
        return 'cargada';
      } catch (error) {
        console.error(error);
        return 'error';
      }
    },
    [],
  );

  return { guardarBorrador, finalizar, prepararFichaLlena };
}
