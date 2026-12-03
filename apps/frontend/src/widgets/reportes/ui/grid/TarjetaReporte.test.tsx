import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TarjetaReporte } from './TarjetaReporte';
import type { BackendReportVisit } from '../ReportesGrid';

/**
 * La insignia de estado decía «Pendiente de Enviar» mirando `correoEnviado`, que
 * sólo significa «el PDF salió por correo al evaluado». Al docente, que no envía
 * nada, le mostraba un pendiente que no es suyo. Ahora ve el estado de las firmas.
 */

vi.mock('@entities/model-user', () => ({ useUser: () => ({ user: null }) }));
vi.mock('@/entities/model-cronogramas', () => ({ puedeEvaluarVisita: () => false }));

const visita = (extra: Partial<BackendReportVisit> = {}) =>
  ({
    id: 'f1',
    institucion: 'IE Lampa - 123',
    docenteDirectivo: 'Ana Quispe',
    especialista: 'Luis Mamani',
    modalidad: 'EBR',
    nivel: 'Primaria',
    fechaHora: '2026-10-16T12:00:00Z',
    instrumento: 'DOCENTE',
    correoEnviado: false,
    ...extra,
  }) as BackendReportVisit;

const montar = (v: BackendReportVisit, isEvaluatedView: boolean) =>
  render(
    <TarjetaReporte
      visita={v}
      isEvaluatedView={isEvaluatedView}
      onAbrir={vi.fn()}
      onDescargar={vi.fn()}
    />,
  );

describe('TarjetaReporte: insignia de estado', () => {
  it('el docente nunca ve «Pendiente de enviar»', () => {
    montar(visita({ firmas: [{ rolFirmante: 'EVALUADOR' }] }), true);

    expect(screen.queryByText(/Pendiente de enviar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Correo/i)).not.toBeInTheDocument();
  });

  it('el docente ve «Firmada» cuando constan evaluador y evaluado', () => {
    montar(visita({ firmas: [{ rolFirmante: 'EVALUADOR' }, { rolFirmante: 'EVALUADO' }] }), true);

    expect(screen.getByText('Firmada')).toBeInTheDocument();
  });

  it('el docente ve «Pendiente de firma» si falta alguna firma', () => {
    montar(visita({ firmas: [{ rolFirmante: 'EVALUADOR' }] }), true);

    expect(screen.getByText('Pendiente de firma')).toBeInTheDocument();
  });

  it('sin datos de firmas (respaldo local) no afirma «Pendiente de firma»', () => {
    montar(visita(), true);

    expect(screen.queryByText('Pendiente de firma')).not.toBeInTheDocument();
    expect(screen.queryByText('Firmada')).not.toBeInTheDocument();
    expect(screen.queryByText(/Correo/i)).not.toBeInTheDocument();
  });

  it('con firmas vacías (cargadas, sin ninguna) sí es «Pendiente de firma»', () => {
    montar(visita({ firmas: [] }), true);

    expect(screen.getByText('Pendiente de firma')).toBeInTheDocument();
  });

  it('la firma del director no reemplaza la de las partes', () => {
    montar(visita({ firmas: [{ rolFirmante: 'EVALUADOR' }, { rolFirmante: 'DIRECTOR' }] }), true);

    expect(screen.getByText('Pendiente de firma')).toBeInTheDocument();
  });

  it('el monitor ve «Correo enviado» cuando el PDF salió', () => {
    montar(visita({ correoEnviado: true }), false);

    expect(screen.getByText('Correo enviado')).toBeInTheDocument();
  });

  it('el monitor ve «Correo pendiente» cuando no salió', () => {
    montar(visita({ correoEnviado: false }), false);

    expect(screen.getByText('Correo pendiente')).toBeInTheDocument();
    expect(screen.queryByText('Pendiente de firma')).not.toBeInTheDocument();
  });
});
