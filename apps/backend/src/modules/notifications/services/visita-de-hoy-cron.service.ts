import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../../shared/prisma/prisma.service.js';
import { NotificationsService } from './notifications.service.js';
import { horaCorta } from './hora-corta.js';

/**
 * Aviso de las visitas programadas para hoy.
 *
 * El sistema notificaba reprogramaciones, solicitudes y alertas de desempeño,
 * pero no lo más cotidiano: que a alguien le toca salir a monitorear hoy. La
 * agenda había que ir a buscarla al calendario.
 *
 * Se emite a primera hora y sólo a quien tiene la visita asignada. Una
 * notificación por visita y no un resumen: cada una lleva su institución y su
 * hora, que es lo que la hace accionable.
 */

const ZONA_HORARIA = 'America/Lima';

/**
 * El día de hoy según Lima, como medianoche UTC.
 *
 * `fechaProgramada` es una columna DATE: Prisma la lee y la escribe como
 * medianoche UTC. Calcular «hoy» con la hora local del servidor (que en
 * producción suele ser UTC) corría el día después de las 19:00 de Lima.
 */
function hoyEnLima(): Date {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(`${ymd}T00:00:00.000Z`);
}

@Injectable()
export class VisitaDeHoyCronService {
  private readonly logger = new Logger(VisitaDeHoyCronService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('0 6 * * *', { timeZone: ZONA_HORARIA })
  async handleVisitasDeHoy(): Promise<void> {
    const n = await this.avisarVisitasDeHoy();
    this.logger.log(`Aviso de agenda: ${n} visita(s) del día notificadas.`);
  }

  /**
   * Avisa a cada monitor las visitas que tiene programadas para hoy.
   *
   * Sólo las que siguen en pie: una visita completada o cancelada no necesita
   * recordatorio, y una reprogramada ya avisó por su propio camino.
   */
  async avisarVisitasDeHoy(): Promise<number> {
    const inicio = hoyEnLima();
    const fin = new Date(inicio);
    fin.setUTCDate(fin.getUTCDate() + 1);

    const visitas = await this.prisma.cronograma.findMany({
      where: {
        fechaProgramada: { gte: inicio, lt: fin },
        estado: { in: ['PROGRAMADO', 'REPROGRAMADO'] },
      },
      select: {
        horaInicio: true,
        institucion: { select: { nombre: true } },
        monitor: {
          select: {
            persona: {
              select: { correo: true, usuario: { select: { id: true } } },
            },
          },
        },
      },
    });

    let avisadas = 0;

    for (const visita of visitas) {
      const usuarioId = visita.monitor?.persona?.usuario?.id;
      // Sin usuario no hay a quién avisarle: la visita está asignada a un
      // especialista que todavía no tiene cuenta.
      if (!usuarioId) continue;

      const institucion = visita.institucion?.nombre ?? 'la institución asignada';
      // La fecha es un DATE sin hora: la hora real es la de inicio del cronograma.
      const hora = horaCorta(visita.horaInicio);

      await this.notifications.crearNotificaciones(
        [{ usuarioId, correo: visita.monitor?.persona?.correo }],
        {
          tipo: 'VISITA_DE_HOY',
          titulo: 'Monitoreo programado para hoy',
          mensaje: `Hoy le corresponde monitorear en ${institucion}${hora ? ` a las ${hora}` : ''}.`,
        },
      );

      avisadas += 1;
    }

    return avisadas;
  }
}
