import { jest } from '@jest/globals';
import { Cron } from '@nestjs/schedule';
import { VisitaDeHoyCronService } from './visita-de-hoy-cron.service.js';
import { horaCorta } from './hora-corta.js';

/**
 * El aviso decía «a las 00:00»: la hora salía de `fechaProgramada`, una columna
 * DATE. La hora real es `horaInicio` del cronograma.
 */

function armar(visitas: unknown[]) {
  const prisma = { cronograma: { findMany: jest.fn(() => Promise.resolve(visitas)) } };
  const notifications = { crearNotificaciones: jest.fn((..._a: unknown[]) => Promise.resolve()) };
  const servicio = new VisitaDeHoyCronService(prisma as never, notifications as never);
  return { servicio, prisma, notifications };
}

const visita = (horaInicio: string | null) => ({
  fechaProgramada: new Date('2026-12-02'),
  horaInicio,
  institucion: { nombre: 'IE Lampa' },
  monitor: { persona: { correo: null, usuario: { id: 'u1' } } },
});

const mensajeDe = (n: { crearNotificaciones: { mock: { calls: unknown[][] } } }) =>
  (n.crearNotificaciones.mock.calls[0]?.[1] as { mensaje: string }).mensaje;

describe('VisitaDeHoyCronService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-02T14:00:00Z') }); // 09:00 en Lima
  });
  afterEach(() => jest.useRealTimers());

  it('imprime la hora de inicio del cronograma y no la de la columna DATE', async () => {
    const { servicio, notifications } = armar([visita('09:50:00')]);

    await servicio.avisarVisitasDeHoy();

    expect(mensajeDe(notifications)).toContain('a las 09:50.');
    expect(mensajeDe(notifications)).not.toContain('00:00');
  });

  it('sin hora de inicio no inventa una', async () => {
    const { servicio, notifications } = armar([visita(null)]);

    await servicio.avisarVisitasDeHoy();

    expect(mensajeDe(notifications)).not.toContain('a las');
  });

  it('busca las visitas de hoy según el día de Lima, aunque en UTC ya sea mañana', async () => {
    jest.setSystemTime(new Date('2026-12-03T03:00:00Z')); // 22:00 del 2 en Lima
    const { servicio, prisma } = armar([]);

    await servicio.avisarVisitasDeHoy();

    const where = (
      prisma.cronograma.findMany.mock.calls[0] as unknown as [
        { where: { fechaProgramada: { gte: Date; lt: Date } } },
      ]
    )[0].where;
    expect(where.fechaProgramada.gte.toISOString()).toBe('2026-12-02T00:00:00.000Z');
    expect(where.fechaProgramada.lt.toISOString()).toBe('2026-12-03T00:00:00.000Z');
  });

  it('corre a las 6 de la mañana de Lima', () => {
    const meta = Reflect.getMetadata(
      'SCHEDULE_CRON_OPTIONS',
      VisitaDeHoyCronService.prototype.handleVisitasDeHoy,
    ) as { cronTime: string; timeZone?: string };

    expect(meta.cronTime).toBe('0 6 * * *');
    expect(meta.timeZone).toBe('America/Lima');
    expect(Cron).toBeDefined();
  });
});

describe('horaCorta', () => {
  it.each([
    ['09:50:00', '09:50'],
    ['09:50', '09:50'],
    ['9:5', '9:5'],
    ['', null],
    [null, null],
    [undefined, null],
  ])('%s -> %s', (entrada, esperado) => {
    expect(horaCorta(entrada)).toBe(esperado);
  });
});
