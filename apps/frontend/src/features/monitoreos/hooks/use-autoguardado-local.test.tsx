import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  FORMULARIO_VACIO,
  claveEstadoLocal,
  type EstadoFormularioFicha,
  type FuenteDeEstado,
} from '../lib/estado-formulario';
import { huellaDeFicha } from '../lib/huella-ficha';
import { hayFichaAbierta } from '@/shared/lib/ficha-abierta';
const { toastInfo } = vi.hoisted(() => ({ toastInfo: vi.fn() }));
vi.mock('sonner', () => ({ toast: { info: toastInfo } }));

import { useAutoguardadoLocal, RETARDO_AUTOGUARDADO_MS } from './use-autoguardado-local';
import { useHidratacionDeFicha } from './use-hidratacion-de-ficha';

const CLAVE = claveEstadoLocal('v-1', 'pl-1');
const conComentario = (generalComments: string): EstadoFormularioFicha => ({
  ...FORMULARIO_VACIO,
  generalComments,
});

const HUELLA_VACIA = huellaDeFicha(null);

const props = (
  activo: boolean,
  estado: EstadoFormularioFicha,
  huellaBase: string | null = HUELLA_VACIA,
) => ({
  activo,
  visitId: 'v-1',
  templateId: 'pl-1',
  tipoVisita: 'DOCENTE' as const,
  estado,
  huellaBase,
});

const montar = (activo: boolean, estado: EstadoFormularioFicha) =>
  renderHook((p) => useAutoguardadoLocal(p), { initialProps: props(activo, estado) });

describe('useAutoguardadoLocal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('escribe tras el debounce y lo recupera la hidratación', () => {
    const { rerender } = montar(true, conComentario(''));

    rerender(props(true, conComentario('Hola')));
    expect(localStorage.getItem(CLAVE)).toBeNull();

    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS);
    });
    expect(JSON.parse(localStorage.getItem(CLAVE)!).generalComments).toBe('Hola');

    const hidratar = vi.fn();
    renderHook(() =>
      useHidratacionDeFicha({ abierta: true, visitaId: 'v-1', templateId: 'pl-1', hidratar }),
    );
    expect(hidratar).toHaveBeenCalledWith(expect.objectContaining({ generalComments: 'Hola' }));
  });

  it('no escribe nada mientras el formulario no cambie (estado hidratado)', () => {
    montar(true, conComentario('ya guardado'));
    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS * 2);
    });
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });

  it('no autoguarda en solo lectura ni finalizada', () => {
    const { rerender } = montar(false, conComentario(''));
    rerender(props(false, conComentario('x')));
    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS * 2);
    });
    expect(localStorage.getItem(CLAVE)).toBeNull();
    expect(hayFichaAbierta()).toBe(false);
  });

  it('no pisa una ficha ya finalizada en el estado local', () => {
    localStorage.setItem(CLAVE, JSON.stringify({ estado: 'FINALIZADO', generalComments: 'final' }));
    const { rerender } = montar(true, conComentario(''));
    rerender(props(true, conComentario('tarde')));
    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS);
    });
    expect(JSON.parse(localStorage.getItem(CLAVE)!).generalComments).toBe('final');
  });

  it('al desmontar guarda lo pendiente y marca la ficha como cerrada', () => {
    const { rerender, unmount } = montar(true, conComentario(''));
    expect(hayFichaAbierta()).toBe(true);
    rerender(props(true, conComentario('pendiente')));
    unmount();
    expect(JSON.parse(localStorage.getItem(CLAVE)!).generalComments).toBe('pendiente');
    expect(hayFichaAbierta()).toBe(false);
  });
});

describe('useAutoguardadoLocal: base del servidor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('guarda la huella base junto con la marca', () => {
    const { rerender } = montar(true, conComentario(''));
    rerender(props(true, conComentario('x')));
    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS);
    });
    const guardado = JSON.parse(localStorage.getItem(CLAVE)!);
    expect(guardado.base).toBe(HUELLA_VACIA);
    expect(typeof guardado.autoguardadoEn).toBe('number');
  });

  it('no deja marca si el estado no difiere de la base (cambio y vuelta atrás)', () => {
    const { rerender } = montar(true, conComentario(''));
    rerender(props(true, conComentario('x')));
    rerender(props(true, conComentario('')));
    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS);
    });
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });

  it('el autocompletado del contexto no deja marca', () => {
    const { rerender, result } = renderHook((p) => useAutoguardadoLocal(p), {
      initialProps: props(true, FORMULARIO_VACIO),
    });
    act(() => result.current.alAutocompletar({ area: 'Comunicación' }));
    rerender(
      props(true, {
        ...FORMULARIO_VACIO,
        contexto: { ...FORMULARIO_VACIO.contexto, area: 'Comunicación' },
      }),
    );
    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS);
    });
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });

  it('tras un guardado manual en esta sesión, la base pasa a ser la del guardado', () => {
    const { rerender } = montar(true, conComentario(''));
    const baseGuardada = huellaDeFicha({ generalComments: 'guardado' });
    localStorage.setItem(
      CLAVE,
      JSON.stringify({
        generalComments: 'guardado',
        estado: 'BORRADOR',
        base: baseGuardada,
        baseEn: Date.now(),
      }),
    );
    rerender(props(true, conComentario('guardado y algo más')));
    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS);
    });
    expect(JSON.parse(localStorage.getItem(CLAVE)!).base).toBe(baseGuardada);
  });
});

