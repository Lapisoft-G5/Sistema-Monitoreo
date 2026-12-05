import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { ReportesGrid, type BackendReportVisit } from './ReportesGrid';

/**
 * Cuando el docente evaluado abre «Ver Ficha», la ficha carga y DESPUÉS se pide la
 * plantilla por su id (el listado `plantillas` viene vacío en esa vista). En ese
 * hueco el modal pasaba de «Cargando…» a «No se encontró la ficha» hasta que se
 * navegaba. Ahora sigue en «Cargando» mientras falte alguna de las dos.
 */

const navigate = vi.fn();
const findById = vi.fn();
let plantillaEstado: { data?: unknown; isLoading: boolean; isError: boolean } = {
  isLoading: false,
  isError: false,
};

vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
vi.mock('react-to-print', () => ({ useReactToPrint: () => vi.fn() }));
vi.mock('@/features/monitoreos/api/fichas.api', () => ({
  fichasApi: { findById: (...a: unknown[]) => findById(...a), findByVisita: vi.fn() },
}));
vi.mock('@/entities/model-plantillas/use-plantillas-api', () => ({
  usePlantilla: () => plantillaEstado,
}));
vi.mock('@/features/monitoreos/lib/ficha-estado', () => ({
  fichaAEstadoFormulario: () => ({ checkedAspects: {} }),
}));
vi.mock('@/features/monitoreos/hooks/use-imprimir-ficha-oficial', () => ({
  useImprimirFichaOficial: () => ({ imprimir: vi.fn(), imprimiendoId: null }),
}));
vi.mock('@/features/monitoreos/lib/formato-oficial', () => ({ tieneFormatoOficial: () => false }));
vi.mock('@/shared/api/reportes.api', () => ({ reportesApi: {} }));
vi.mock('./FichaPrintable', () => ({ FichaPrintable: () => null }));
vi.mock('./grid/FiltrosReportes', () => ({ FiltrosReportes: () => null }));
vi.mock('./grid/TablaReportes', () => ({ TablaReportes: () => null }));
vi.mock('./grid/TarjetaReporte', () => ({
  TarjetaReporte: ({ onAbrir }: { onAbrir: () => void }) => (
    <button onClick={onAbrir}>Ver Ficha</button>
  ),
}));

const visita = { id: 'ficha-1', nivelLogro: 'LOGRO_ESPERADO', instrumento: 'DOCENTE' } as never;

function montar(plantillas: unknown[] = []) {
  const props = {
    filteredVisits: [visita as BackendReportVisit],
    viewMode: 'GRID' as const,
    searchQuery: '',
    setSearchQuery: vi.fn(),
    filterModalidad: 'Todos',
    setFilterModalidad: vi.fn(),
    filterNivel: 'Todos',
    setFilterNivel: vi.fn(),
    filterAnio: '2026',
    setFilterAnio: vi.fn(),
    filtroPeriodo: 'TODOS' as const,
    setFiltroPeriodo: vi.fn(),
    nivelesDisponibles: [],
    añosDisponibles: [],
    isAnyFilterActive: false,
    handleClearFilters: vi.fn(),
    plantillas: plantillas as ComponentProps<typeof ReportesGrid>['plantillas'],
    isEvaluatedView: true,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = () => (
    <QueryClientProvider client={client}>
      <ReportesGrid {...props} />
    </QueryClientProvider>
  );
  const r = render(ui());
  return { ...r, rerenderGrid: () => r.rerender(ui()) };
}

describe('ReportesGrid: abrir la ficha como docente evaluado', () => {
  beforeEach(() => {
    navigate.mockReset();
    findById.mockReset();
    plantillaEstado = { isLoading: false, isError: false };
  });

  it('mientras la plantilla carga no muestra «No se encontró la ficha»', async () => {
    findById.mockResolvedValue({ id: 'ficha-1', plantillaId: 'pl-1' });
    plantillaEstado = { isLoading: true, isError: false };
    const { rerenderGrid } = montar();

    await userEvent.click(screen.getByText('Ver Ficha'));
    await waitFor(() => expect(findById).toHaveBeenCalled());
    rerenderGrid();
    await new Promise((r) => setTimeout(r, 20));

    expect(screen.getByText(/Cargando la ficha/)).toBeInTheDocument();
    expect(screen.queryByText('No se encontró la ficha')).not.toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('cuando la plantilla llega, navega a la ficha', async () => {
    findById.mockResolvedValue({ id: 'ficha-1', plantillaId: 'pl-1' });
    plantillaEstado = { isLoading: true, isError: false };
    const { rerenderGrid } = montar();
    await userEvent.click(screen.getByText('Ver Ficha'));
    await waitFor(() => expect(findById).toHaveBeenCalled());

    plantillaEstado = {
      data: { id: 'pl-1', tipoMonitoreo: 'DOCENTE' },
      isLoading: false,
      isError: false,
    };
    rerenderGrid();

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(String(navigate.mock.calls[0]?.[0])).toContain('plantillaId=pl-1');
  });

  it('navega por la VISITA (cronogramaId), no por el id de la ficha', async () => {
    findById.mockResolvedValue({ id: 'ficha-1', cronogramaId: 'visita-9', plantillaId: 'pl-1' });
    plantillaEstado = {
      data: { id: 'pl-1', tipoMonitoreo: 'DOCENTE' },
      isLoading: false,
      isError: false,
    };
    montar();
    await userEvent.click(screen.getByText('Ver Ficha'));

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const [ruta, opciones] = navigate.mock.calls[0] as [string, { state: { visit: { id: string } } }];
    expect(ruta).toBe('/monitoreo/ficha/visita-9?plantillaId=pl-1');
    expect(opciones.state.visit.id).toBe('visita-9');
  });

  it('si la plantilla falla, avisa que no se encontró la ficha', async () => {
    findById.mockResolvedValue({ id: 'ficha-1', plantillaId: 'pl-1' });
    plantillaEstado = { isLoading: false, isError: true };
    const { rerenderGrid } = montar();

    await userEvent.click(screen.getByText('Ver Ficha'));
    await waitFor(() => expect(findById).toHaveBeenCalled());
    rerenderGrid();

    expect(await screen.findByText('No se encontró la ficha')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('con lista de plantillas (staff) no navega con el respaldo por tipo mientras la real carga', async () => {
    findById.mockResolvedValue({ id: 'ficha-1', plantillaId: 'pl-eib' });
    plantillaEstado = { isLoading: true, isError: false };
    const regular = { id: 'pl-regular', tipoMonitoreo: 'DOCENTE' };
    const { rerenderGrid } = montar([regular]);

    await userEvent.click(screen.getByText('Ver Ficha'));
    await waitFor(() => expect(findById).toHaveBeenCalled());
    rerenderGrid();
    await new Promise((r) => setTimeout(r, 20));

    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByText(/Cargando la ficha/)).toBeInTheDocument();

    plantillaEstado = {
      data: { id: 'pl-eib', tipoMonitoreo: 'DOCENTE_EIB' },
      isLoading: false,
      isError: false,
    };
    rerenderGrid();

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(String(navigate.mock.calls[0]?.[0])).toContain('plantillaId=pl-eib');
  });
});
