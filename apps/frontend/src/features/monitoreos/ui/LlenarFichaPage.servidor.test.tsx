import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
    const { copiaEnConflicto } = useHidratacionDeFicha({
      abierta: true,
      visitaId: visit.id,
      templateId: template.id,
      initialState,
      hidratar: setFuente,
    });
    const texto =
      fuente === 'sin-hidratar' ? 'sin-hidratar' : fuente === null ? 'vacia' : fuente.generalComments;
    return (
      <div>
        <div data-testid="hidratada">{texto}</div>
        {copiaEnConflicto && <div data-testid="conflicto">{copiaEnConflicto.generalComments}</div>}
      </div>
    );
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

const CLAVE_APERTURA = ['ficha-apertura', 'v-100', 'tpl-200'];

// `cacheViejo` simula la consulta restaurada desde IndexedDB al recargar la página.
// `cacheConError` simula la consulta restaurada en `status: 'error'` con datos viejos
// (quedó así tras abrir la ficha en frío sin red).
const montar = (
  state?: Record<string, unknown>,
  cacheViejo?: unknown,
  cacheConError?: unknown,
) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (cacheViejo !== undefined) client.setQueryData(CLAVE_APERTURA, cacheViejo);
  if (cacheConError !== undefined) {
    client.getQueryCache().build(client, { queryKey: CLAVE_APERTURA }).setState({
      data: cacheConError,
      dataUpdateCount: 1,
      dataUpdatedAt: 1,
      error: new TypeError('Failed to fetch'),
      errorUpdateCount: 1,
      errorUpdatedAt: 2,
      status: 'error',
      fetchStatus: 'idle',
    });
  }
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

  it('caché vieja en el state y servidor con versión nueva: se muestra el servidor sin borrar el local', async () => {
    const v1 = fichaAEstadoFormulario(fichaServidor('V1') as never);
    localStorage.setItem(
      CLAVE_LOCAL,
      JSON.stringify({ ...v1, generalComments: 'Local viejo', autoguardadoEn: 1, base: huellaDeFicha(v1) }),
    );
    findByVisitaYPlantilla.mockResolvedValue(fichaServidor('V2 desde otro equipo'));

    montar(conState(v1));

    expect(await screen.findByText('V2 desde otro equipo')).toBeInTheDocument();
    expect(localStorage.getItem(CLAVE_LOCAL)).toContain('Local viejo');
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

describe('LlenarFichaPage: caché restaurada de IndexedDB tras recargar', () => {
  it('con caché vieja y servidor distinto: hidrata con el servidor, no con la caché', async () => {
    findByVisitaYPlantilla.mockResolvedValue(fichaServidor('Comentario nuevo'));

    montar(conState(undefined), fichaServidor('Comentario viejo'));

    expect(await screen.findByText('Comentario nuevo')).toBeInTheDocument();
    expect(screen.queryByText('Comentario viejo')).not.toBeInTheDocument();
  });

  it('con caché vieja no hidrata mientras llega la respuesta fresca', async () => {
    let resolver: (v: unknown) => void = () => {};
    findByVisitaYPlantilla.mockReturnValue(new Promise((r) => (resolver = r)));

    montar(conState(undefined), fichaServidor('Comentario viejo'));

    expect(screen.getByText('Cargando ficha de monitoreo…')).toBeInTheDocument();
    expect(screen.queryByTestId('hidratada')).not.toBeInTheDocument();

    resolver(fichaServidor('Comentario nuevo'));
    expect(await screen.findByText('Comentario nuevo')).toBeInTheDocument();
  });

  it('con caché vieja y falla de red: cae a la caché para abrir sin conexión', async () => {
    findByVisitaYPlantilla.mockRejectedValue(new TypeError('Failed to fetch'));

    montar(conState(fichaAEstadoFormulario(fichaServidor('Comentario viejo') as never)), fichaServidor('Comentario viejo'));

    expect(await screen.findByText('Comentario viejo')).toBeInTheDocument();
  });

  it('carga en frío sin state, caché restaurada y falla de red: hidrata con la caché, no en blanco', async () => {
    findByVisitaYPlantilla.mockRejectedValue(new TypeError('Failed to fetch'));

    montar(conState(undefined), fichaServidor('Comentario restaurado'));

    expect(await screen.findByText('Comentario restaurado')).toBeInTheDocument();
    expect(screen.queryByText('vacia')).not.toBeInTheDocument();
  });

  it('guardado a medias con caché vieja: aparece el conflicto de la copia local', async () => {
    const viejo = fichaAEstadoFormulario(fichaServidor('Viejo') as never);
    localStorage.setItem(
      CLAVE_LOCAL,
      JSON.stringify({ ...viejo, generalComments: 'Copia local', autoguardadoEn: 1, base: huellaDeFicha(viejo) }),
    );
    findByVisitaYPlantilla.mockResolvedValue(fichaServidor('Guardado a medias'));

    montar(conState(undefined), fichaServidor('Viejo'));

    expect(await screen.findByTestId('conflicto')).toHaveTextContent('Copia local');
    expect(screen.getByTestId('hidratada')).toHaveTextContent('Guardado a medias');
  });

  it('caché restaurada en error con datos y respuesta fresca: hidrata con lo fresco, no con lo viejo', async () => {
    findByVisitaYPlantilla.mockResolvedValue(fichaServidor('Comentario nuevo'));

    montar(conState(undefined), undefined, fichaServidor('Comentario viejo'));

    expect(await screen.findByText('Comentario nuevo')).toBeInTheDocument();
    expect(screen.queryByText('Comentario viejo')).not.toBeInTheDocument();
  });

  it('caché restaurada en error con datos: no hidrata mientras llega la respuesta fresca', async () => {
    let resolver: (v: unknown) => void = () => {};
    findByVisitaYPlantilla.mockReturnValue(new Promise((r) => (resolver = r)));

    montar(conState(undefined), undefined, fichaServidor('Comentario viejo'));

    expect(screen.getByText('Cargando ficha de monitoreo…')).toBeInTheDocument();
    expect(screen.queryByTestId('hidratada')).not.toBeInTheDocument();

    resolver(fichaServidor('Comentario nuevo'));
    expect(await screen.findByText('Comentario nuevo')).toBeInTheDocument();
  });

  it('caché restaurada en error con datos y otra falla de red: cae a los datos restaurados', async () => {
    findByVisitaYPlantilla.mockRejectedValue(new TypeError('Failed to fetch'));

    montar(conState(undefined), undefined, fichaServidor('Comentario restaurado'));

    expect(await screen.findByText('Comentario restaurado')).toBeInTheDocument();
    expect(screen.queryByText('vacia')).not.toBeInTheDocument();
  });
});
