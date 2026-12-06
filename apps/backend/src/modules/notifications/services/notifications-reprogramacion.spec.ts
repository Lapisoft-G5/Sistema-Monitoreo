import { jest } from '@jest/globals';
import { NotificationsService } from './notifications.service.js';
import type { PrismaService } from '../../../shared/prisma/prisma.service.js';
import type { MailerService } from '../../../shared/mailer/mailer.service.js';
import { RoleCode } from '../../../common/enums/role.enum.js';

const solicitudBase = (rol: string) => ({
  id: 'sol-1',
  solicitanteId: 'u-solicitante',
  solicitanteRolAlCrear: rol,
  fechaOriginal: new Date('2026-12-10T00:00:00.000Z'),
  fechaPropuesta: new Date('2026-12-12T00:00:00.000Z'),
  horaPropuesta: '09:00',
  justificacion: 'Motivo',
  cronograma: {
    institucionId: 'ie-1',
    nivelEducativo: 'Primaria',
    institucion: { nombre: 'I.E. San Juan' },
    evaluado: { persona: { correo: 'doc@ugel.pe', usuario: { id: 'u-doc' } } },
  },
  solicitante: { persona: { nombres: 'Rosa', apellidos: 'Diaz' } },
});

describe('NotificationsService - enrutamiento de reprogramaciones', () => {
  let service: NotificationsService;
  let prisma: { solicitudReprogramacion: { findUnique: jest.Mock<any> } };
  let jefesGestion: jest.Mock<any>;
  let jefesArea: jest.Mock<any>;
  let directorIE: jest.Mock<any>;
  let crear: jest.Mock<any>;

  beforeEach(() => {
    prisma = { solicitudReprogramacion: { findUnique: jest.fn<any>() } };
    service = new NotificationsService(
      prisma as unknown as PrismaService,
      {} as unknown as MailerService,
    );
    const s = service as any;
    jefesGestion = jest.fn<any>().mockResolvedValue([{ usuarioId: 'u-jgp' }]);
    jefesArea = jest.fn<any>().mockResolvedValue([{ usuarioId: 'u-area' }]);
    directorIE = jest.fn<any>().mockResolvedValue({ usuarioId: 'u-director' });
    crear = jest.fn<any>().mockResolvedValue(undefined);
    s.getJefesGestion = jefesGestion;
    s.getJefesArea = jefesArea;
    s.getDirectorIE = directorIE;
    s.getUsuario = jest.fn<any>().mockResolvedValue({ usuarioId: 'u-solicitante' });
    s.crearNotificaciones = crear;
  });

  const destinatarios = () =>
    (crear.mock.calls[0][0] as { usuarioId: string }[]).map((d) => d.usuarioId);

  describe('solicitud creada', () => {
    it.each([RoleCode.SUBDIRECTOR, RoleCode.COORDINADOR_PEDAGOGICO, RoleCode.JEFE_TALLER])(
      'la pedida por %s va solo al director de la I.E. (y al evaluado)',
      async (rol) => {
        prisma.solicitudReprogramacion.findUnique.mockResolvedValue(solicitudBase(rol));
        await service.notificarSolicitudReprogramacionCreada('sol-1');

        expect(jefesGestion).not.toHaveBeenCalled();
        expect(jefesArea).not.toHaveBeenCalled();
        expect(destinatarios()).toEqual(['u-director', 'u-doc']);
      },
    );

    it('la pedida por un especialista sigue la ruta UGEL', async () => {
      prisma.solicitudReprogramacion.findUnique.mockResolvedValue(
        solicitudBase(RoleCode.ESPECIALISTA),
      );
      await service.notificarSolicitudReprogramacionCreada('sol-1');

      expect(destinatarios()).toEqual(['u-jgp', 'u-area', 'u-director', 'u-doc']);
    });
  });

  describe('solicitud resuelta', () => {
    it('la del subdirector avisa al solicitante y al evaluado, sin ruta UGEL', async () => {
      prisma.solicitudReprogramacion.findUnique.mockResolvedValue(
        solicitudBase(RoleCode.SUBDIRECTOR),
      );
      await service.notificarSolicitudReprogramacionResuelta('sol-1', 'u-director', 'APROBADO');

      expect(directorIE).not.toHaveBeenCalled();
      expect(destinatarios()).toEqual(['u-solicitante', 'u-doc']);
    });

    it('la de un especialista avisa al solicitante y al director de la I.E.', async () => {
      prisma.solicitudReprogramacion.findUnique.mockResolvedValue(
        solicitudBase(RoleCode.ESPECIALISTA),
      );
      await service.notificarSolicitudReprogramacionResuelta('sol-1', 'u-jgp', 'RECHAZADO');

      expect(destinatarios()).toEqual(['u-solicitante', 'u-director']);
    });
  });
});
