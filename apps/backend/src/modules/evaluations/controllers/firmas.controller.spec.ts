import { jest } from '@jest/globals';
import { FirmasController } from './firmas.controller.js';

/**
 * Al firmar, la ficha pasa a FINALIZADO cuando constan evaluador y evaluado. En
 * ese instante —y sólo entonces— se avisa para enviar el PDF firmado por correo.
 */

const FICHA = '11111111-1111-4111-8111-111111111111';

function armar(opciones: {
  firmante: 'EVALUADO' | 'EVALUADOR' | 'DIRECTOR';
  yaFirmaron: string[];
}) {
  const personas = { EVALUADO: 'p-evaluado', EVALUADOR: 'p-monitor', DIRECTOR: 'p-director' };
  const prisma = {
    usuario: {
      findUnique: jest.fn(() =>
        Promise.resolve({
          firmaUrl: 'data:image/png;base64,AA',
          personaId: personas[opciones.firmante],
        }),
      ),
    },
    fichaMonitoreo: {
      findMany: jest.fn(() =>
        Promise.resolve([
          {
            id: FICHA,
            plantilla: { tipoMonitoreo: 'DOCENTE' },
            cronograma: {
              evaluado: { personaId: personas.EVALUADO },
              monitor: { personaId: personas.EVALUADOR },
              institucion: { docentes: [{ personaId: personas.DIRECTOR }] },
            },
          },
        ]),
      ),
      update: jest.fn(() => Promise.resolve({})),
    },
    fichaFirma: {
      create: jest.fn(() => Promise.resolve({ id: 'firma-1' })),
      findMany: jest.fn(() =>
        Promise.resolve(
          [...opciones.yaFirmaron, opciones.firmante].map((rolFirmante) => ({ rolFirmante })),
        ),
      ),
    },
  };
  const eventEmitter = { emit: jest.fn() };
  const controller = new FirmasController(
    {} as never,
    prisma as never,
    { forFicha: () => ({}) } as never,
    eventEmitter as never,
  );
  const req = { user: { sub: 'u1', role: 'X' }, ip: '1.1.1.1' } as never;
  return { controller, eventEmitter, prisma, req };
}

const dto = { consentimiento: true } as never;

describe('FirmasController.signFicha: aviso de firmas completas', () => {
  it('emite ficha.firmada-completa cuando firma la última de las dos partes', async () => {
    const { controller, eventEmitter, req } = armar({
      firmante: 'EVALUADO',
      yaFirmaron: ['EVALUADOR'],
    });

    await controller.signFicha(FICHA, dto, req);

    expect(eventEmitter.emit).toHaveBeenCalledTimes(1);
    expect(eventEmitter.emit).toHaveBeenCalledWith('ficha.firmada-completa', {
      fichaId: FICHA,
      usuarioId: 'u1',
    });
  });

  it('no emite si falta la firma de la otra parte', async () => {
    const { controller, eventEmitter, req } = armar({ firmante: 'EVALUADOR', yaFirmaron: [] });

    await controller.signFicha(FICHA, dto, req);

    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('no vuelve a emitir cuando firma el director después del cierre', async () => {
    const { controller, eventEmitter, req } = armar({
      firmante: 'DIRECTOR',
      yaFirmaron: ['EVALUADOR', 'EVALUADO'],
    });

    await controller.signFicha(FICHA, dto, req);

    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('si el emisor falla, la firma igual se completa', async () => {
    const { controller, eventEmitter, req } = armar({
      firmante: 'EVALUADO',
      yaFirmaron: ['EVALUADOR'],
    });
    eventEmitter.emit.mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(controller.signFicha(FICHA, dto, req)).resolves.toMatchObject({ success: true });
  });
});
