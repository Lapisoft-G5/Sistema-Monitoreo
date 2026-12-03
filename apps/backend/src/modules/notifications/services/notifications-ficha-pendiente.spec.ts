import { jest } from '@jest/globals';
import { NotificationsService } from './notifications.service.js';
import type { PrismaService } from '../../../shared/prisma/prisma.service.js';
import type { MailerService } from '../../../shared/mailer/mailer.service.js';

const FINALIZADA_AT = new Date('2026-12-01T15:00:00.000Z');

const fichaBase = (over: Record<string, unknown> = {}) => ({
  id: 'ficha-1',
  estado: 'FINALIZADO',
  finalizadaAt: FINALIZADA_AT,
  firmas: [],
  cronograma: {
    institucionId: 'ie-1',
    fechaProgramada: new Date('2026-12-01T00:00:00.000Z'),
    institucion: { nombre: 'I.E. San Juan' },
    monitor: { persona: { nombres: 'Ana', apellidos: 'Quispe' }, usuario: { id: 'u-monitor' } },
    evaluado: { persona: { correo: 'doc@ugel.pe', usuario: { id: 'u-doc' } } },
  },
  ...over,
});

describe('NotificationsService.notificarFichaPendienteDeFirma', () => {
  let service: NotificationsService;
  let prisma: {
    fichaMonitoreo: { findUnique: jest.Mock<any> };
    notificacion: { createMany: jest.Mock<any>; count: jest.Mock<any> };
  };
  let mailer: { sendNotificacionEmail: jest.Mock<any> };

  beforeEach(() => {
    prisma = {
      fichaMonitoreo: { findUnique: jest.fn<any>().mockResolvedValue(fichaBase()) },
      notificacion: {
        createMany: jest.fn<any>().mockResolvedValue({ count: 1 }),
        count: jest.fn<any>().mockResolvedValue(0),
      },
    };
    mailer = { sendNotificacionEmail: jest.fn<any>().mockResolvedValue(undefined) };
    service = new NotificationsService(
      prisma as unknown as PrismaService,
      mailer as unknown as MailerService,
    );
  });

  it('notifica solo al evaluado, con titulo y mensaje claros', async () => {
    await service.notificarFichaPendienteDeFirma('ficha-1');

    expect(prisma.notificacion.createMany).toHaveBeenCalledTimes(1);
    const { data } = prisma.notificacion.createMany.mock.calls[0][0] as {
      data: Record<string, unknown>[];
    };
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({
      destinatarioId: 'u-doc',
      tipo: 'FICHA_PENDIENTE_DE_FIRMA',
      titulo: 'Tienes una ficha de monitoreo por firmar',
      institucionId: 'ie-1',
    });
    expect(data[0].mensaje).toContain('Ana Quispe');
    expect(data[0].mensaje).toContain('I.E. San Juan');
    expect(data[0].mensaje).toContain('firma tu ficha');
  });

  it('con correo nulo igual crea la notificacion in-app y no envia correo', async () => {
    prisma.fichaMonitoreo.findUnique.mockResolvedValue(
      fichaBase({
        cronograma: {
          ...fichaBase().cronograma,
          evaluado: { persona: { correo: null, usuario: { id: 'u-doc' } } },
        },
      }),
    );
    await service.notificarFichaPendienteDeFirma('ficha-1');
    expect(prisma.notificacion.createMany).toHaveBeenCalledTimes(1);
    expect(mailer.sendNotificacionEmail).not.toHaveBeenCalled();
  });

  it('sin cuenta de usuario no notifica ni lanza', async () => {
    prisma.fichaMonitoreo.findUnique.mockResolvedValue(
      fichaBase({
        cronograma: {
          ...fichaBase().cronograma,
          evaluado: { persona: { correo: 'x@y.pe', usuario: null } },
        },
      }),
    );
    await expect(service.notificarFichaPendienteDeFirma('ficha-1')).resolves.toBeUndefined();
    expect(prisma.notificacion.createMany).not.toHaveBeenCalled();
  });

  it('no notifica si el evaluado ya firmo', async () => {
    prisma.fichaMonitoreo.findUnique.mockResolvedValue(
      fichaBase({ firmas: [{ rolFirmante: 'EVALUADO' }] }),
    );
    await service.notificarFichaPendienteDeFirma('ficha-1');
    expect(prisma.notificacion.createMany).not.toHaveBeenCalled();
  });

  it('no notifica si la ficha no esta FINALIZADO', async () => {
    prisma.fichaMonitoreo.findUnique.mockResolvedValue(fichaBase({ estado: 'BORRADOR' }));
    await service.notificarFichaPendienteDeFirma('ficha-1');
    expect(prisma.notificacion.createMany).not.toHaveBeenCalled();
  });

  it('no notifica si la ficha no existe', async () => {
    prisma.fichaMonitoreo.findUnique.mockResolvedValue(null);
    await service.notificarFichaPendienteDeFirma('nada');
    expect(prisma.notificacion.createMany).not.toHaveBeenCalled();
  });

  it('no duplica el aviso si ya se envio tras esta finalizacion', async () => {
    prisma.notificacion.count.mockResolvedValue(1);
    await service.notificarFichaPendienteDeFirma('ficha-1');
    expect(prisma.notificacion.count).toHaveBeenCalledWith({
      where: {
        destinatarioId: 'u-doc',
        tipo: 'FICHA_PENDIENTE_DE_FIRMA',
        createdAt: { gte: FINALIZADA_AT },
      },
    });
    expect(prisma.notificacion.createMany).not.toHaveBeenCalled();
  });

  it('un fallo de base de datos se traga y no se propaga', async () => {
    prisma.fichaMonitoreo.findUnique.mockRejectedValue(new Error('db caida'));
    await expect(service.notificarFichaPendienteDeFirma('ficha-1')).resolves.toBeUndefined();
  });
});
