import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorDeApi } from '@shared/config/api';
import { toFichaError } from './use-ficha-monitoreo';
import { useFichaPersistence } from './use-ficha-persistence';
import { huellaDeFicha, huellaDelServidor } from '../lib/huella-ficha';
import { fichaAEstadoFormulario } from '../lib/ficha-estado';

vi.mock('@features/offline/outbox', () => ({ encolar: vi.fn() }));

/**
 * Pruebas de la recuperación de una ficha ya cerrada.
 *
 * `prepararFichaLlena` sembraba una ficha de demostración —doce aspectos
 * marcados, todos los niveles en III y IV, y un párrafo de observaciones
 * redactado— cuando el backend no tenía ficha para la visita o cuando la
 * consulta fallaba. El evaluador abría eso creyendo que era el monitoreo que
 * alguien levantó. Es el mismo relleno fabricado que se quitó de `ReportesGrid`.
 *
 * El guardia era `FEATURES.apiOnly`, que depende de `VITE_PERSISTENCE_MODE`;
 * esa variable no está puesta en ningún .env ni en el despliegue, así que el
 * modo cae en `hybrid` y el guardia nunca cerraba.
 */

const findByVisita = vi.fn();
const guardarBorradorFicha = vi.fn();
const finalizarFichaCompleta = vi.fn();