describe('useAutoguardadoLocal: servidor desconocido y guardado inmediato', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('con la base desconocida no inventa una: escribe sin base', () => {
    const { rerender } = renderHook((p) => useAutoguardadoLocal(p), {
      initialProps: props(true, conComentario(''), null),
    });
    rerender(props(true, conComentario('x'), null));
    act(() => {
      vi.advanceTimersByTime(RETARDO_AUTOGUARDADO_MS);
    });
    const guardado = JSON.parse(localStorage.getItem(CLAVE)!);
    expect(guardado.generalComments).toBe('x');
    expect(guardado.autoguardadoEn).toBeDefined();
    expect(guardado.base).toBeUndefined();
  });

  it('guardarAhora escribe de inmediato conservando base y baseEn existentes', () => {
    const { result } = renderHook((p) => useAutoguardadoLocal(p), {
      initialProps: props(true, conComentario('')),
    });
    const baseGuardada = huellaDeFicha({ generalComments: 'guardado' });
    const baseEn = Date.now();
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ generalComments: 'guardado', base: baseGuardada, baseEn }),
    );

    act(() => result.current.guardarAhora(conComentario('con evidencia')));

    const guardado = JSON.parse(localStorage.getItem(CLAVE)!);
    expect(guardado.generalComments).toBe('con evidencia');
    expect(guardado.base).toBe(baseGuardada);
    expect(typeof guardado.autoguardadoEn).toBe('number');
  });
});

describe('hidratación: local frente a servidor', () => {
  beforeEach(() => localStorage.clear());

  const hidratarCon = (initialState: FuenteDeEstado | null | undefined) => {
    const hidratar = vi.fn();
    renderHook(() =>
      useHidratacionDeFicha({
        abierta: true,
        visitaId: 'v-1',
        templateId: 'pl-1',
        initialState,
        hidratar,
      }),
    );
    return hidratar.mock.calls[0][0] as FuenteDeEstado;
  };

  const SERVIDOR = { estado: 'BORRADOR', generalComments: 'servidor' } as FuenteDeEstado;

  beforeEach(() => toastInfo.mockClear());

  it('mismo servidor del que partió el autoguardado: gana el local', () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({
        estado: 'BORRADOR',
        generalComments: 'local nuevo',
        autoguardadoEn: Date.now(),
        base: huellaDeFicha(SERVIDOR),
      }),
    );
    const fuente = hidratarCon(SERVIDOR);
    expect(fuente.generalComments).toBe('local nuevo');
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it('servidor cambiado desde otro equipo: gana el servidor, se avisa y se aparta el local', async () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({
        estado: 'BORRADOR',
        generalComments: 'local viejo',
        autoguardadoEn: Date.now(),
        base: huellaDeFicha({ generalComments: 'otra version' }),
      }),
    );
    const fuente = hidratarCon(SERVIDOR);
    expect(fuente.generalComments).toBe('servidor');
    await Promise.resolve();
    expect(toastInfo).toHaveBeenCalledWith(
      'Esta ficha se actualizó desde otro equipo; se cargó la versión guardada.',
    );
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });

  it('sin ficha en el servidor la base es la huella de vacío y gana el local', () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ generalComments: 'local', autoguardadoEn: Date.now(), base: HUELLA_VACIA }),
    );
    const hidratar = vi.fn();
    renderHook(() =>
      useHidratacionDeFicha({ abierta: true, visitaId: 'v-1', templateId: 'pl-1', hidratar }),
    );
    expect(hidratar.mock.calls[0][0]).toEqual(expect.objectContaining({ generalComments: 'local' }));
  });

  it('sin marca de autoguardado se conserva el comportamiento previo (servidor manda)', () => {
    localStorage.setItem(CLAVE, JSON.stringify({ estado: 'BORRADOR', generalComments: 'local' }));
    const fuente = hidratarCon(SERVIDOR);
    expect(fuente.generalComments).toBe('servidor');
  });

  it('una ficha finalizada en el servidor siempre gana', () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ generalComments: 'local', autoguardadoEn: Date.now(), base: 'x' }),
    );
    const fuente = hidratarCon({ estado: 'FINALIZADO', generalComments: 'final' });
    expect(fuente.generalComments).toBe('final');
  });

  it('servidor desconocido (undefined) con autoguardado: gana el local, sin borrar ni avisar', () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ generalComments: 'local', autoguardadoEn: Date.now(), base: 'otra' }),
    );
    const fuente = hidratarCon(undefined);
    expect(fuente.generalComments).toBe('local');
    expect(localStorage.getItem(CLAVE)).not.toBeNull();
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it('servidor confirmado sin ficha (null) y base distinta: gana el servidor vacío con aviso', async () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ generalComments: 'local', autoguardadoEn: Date.now(), base: 'otra' }),
    );
    const fuente = hidratarCon(null);
    expect(fuente).toBeNull();
    await Promise.resolve();
    expect(toastInfo).toHaveBeenCalled();
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });

  it('servidor confirmado sin ficha (null) y base de vacío: gana el local', () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ generalComments: 'local', autoguardadoEn: Date.now(), base: HUELLA_VACIA }),
    );
    expect(hidratarCon(null).generalComments).toBe('local');
  });

  it('autoguardado sin base (se escribió con el servidor desconocido): gana el local', () => {
    localStorage.setItem(CLAVE, JSON.stringify({ generalComments: 'local', autoguardadoEn: 1 }));
    expect(hidratarCon(SERVIDOR).generalComments).toBe('local');
  });
});
