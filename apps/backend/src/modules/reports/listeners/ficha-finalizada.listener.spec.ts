import { jest } from '@jest/globals';
import { EVENT_LISTENER_METADATA } from '@nestjs/event-emitter/dist/constants.js';
import { FichaFinalizadaListener } from './ficha-finalizada.listener.js';

/**
 * Al completarse las firmas de evaluador y evaluado, el PDF firmado se envía por
 * correo a ambos. Nada de esto puede romper la firma: los fallos se registran.
 */

interface Persona {
  nombres: string;
  apellidos: string;
  correo: string | null;
}

function armar(
  opciones: {
    correoEnviado?: boolean;
    evaluado?: Partial<Persona>;
    monitor?: Partial<Persona>;
    envioFalla?: boolean;
    sinFicha?: boolean;
  } = {},
) {
  const ficha = opciones.sinFicha
    ? null
    : {
        id: 'abcd1234-0000',
        correoEnviado: opciones.correoEnviado ?? false,
        cronograma: {
          evaluado: {
            persona: {
              nombres: 'Ana',
              apellidos: 'Quispe',
              correo: 'ana@ejemplo.pe',
              ...opciones.evaluado,
            },
          },
          monitor: {
            persona: {
              nombres: 'Luis',
              apellidos: 'Mamani',
              correo: 'luis@ejemplo.pe',
              ...opciones.monitor,
            },
          },
        },
      };
  const prisma = {
    fichaMonitoreo: {
      findUnique: jest.fn(() => Promise.resolve(ficha)),
      update: jest.fn(() => Promise.resolve({})),
    },
    logAuditoria: { create: jest.fn(() => Promise.resolve({})) },
  };
  const reporteService = {
    generarPdfDeFichaParaEnvio: jest.fn(() => Promise.resolve(Buffer.from('%PDF'))),
  };
  const mailer = {
    sendResumenFichaEmail: jest.fn((..._a: unknown[]) =>
      opciones.envioFalla ? Promise.reject(new Error('SMTP caído')) : Promise.resolve(),
    ),
    sendFichaFirmadaMonitorEmail: jest.fn((..._a: unknown[]) =>
      opciones.envioFalla ? Promise.reject(new Error('SMTP caído')) : Promise.resolve(),
    ),
  };
  const listener = new FichaFinalizadaListener(
    reporteService as never,
    mailer as never,
    prisma as never,
  );
  return { listener, prisma, reporteService, mailer };
}

const evento = { fichaId: 'abcd1234-0000', usuarioId: 'u1' };

describe('FichaFinalizadaListener', () => {
  it('escucha el evento ficha.firmada-completa', () => {
    const meta = Reflect.getMetadata(
      EVENT_LISTENER_METADATA,
      FichaFinalizadaListener.prototype.handleFichaFirmadaCompleta,
    ) as Array<{ event: string; options?: { async?: boolean } }>;

    expect(meta[0]?.event).toBe('ficha.firmada-completa');
    expect(meta[0]?.options?.async).toBe(true);
  });

  it('envía el PDF al evaluado y al monitor', async () => {
    const { listener, mailer, reporteService } = armar();

    await listener.handleFichaFirmadaCompleta(evento);

    expect(reporteService.generarPdfDeFichaParaEnvio).toHaveBeenCalledWith('abcd1234-0000');
    expect(mailer.sendResumenFichaEmail).toHaveBeenCalledWith(
      'ana@ejemplo.pe',
      'Ana Quispe',
      expect.any(Buffer),
      'Ficha_Monitoreo_abcd1234.pdf',
    );
    expect(mailer.sendFichaFirmadaMonitorEmail).toHaveBeenCalledWith(
      'luis@ejemplo.pe',
      'Luis Mamani',
      'Ana Quispe',
      expect.any(Buffer),
      'Ficha_Monitoreo_abcd1234.pdf',
    );
  });

  it('marca correoEnviado y deja constancia en la auditoría', async () => {
    const { listener, prisma } = armar();

    await listener.handleFichaFirmadaCompleta(evento);

    expect(prisma.fichaMonitoreo.update).toHaveBeenCalledWith({
      where: { id: 'abcd1234-0000' },
      data: { correoEnviado: true },
    });
    expect(prisma.logAuditoria.create).toHaveBeenCalledTimes(2);
  });

  it('omite sin error a quien no tiene correo', async () => {
    const { listener, mailer, prisma } = armar({ evaluado: { correo: null } });

    await listener.handleFichaFirmadaCompleta(evento);

    expect(mailer.sendResumenFichaEmail).not.toHaveBeenCalled();
    expect(mailer.sendFichaFirmadaMonitorEmail).toHaveBeenCalledTimes(1);
    expect(prisma.fichaMonitoreo.update).toHaveBeenCalled();
  });

  it('si nadie tiene correo no genera el PDF ni marca correoEnviado', async () => {
    const { listener, reporteService, prisma } = armar({
      evaluado: { correo: null },
      monitor: { correo: '  ' },
    });

    await listener.handleFichaFirmadaCompleta(evento);

    expect(reporteService.generarPdfDeFichaParaEnvio).not.toHaveBeenCalled();
    expect(prisma.fichaMonitoreo.update).not.toHaveBeenCalled();
  });

  it('no envía dos veces a la misma dirección', async () => {
    const { listener, mailer } = armar({
      evaluado: { correo: 'Misma@Ejemplo.pe' },
      monitor: { correo: 'misma@ejemplo.pe' },
    });

    await listener.handleFichaFirmadaCompleta(evento);

    expect(mailer.sendResumenFichaEmail).toHaveBeenCalledTimes(1);
    expect(mailer.sendFichaFirmadaMonitorEmail).not.toHaveBeenCalled();
  });

  it('no envía nada si la ficha ya fue enviada', async () => {
    const { listener, mailer, reporteService } = armar({ correoEnviado: true });

    await listener.handleFichaFirmadaCompleta(evento);

    expect(reporteService.generarPdfDeFichaParaEnvio).not.toHaveBeenCalled();
    expect(mailer.sendResumenFichaEmail).not.toHaveBeenCalled();
    expect(mailer.sendFichaFirmadaMonitorEmail).not.toHaveBeenCalled();
  });

  it('un fallo del correo no se propaga ni marca correoEnviado', async () => {
    const { listener, prisma } = armar({ envioFalla: true });

    await expect(listener.handleFichaFirmadaCompleta(evento)).resolves.toBeUndefined();

    expect(prisma.fichaMonitoreo.update).not.toHaveBeenCalled();
    expect(prisma.logAuditoria.create).toHaveBeenCalled();
  });

  it('un fallo de base de datos tampoco se propaga', async () => {
    const { listener, prisma } = armar();
    prisma.fichaMonitoreo.findUnique.mockRejectedValueOnce(new Error('db'));

    await expect(listener.handleFichaFirmadaCompleta(evento)).resolves.toBeUndefined();
  });

  it('ignora una ficha inexistente', async () => {
    const { listener, mailer } = armar({ sinFicha: true });

    await expect(listener.handleFichaFirmadaCompleta(evento)).resolves.toBeUndefined();
    expect(mailer.sendResumenFichaEmail).not.toHaveBeenCalled();
  });
});
