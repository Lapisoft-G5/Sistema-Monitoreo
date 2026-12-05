import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { LlenarFichaPage } from './LlenarFichaPage';
import { useHidratacionDeFicha } from '../hooks/use-hidratacion-de-ficha';
import type { FuenteDeEstado } from '../lib/estado-formulario';
import { fichaAEstadoFormulario } from '../lib/ficha-estado';
import { huellaDeFicha } from '../lib/huella-ficha';
import { ErrorDeApi } from '@shared/config/api';
import type { Cronograma } from '@entities/model-cronogramas';
import type { Plantilla } from '@entities/model-plantillas';

/**
 * La página consulta SIEMPRE la ficha fresca del servidor al abrir: la caché de
 * `fichasDeVisita` que llega por `location.state` puede estar vieja (guardado
 * desde otro equipo) o no existir (enlace directo, pestaña nueva).
 */

const findByVisita = vi.fn();
const findByVisitaYPlantilla = vi.fn();

vi.mock('@/features/monitoreos/api/fichas.api', () => ({
  fichasApi: {
    findByVisita: (id: string) => findByVisita(id) as unknown,
    findByVisitaYPlantilla: (id: string, pId: string) => findByVisitaYPlantilla(id, pId) as unknown,
  },
}));
vi.mock('../api/fichas.api', () => ({
  fichasApi: {
    findByVisita: (id: string) => findByVisita(id) as unknown,
    findByVisitaYPlantilla: (id: string, pId: string) => findByVisitaYPlantilla(id, pId) as unknown,
  },
}));

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }));

// Formulario simulado que usa la hidratación real y muestra con qué se abrió.
vi.mock('./LlenarFichaForm', () => ({
  LlenarFichaForm: ({
    visit,
    template,
    initialState,
  }: {
    visit: Cronograma;
    template: Plantilla;
    initialState?: FuenteDeEstado | null;
  }) => {
    const [fuente, setFuente] = useState<FuenteDeEstado | null | 'sin-hidratar'>('sin-hidratar');
    useHidratacionDeFicha({
      abierta: true,
      visitaId: visit.id,
      templateId: template.id,
      initialState,
      hidratar: setFuente,
    });
    const texto =
      fuente === 'sin-hidratar' ? 'sin-hidratar' : fuente === null ? 'vacia' : fuente.generalComments;
    return <div data-testid="hidratada">{texto}</div>;
  },
}));
vi.mock('./MigracionPlantillaFicha', () => ({ MigracionPlantillaFicha: () => null }));
vi.mock('@entities/model-user', () => ({
  useUser: () => ({ user: { id: 'usr-1', role: 'ESPECIALISTA', institucion: 'inst-1' } }),
}));
vi.mock('@shared/auth', () => ({
  useScope: () => ({ isMonitorCampo: true, isInstitution: false }),
  useCan: () => () => true,
}));
vi.mock('../hooks/use-ficha-persistence', () => ({
  useFichaPersistence: () => ({ guardarBorrador: vi.fn(), finalizar: vi.fn() }),
}));

const visit = {
  id: 'v-100',
  fechaHora: '2026-10-10T08:00:00',
  tipo: 'DOCENTE',
} as unknown as Cronograma;
const template = { id: 'tpl-200' } as unknown as Plantilla;

const CLAVE_LOCAL = 'sistema-monitoreo:ficha-state:v-100:tpl-200';

const fichaServidor = (observaciones: string, estado = 'BORRADOR') => ({
  id: 'f-1',
  plantillaId: 'tpl-200',
  estado,
  observaciones,
  sugerencias: '',
  compromisos: '',
  respuestasDesempeno: [],
  respuestasAspecto: [],
  respuestasEjeItem: [],
});

