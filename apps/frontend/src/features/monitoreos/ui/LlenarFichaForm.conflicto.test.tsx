import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserProvider } from '@entities/model-user/context';
import type { Cronograma } from '@entities/model-cronogramas';
import type { Plantilla } from '@entities/model-plantillas';
import { claveEstadoLocal } from '../lib/estado-formulario';
import { huellaDeFicha } from '../lib/huella-ficha';
import { guardarBorradorFicha } from '../lib/ficha-envio';
import type { DatosFicha } from '../lib/ficha-estado';

/**
 * Un guardado de borrador es una secuencia de peticiones. Si una falla a medias,
 * el servidor queda cambiado y la `base` local sigue vieja: al reabrir las huellas
 * difieren, y el trabajo local no puede borrarse sin que el usuario lo elija.
 */

const { saveRespuestaDesempeno } = vi.hoisted(() => ({ saveRespuestaDesempeno: vi.fn() }));

vi.mock('../api/fichas.api', () => ({
  fichasApi: {
    findByVisitaYPlantilla: vi.fn().mockResolvedValue({ id: 'f-1' }),
    saveRespuestaDesempeno,
    saveRespuestaAspecto: vi.fn(),
    saveRespuestaEjeItem: vi.fn(),
    guardarBorrador: vi.fn(),
  },
}));
vi.mock('@/widgets/reportes/ui/FichaPrintable', () => ({ FichaPrintable: () => null }));
vi.mock('./HistorialChart', () => ({ HistorialChart: () => null }));
vi.mock('@features/carpeta-pedagogica', () => ({ CarpetaDelDocente: () => null }));
vi.mock('../hooks/use-docente-evaluado', () => ({
  useDocenteEvaluado: () => ({ docente: null, areasSugeridas: [] }),
}));
vi.mock('react-to-print', () => ({ useReactToPrint: () => vi.fn() }));
vi.mock('../hooks/use-imprimir-ficha-oficial', () => ({
  useImprimirFichaOficial: () => ({ imprimir: vi.fn(), generando: false }),
}));
vi.mock('@/shared/api/firmas.api', () => ({ firmasApi: { getFirmasDeFicha: vi.fn() } }));
vi.mock('@/shared/api/auth.api', () => ({ authApi: {} }));

const { LlenarFichaForm } = await import('./LlenarFichaForm');

const CLAVE = claveEstadoLocal('v-1', 'pl-1');

const PLANTILLA = {
  id: 'pl-1',
  tipoMonitoreo: 'Monitoreo Docente',
  instrumento: 'DOCENTE',
  baremo: 'Vigente',
  niveles: [],
  desempenos: [],
  ejesItems: [],
} as unknown as Plantilla;

const VISITA = {
  id: 'v-1',
  fechaHora: '2026-09-01T08:00:00.000Z',
  tipo: 'DOCENTE',
  estado: 'EN_PROCESO',
} as unknown as Cronograma;

const LOCAL = {
  checkedAspects: {},
  selectedLevels: { d1: 'III', d2: 'IV', d3: 'II' },
  generalComments: 'Comentarios sin subir',
  sugerencias: '',
  compromisos: '',
  rubricComments: {},
  preguntaExtraAnswers: {},
  respuestasEjeItem: {},
  evidenciaUrls: {},
  observacionesEjeItem: {},
} as DatosFicha;

const SERVIDOR_PARCIAL = { selectedLevels: { d1: 'III' } } as unknown as DatosFicha;

/** Autoguardado + guardado de borrador que falla en la segunda respuesta. */
async function guardadoFallidoAMedias() {
  localStorage.setItem(
    CLAVE,
    JSON.stringify({ ...LOCAL, autoguardadoEn: 1, base: huellaDeFicha({}) }),
  );
  saveRespuestaDesempeno.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('429'));
  await expect(
    guardarBorradorFicha({ visitId: 'v-1', plantillaId: 'pl-1', datos: LOCAL }),
  ).rejects.toThrow('429');
}

const abrir = (initialState: DatosFicha = SERVIDOR_PARCIAL) => {
  const onSave = vi.fn();
  const vista = render(
    <QueryClientProvider client={new QueryClient()}>
      <UserProvider>
        <LlenarFichaForm
          isOpen
          onClose={vi.fn()}
          visit={VISITA}
          template={PLANTILLA}
          onSave={onSave}
          initialState={initialState}
        />
      </UserProvider>
    </QueryClientProvider>,
  );
  return { ...vista, onSave };
};

const local = () => JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Record<string, unknown>;
const boton = (name: RegExp) => screen.getByRole('button', { name });
const guardar = () => userEvent.click(boton(/Guardar como Borrador/i));

describe('LlenarFichaForm: copia local frente a un servidor distinto', () => {
  beforeEach(async () => {
    localStorage.clear();
    saveRespuestaDesempeno.mockReset();
    await guardadoFallidoAMedias();
  });

  it('no borra la copia local y pide elegir; Escape no decide', async () => {
    const antes = localStorage.getItem(CLAVE);
    const { unmount } = abrir();

    expect(screen.getByRole('alertdialog')).toHaveTextContent(/cambios sin guardar/i);
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    unmount();

    expect(localStorage.getItem(CLAVE)).toBe(antes);
  });

  it('al reabrir sin haber decidido vuelve a preguntar', () => {
    abrir().unmount();
    abrir();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('«Recuperar mis cambios» carga la copia local y la mantiene al reabrir', async () => {
    const primera = abrir();
    await userEvent.click(boton(/Recuperar mis cambios/i));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await guardar();
    expect(primera.onSave).toHaveBeenCalledWith(
      'v-1',
      expect.objectContaining({
        selectedLevels: LOCAL.selectedLevels,
        generalComments: LOCAL.generalComments,
      }),
    );
    primera.unmount();

    const segunda = abrir();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await guardar();
    expect(segunda.onSave).toHaveBeenCalledWith(
      'v-1',
      expect.objectContaining({ generalComments: LOCAL.generalComments }),
    );
    expect(local().generalComments).toBe(LOCAL.generalComments);
  });

  it('«Usar la versión del servidor» descarta la copia local', async () => {
    const { onSave } = abrir();
    await userEvent.click(boton(/Usar la versión del servidor/i));

    expect(localStorage.getItem(CLAVE)).toBeNull();
    await guardar();
    expect(onSave).toHaveBeenCalledWith(
      'v-1',
      expect.objectContaining({ selectedLevels: { d1: 'III' }, generalComments: '' }),
    );
  });

  it('una ficha FINALIZADO del servidor gana sin preguntar ni borrar', () => {
    abrir({ ...SERVIDOR_PARCIAL, estado: 'FINALIZADO' } as DatosFicha);

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(local().generalComments).toBe(LOCAL.generalComments);
  });
});