vi.mock('../lib/ficha-envio', () => ({
  guardarBorradorFicha: (p: unknown) => guardarBorradorFicha(p) as unknown,
  finalizarFichaCompleta: (p: unknown) => finalizarFichaCompleta(p) as unknown,
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));
const findByVisitaYPlantilla = vi.fn();

vi.mock('@/features/monitoreos/api/fichas.api', () => ({
  fichasApi: {
    findByVisita: (id: string) => findByVisita(id) as unknown,
    findByVisitaYPlantilla: (id: string, pId: string) => findByVisitaYPlantilla(id, pId) as unknown,
  },
}));

const CLAVE = (id: string) => `sistema-monitoreo:ficha-state:${id}`;

const envoltorio = ({ children }: { children: ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

const preparar = (visitId: string) => {
  const { result } = renderHook(
    () =>
      useFichaPersistence({
        plantillaId: 'pl-1',
        onPersistido: () => {},
        onPlantillaVersionada: () => {},
      }),
    { wrapper: envoltorio },
  );
  return result.current.prepararFichaLlena(visitId);
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('prepararFichaLlena — sin ficha en el backend', () => {
  it('lo declara en vez de fabricar una', async () => {
    findByVisita.mockResolvedValue(null);

    await expect(preparar('v-1')).resolves.toBe('sin-respaldo');
  });

  it('no deja nada escrito en el almacenamiento local', async () => {
    findByVisita.mockResolvedValue(null);

    await preparar('v-1');

    expect(localStorage.getItem(CLAVE('v-1'))).toBeNull();
  });
});

describe('prepararFichaLlena — la consulta que falla', () => {
  it('lo declara en vez de fabricar una', async () => {
    findByVisita.mockRejectedValue(new Error('sin red'));

    await expect(preparar('v-1')).resolves.toBe('error');
  });

  it('no deja nada escrito en el almacenamiento local', async () => {
    findByVisita.mockRejectedValue(new Error('sin red'));

    await preparar('v-1');

    expect(localStorage.getItem(CLAVE('v-1'))).toBeNull();
  });
});

describe('prepararFichaLlena — con ficha en el backend', () => {
  const FICHA = {
    id: 'f-1',
    observaciones: 'Lo observado en el aula.',
    sugerencias: 'Reforzar material concreto.',
    compromisos: 'Aplicar la estrategia.',
    respuestasDesempeno: [],
    respuestasAspecto: [],
    respuestasEjeItem: [],
  };

  it('la deja disponible', async () => {
    findByVisita.mockResolvedValue(FICHA);

    await expect(preparar('v-1')).resolves.toBe('cargada');
  });

  it('escribe lo que vino del backend, no un relleno', async () => {
    findByVisita.mockResolvedValue(FICHA);

    await preparar('v-1');

    const guardado = localStorage.getItem(CLAVE('v-1')) ?? '';
    expect(guardado).toContain('Lo observado en el aula.');
    expect(guardado).not.toContain('adecuada planificación didáctica');
  });

  /** Lo que ya está en curso localmente manda: no se pisa con lo del servidor. */
  it('un borrador local en curso no se consulta ni se pisa', async () => {
    localStorage.setItem(CLAVE('v-1'), '{"generalComments":"Lo que venía escribiendo"}');

    await expect(preparar('v-1')).resolves.toBe('cargada');
    expect(findByVisita).not.toHaveBeenCalled();
    expect(localStorage.getItem(CLAVE('v-1'))).toContain('Lo que venía escribiendo');
  });
});

describe('plantilla versionada (409 PLANTILLA_VERSIONADA)', () => {
  const errorVersionado = () =>
    new ErrorDeApi('La plantilla cambió', 409, {
      code: 'PLANTILLA_VERSIONADA',
      plantillaVigenteId: 'pl-2',
      plantillaVigenteNombre: 'Plantilla 2026 v2',
    });

  const montar = () => {
    const onPlantillaVersionada = vi.fn();
    const { result } = renderHook(
      () =>
        useFichaPersistence({
          plantillaId: 'pl-1',
          onPersistido: () => {},
          onPlantillaVersionada,
        }),
      { wrapper: envoltorio },
    );
    return { result, onPlantillaVersionada };
  };

  it('al guardar borrador abre la migración con la plantilla vigente', async () => {
    guardarBorradorFicha.mockRejectedValue(errorVersionado());
    const { result, onPlantillaVersionada } = montar();

    await result.current.guardarBorrador('v-1', {} as never);

    expect(onPlantillaVersionada).toHaveBeenCalledWith({
      visitId: 'v-1',
      plantillaVigenteId: 'pl-2',
      plantillaVigenteNombre: 'Plantilla 2026 v2',
    });
  });

  it('al finalizar abre la migración', async () => {
    finalizarFichaCompleta.mockRejectedValue(errorVersionado());
    const { result, onPlantillaVersionada } = montar();

    await result.current.finalizar('v-1', {} as never);

    expect(onPlantillaVersionada).toHaveBeenCalledTimes(1);
  });

  it('otro 409 no abre la migración', async () => {
    finalizarFichaCompleta.mockRejectedValue(new ErrorDeApi('Conflicto', 409, { code: 'OTRO' }));
    const { result, onPlantillaVersionada } = montar();

    await result.current.finalizar('v-1', {} as never);

    expect(onPlantillaVersionada).not.toHaveBeenCalled();
  });
});

describe('toFichaError', () => {
  it('lee estado y cuerpo de ErrorDeApi', () => {
    const e = toFichaError(
      new ErrorDeApi('x', 409, {
        code: 'PLANTILLA_VERSIONADA',
        plantillaVigenteId: 'pl-2',
        plantillaVigenteNombre: 'N',
      }),
    );

    expect(e.status).toBe(409);
    expect(e.code).toBe('PLANTILLA_VERSIONADA');
    expect(e.plantillaVigenteId).toBe('pl-2');
    expect(e.plantillaVigenteNombre).toBe('N');
  });

  it('un error sin cuerpo no rompe', () => {
    const e = toFichaError(new Error('sin red'));

    expect(e.status).toBeUndefined();
    expect(e.code).toBeUndefined();
  });
});

describe('guardarBorrador: base del autoguardado', () => {
  const datos = {
    checkedAspects: {},
    selectedLevels: {},
    generalComments: 'Guardado en el servidor',
  };

  const hook = () =>
    renderHook(
      () =>
        useFichaPersistence({
          plantillaId: 'pl-1',
          onPersistido: () => {},
          onPlantillaVersionada: () => {},
        }),
      { wrapper: envoltorio },
    ).result.current;

  const CLAVE_LOCAL = 'sistema-monitoreo:ficha-state:v-1:pl-1';
  const fichaServidor = (observaciones: string) => ({
    id: 'f-1',
    observaciones,
    sugerencias: '',
    compromisos: '',
    respuestasDesempeno: [],
    respuestasAspecto: [],
    respuestasEjeItem: [],
  });

  it('la base tras guardar sale de la ficha releída, no de lo enviado, y se limpia la marca', async () => {
    vi.mocked(guardarBorradorFicha).mockResolvedValue(undefined as never);
    const releida = fichaServidor('Otro texto del servidor');
    findByVisitaYPlantilla.mockResolvedValue(releida);
    localStorage.setItem(
      CLAVE_LOCAL,
      JSON.stringify({ generalComments: 'viejo', autoguardadoEn: 1, base: 'vieja' }),
    );

    await hook().guardarBorrador('v-1', datos);

    const local = JSON.parse(localStorage.getItem(CLAVE_LOCAL)!);
    expect(findByVisitaYPlantilla).toHaveBeenCalledWith('v-1', 'pl-1');
    expect(local.base).toBe(huellaDelServidor(releida));
    expect(local.base).not.toBe(huellaDeFicha(datos));
    expect(local.autoguardadoEn).toBeUndefined();
  });

  it('un servidor que normaliza un campo da la misma huella al reabrir', async () => {
    vi.mocked(guardarBorradorFicha).mockResolvedValue(undefined as never);
    // El servidor recorta los espacios de lo enviado.
    findByVisitaYPlantilla.mockResolvedValue(fichaServidor('Hola'));

    await hook().guardarBorrador('v-1', { ...datos, generalComments: '  Hola  ' });

    const local = JSON.parse(localStorage.getItem(CLAVE_LOCAL)!);
    // Lo que calcula la hidratación al reabrir con la ficha del servidor.
    const alReabrir = huellaDeFicha(fichaAEstadoFormulario(fichaServidor('Hola')));
    expect(local.base).toBe(alReabrir);
  });

  it('si falla la relectura, la base no cambia y no se marca nada', async () => {
    vi.mocked(guardarBorradorFicha).mockResolvedValue(undefined as never);
    findByVisitaYPlantilla.mockRejectedValue(new Error('sin red'));
    localStorage.setItem(
      CLAVE_LOCAL,
      JSON.stringify({ generalComments: 'viejo', autoguardadoEn: 1, base: 'anterior', baseEn: 5 }),
    );

    await hook().guardarBorrador('v-1', datos);

    const local = JSON.parse(localStorage.getItem(CLAVE_LOCAL)!);
    expect(local.base).toBe('anterior');
    expect(local.baseEn).toBe(5);
    expect(local.autoguardadoEn).toBeUndefined();
    expect(local.generalComments).toBe('Guardado en el servidor');
  });

  describe('offline', () => {
    it('al encolar conserva la marca de autoguardado y la base anterior', async () => {
      vi.mocked(guardarBorradorFicha).mockRejectedValue(new Error('sin red'));
      localStorage.setItem(
        CLAVE_LOCAL,
        JSON.stringify({ generalComments: 'V1', autoguardadoEn: 7, base: 'b1', baseEn: 5 }),
      );

      await hook().guardarBorrador('v-1', datos);

      const local = JSON.parse(localStorage.getItem(CLAVE_LOCAL)!);
      expect(local.generalComments).toBe('Guardado en el servidor');
      expect(local.autoguardadoEn).toBe(7);
      expect(local.base).toBe('b1');
      expect(local.baseEn).toBe(5);
    });

    it('sin autoguardado previo, el envío encolado igual queda marcado para ganar al servidor', async () => {
      vi.mocked(guardarBorradorFicha).mockRejectedValue(new Error('sin red'));

      await hook().guardarBorrador('v-1', datos);

      const local = JSON.parse(localStorage.getItem(CLAVE_LOCAL)!);
      expect(typeof local.autoguardadoEn).toBe('number');
      expect(local.base).toBeUndefined();
    });
  });
});
