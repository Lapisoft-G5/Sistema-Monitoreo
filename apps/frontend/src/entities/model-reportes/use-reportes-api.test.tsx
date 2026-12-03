import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  useFichasCompletadas,
  hayCorreoPendienteConFirmas,
  OPCIONES_FICHAS_COMPLETADAS,
} from './use-reportes-api';

const fichasCompletadas = vi.fn();
vi.mock('@shared/api/reportes.api', () => ({
  reportesApi: { fichasCompletadas: (...a: unknown[]) => fichasCompletadas(...a), resumenIE: vi.fn() },
}));

const firmas = [{ rolFirmante: 'EVALUADOR' }, { rolFirmante: 'EVALUADO' }];

describe('hayCorreoPendienteConFirmas', () => {
  it('detecta fichas con ambas firmas y correo pendiente', () => {
    expect(hayCorreoPendienteConFirmas({ data: [{ correoEnviado: false, firmas }] })).toBe(true);
  });
  it('ignora fichas ya enviadas o sin ambas firmas', () => {
    expect(hayCorreoPendienteConFirmas({ data: [{ correoEnviado: true, firmas }] })).toBe(false);
    expect(
      hayCorreoPendienteConFirmas({ data: [{ correoEnviado: false, firmas: [firmas[0]] }] }),
    ).toBe(false);
    expect(hayCorreoPendienteConFirmas(undefined)).toBe(false);
  });
});

describe('useFichasCompletadas: no sirve el estado de correo viejo', () => {
  beforeEach(() => fichasCompletadas.mockReset());

  it('refetch al montar aunque el cache (p. ej. persistido) sea reciente', async () => {
    expect(OPCIONES_FICHAS_COMPLETADAS.staleTime).toBe(0);
    const qc = new QueryClient();
    qc.setQueryData(['reportes', 'fichas-completadas', undefined], {
      data: [{ id: 'f1', correoEnviado: false, firmas: [] }],
    });
    fichasCompletadas.mockResolvedValue({ data: [{ id: 'f1', correoEnviado: true, firmas }] });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useFichasCompletadas(), { wrapper });
    await waitFor(() => expect(result.current.data?.data?.[0]?.correoEnviado).toBe(true));
    expect(fichasCompletadas).toHaveBeenCalledTimes(1);
  });
});