const montar = (state?: Record<string, unknown>) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[{ pathname: '/monitoreo/ficha/v-100', search: '?plantillaId=tpl-200', state }]}
      >
        <Routes>
          <Route path="/monitoreo/ficha/:visitaId" element={<LlenarFichaPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const conState = (initialState?: unknown) => ({ visit, template, initialState });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('LlenarFichaPage: consulta del servidor al abrir', () => {
  it('enlace directo sin state: hidrata con las respuestas del servidor', async () => {
    // Sin state hay que resolver visita y plantilla desde la caché; se siembra por state parcial no, así que
    // se pasa visita y plantilla pero sin initialState (apertura en frío).
    findByVisitaYPlantilla.mockResolvedValue(fichaServidor('Del servidor'));

    montar(conState(undefined));

    expect(await screen.findByText('Del servidor')).toBeInTheDocument();
    expect(findByVisitaYPlantilla).toHaveBeenCalledWith('v-100', 'tpl-200');
  });

  it('caché vieja en el state y servidor con versión nueva: gana el servidor y avisa', async () => {
    const v1 = fichaAEstadoFormulario(fichaServidor('V1') as never);
    localStorage.setItem(
      CLAVE_LOCAL,
      JSON.stringify({ ...v1, generalComments: 'Local viejo', autoguardadoEn: 1, base: huellaDeFicha(v1) }),
    );
    findByVisitaYPlantilla.mockResolvedValue(fichaServidor('V2 desde otro equipo'));

    montar(conState(v1));

    expect(await screen.findByText('V2 desde otro equipo')).toBeInTheDocument();
    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('otro equipo')),
    );
    expect(localStorage.getItem(CLAVE_LOCAL)).toBeNull();
  });

  it('consulta fallida por red con autoguardado local: gana el local sin borrarlo', async () => {
    localStorage.setItem(
      CLAVE_LOCAL,
      JSON.stringify({ generalComments: 'Local sin subir', autoguardadoEn: 1, base: 'cualquiera' }),
    );
    findByVisitaYPlantilla.mockRejectedValue(new TypeError('Failed to fetch'));

    montar(conState(undefined));

    expect(await screen.findByText('Local sin subir')).toBeInTheDocument();
    expect(localStorage.getItem(CLAVE_LOCAL)).not.toBeNull();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('consulta fallida por red: usa el initialState del state si existe', async () => {
    findByVisitaYPlantilla.mockRejectedValue(new TypeError('Failed to fetch'));

    montar(conState(fichaAEstadoFormulario(fichaServidor('De la caché') as never)));

    expect(await screen.findByText('De la caché')).toBeInTheDocument();
  });

  it('servidor confirma sin ficha (404) y sin local: ficha vacía', async () => {
    findByVisitaYPlantilla.mockRejectedValue(new ErrorDeApi('No encontrada', 404, null));

    montar(conState(undefined));

    expect(await screen.findByText('vacia')).toBeInTheDocument();
  });

  it('servidor confirma sin ficha (null): ficha vacía', async () => {
    findByVisitaYPlantilla.mockResolvedValue(null);

    montar(conState(undefined));

    expect(await screen.findByText('vacia')).toBeInTheDocument();
  });

  it('no hidrata antes de que la consulta resuelva', async () => {
    let resolver: (v: unknown) => void = () => {};
    findByVisitaYPlantilla.mockReturnValue(new Promise((r) => (resolver = r)));

    montar(conState(undefined));

    expect(screen.getByText('Cargando ficha de monitoreo…')).toBeInTheDocument();
    expect(screen.queryByTestId('hidratada')).not.toBeInTheDocument();

    resolver(fichaServidor('Resuelta'));
    expect(await screen.findByText('Resuelta')).toBeInTheDocument();
  });

  it('una ficha FINALIZADO del servidor sigue ganando sobre el autoguardado local', async () => {
    localStorage.setItem(
      CLAVE_LOCAL,
      JSON.stringify({ generalComments: 'Local', autoguardadoEn: 1 }),
    );
    findByVisitaYPlantilla.mockResolvedValue(fichaServidor('Cerrada', 'FINALIZADO'));

    montar(conState(undefined));

    expect(await screen.findByText('Cerrada')).toBeInTheDocument();
  });
});
