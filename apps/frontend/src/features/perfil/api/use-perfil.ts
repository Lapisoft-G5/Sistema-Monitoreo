import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/shared/api/auth.api';

export const PERFIL_QUERY_KEY = ['perfil'] as const;

/** Perfil de la sesion actual (incluye `correo`). Se invalida/actualiza al guardar el Perfil. */
export const usePerfil = (options?: { enabled?: boolean }) =>
  useQuery({
    queryKey: PERFIL_QUERY_KEY,
    queryFn: async () => {
      const res = await authApi.getPerfil();
      if (!res.ok || !res.data) throw res.error ?? new Error('No se pudo cargar el perfil');
      return res.data;
    },
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
