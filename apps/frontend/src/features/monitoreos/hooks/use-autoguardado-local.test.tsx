import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  FORMULARIO_VACIO,
  claveEstadoLocal,
  type EstadoFormularioFicha,
  type FuenteDeEstado,
} from '../lib/estado-formulario';
import { hayFichaAbierta } from '@/shared/lib/ficha-abierta';
import { useAutoguardadoLocal, RETARDO_AUTOGUARDADO_MS } from './use-autoguardado-local';
import { useHidratacionDeFicha } from './use-hidratacion-de-ficha';

const CLAVE = claveEstadoLocal('v-1', 'pl-1');
const conComentario = (generalComments: string): EstadoFormularioFicha => ({
  ...FORMULARIO_VACIO,
  generalComments,
});

const props = (activo: boolean, estado: EstadoFormularioFicha) => ({
  activo,
  visitId: 'v-1',
  templateId: 'pl-1',
  tipoVisita: 'DOCENTE' as const,
  estado,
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

describe('hidratación: local frente a servidor', () => {
  beforeEach(() => localStorage.clear());

  const hidratarCon = (initialState: FuenteDeEstado) => {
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

  it('el autoguardado local, más reciente, gana al borrador del servidor', () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({
        estado: 'BORRADOR',
        generalComments: 'local nuevo',
        autoguardadoEn: Date.now(),
      }),
    );
    const fuente = hidratarCon({ estado: 'BORRADOR', generalComments: 'servidor viejo' });
    expect(fuente.generalComments).toBe('local nuevo');
  });

  it('sin marca de autoguardado se conserva el comportamiento previo (servidor manda)', () => {
    localStorage.setItem(CLAVE, JSON.stringify({ estado: 'BORRADOR', generalComments: 'local' }));
    const fuente = hidratarCon({ estado: 'BORRADOR', generalComments: 'servidor' });
    expect(fuente.generalComments).toBe('servidor');
  });

  it('una ficha finalizada en el servidor siempre gana', () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ generalComments: 'local', autoguardadoEn: Date.now() }),
    );
    const fuente = hidratarCon({ estado: 'FINALIZADO', generalComments: 'final' });
    expect(fuente.generalComments).toBe('final');
  });
});
