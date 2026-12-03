import { useQuery } from '@tanstack/react-query';
import { reportesApi } from '@shared/api/reportes.api';
import type { TipoPlantilla } from '@sistema-monitoreo/shared-contracts';

/** Cada cuánto se reconsulta mientras el correo de una ficha firmada siga pendiente. */
export const INTERVALO_CORREO_PENDIENTE_MS = 10_000;

/**
 * El listado cambia por efectos asíncronos del backend (el envío del correo termina
 * después de la respuesta de la firma) y el cache se persiste en IndexedDB: un
 * `staleTime` positivo servía el estado viejo al abrir la página. Se considera
 * siempre obsoleto y se reconsulta al montar y al volver a la pestaña.
 */
export const OPCIONES_FICHAS_COMPLETADAS = {
  staleTime: 0,
  refetchOnMount: 'always',
  refetchOnWindowFocus: true,
} as const;

/** Hay fichas con las dos firmas (evaluador y evaluado) cuyo correo aún no salió. */
export const hayCorreoPendienteConFirmas = (
  respuesta: { data?: { correoEnviado?: boolean; firmas?: { rolFirmante: string }[] }[] } | undefined,
): boolean =>
  (respuesta?.data ?? []).some((f) => {
    if (f.correoEnviado) return false;
    const roles = new Set((f.firmas ?? []).map((x) => x.rolFirmante.trim().toUpperCase()));
    return roles.has('EVALUADOR') && roles.has('EVALUADO');
  });

export const useFichasCompletadas = (filters?: {
  anioAcademico?: number;
  institucionId?: string;
  modalidad?: string;
  nivelEducativo?: string;
  docenteId?: string;
  /** Quien realizó el monitoreo. */
  monitorId?: string;
  numeroVisita?: number;
  tipoMonitoreo?: TipoPlantilla;
  fechaDesde?: string;
  fechaHasta?: string;
  page?: number;
  limit?: number;
}) =>
  useQuery({
    queryKey: ['reportes', 'fichas-completadas', filters],
    queryFn: () => reportesApi.fichasCompletadas(filters),
    ...OPCIONES_FICHAS_COMPLETADAS,
    refetchInterval: (query) =>
      hayCorreoPendienteConFirmas(query.state.data) ? INTERVALO_CORREO_PENDIENTE_MS : false,
  });

export const useResumenIE = (anio: number) =>
  useQuery({
    queryKey: ['reportes', 'resumen-ie', anio],
    queryFn: () => reportesApi.resumenIE(anio),
    enabled: !!anio,
    staleTime: 60_000,
  });

export const useAnalisisDesempenos = (
  filters?: {
    anioAcademico?: number;
    institucionId?: string;
    modalidad?: string;
    nivelEducativo?: string;
    docenteId?: string;
    /** Quien realizó el monitoreo. */
    monitorId?: string;
    numeroVisita?: number;
    tipoMonitoreo?: TipoPlantilla;
    plantillaId?: string;
    fechaDesde?: string;
    fechaHasta?: string;
  },
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: ['reportes', 'analisis-desempenos', filters],
    queryFn: () => reportesApi.analisisDesempenos(filters),
    staleTime: 60_000,
    enabled: options?.enabled ?? true,
  });
