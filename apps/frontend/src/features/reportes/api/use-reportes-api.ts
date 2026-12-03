import { useQuery } from '@tanstack/react-query';
import { STALE_TIMES } from '@shared/config/constants';
import { reportesApi } from '@shared/api/reportes.api';

// Misma query y opciones que la entidad: una sola definición evita que diverjan.
export { useFichasCompletadas } from '@entities/model-reportes/use-reportes-api';

export const useResumenIE = (anio: number) =>
  useQuery({
    queryKey: ['reportes', 'resumen-ie', anio],
    queryFn: () => reportesApi.resumenIE(anio),
    enabled: !!anio,
    staleTime: STALE_TIMES.REPORTES,
  });
