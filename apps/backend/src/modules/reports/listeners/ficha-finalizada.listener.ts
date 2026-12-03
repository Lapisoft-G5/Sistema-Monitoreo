import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ReporteService } from '../services/reporte.service.js';
import { MailerService } from '../../../shared/mailer/mailer.service.js';
import { PrismaService } from '../../../shared/prisma/prisma.service.js';

/** Se emite al firmar la ficha cuando ya constan las firmas de evaluador y evaluado. */
export interface FichaFirmadaCompletaEvent {
  fichaId: string;
  /** Quien estampó la última firma; sólo sirve para la auditoría. */
  usuarioId?: string | null;
}

interface Destinatario {
  rol: 'evaluado' | 'monitor';
  nombre: string;
  correo: string;
}

/**
 * Envía por correo el PDF firmado de la ficha al evaluado y al monitor.
 *
 * Escucha `ficha.firmada-completa` y no `ficha.finalizada`: este último se emite
 * cuando el monitor termina de llenar la ficha, antes de que el evaluado firme, y
 * el PDF saldría sin su firma.
 *
 * Nada de lo que pase aquí debe afectar la firma: corre en segundo plano y todo
 * fallo se registra sin relanzarse.
 */
@Injectable()
export class FichaFinalizadaListener {
  private readonly logger = new Logger(FichaFinalizadaListener.name);

  constructor(
    private readonly reporteService: ReporteService,
    private readonly mailerService: MailerService,
    private readonly prisma: PrismaService,
  ) {}

  @OnEvent('ficha.firmada-completa', { async: true })
  async handleFichaFirmadaCompleta(event: FichaFirmadaCompletaEvent): Promise<void> {
    const usuarioId = event.usuarioId ?? null;
    this.logger.log(`Procesando evento ficha.firmada-completa para ficha ${event.fichaId}`);

    try {
      const ficha = await this.prisma.fichaMonitoreo.findUnique({
        where: { id: event.fichaId },
        include: {
          cronograma: {
            include: {
              evaluado: { include: { persona: true } },
              monitor: { include: { persona: true } },
            },
          },
        },
      });

      if (!ficha) {
        this.logger.error(`Ficha ${event.fichaId} no encontrada al procesar el evento.`);
        return;
      }
      if (ficha.correoEnviado) {
        this.logger.log(`La ficha ${ficha.id} ya fue enviada por correo; no se reenvía.`);
        return;
      }

      const evaluado = ficha.cronograma.evaluado.persona;
      const monitor = ficha.cronograma.monitor.persona;
      const nombreEvaluado = `${evaluado.nombres} ${evaluado.apellidos}`;
      const nombreMonitor = `${monitor.nombres} ${monitor.apellidos}`;

      const destinatarios = await this.destinatarios(
        [
          { rol: 'evaluado', nombre: nombreEvaluado, correo: evaluado.correo },
          { rol: 'monitor', nombre: nombreMonitor, correo: monitor.correo },
        ],
        usuarioId,
        ficha.id,
      );
      if (destinatarios.length === 0) return;

      const pdf = await this.reporteService.generarPdfDeFichaParaEnvio(ficha.id);
      const fileName = `Ficha_Monitoreo_${ficha.id.split('-')[0]}.pdf`;

      let alMenosUno = false;
      for (const d of destinatarios) {
        try {
          if (d.rol === 'evaluado') {
            await this.mailerService.sendResumenFichaEmail(d.correo, d.nombre, pdf, fileName);
          } else {
            await this.mailerService.sendFichaFirmadaMonitorEmail(
              d.correo,
              d.nombre,
              nombreEvaluado,
              pdf,
              fileName,
            );
          }
          alMenosUno = true;
          await this.auditar(
            usuarioId,
            `Correo con PDF enviado exitosamente a ${d.correo} (${d.rol}) para la ficha ${ficha.id}.`,
          );
        } catch (error) {
          this.logger.error(`No se pudo enviar la ficha ${ficha.id} a ${d.correo}`, error);
          await this.auditar(
            usuarioId,
            `FALLO: Error al enviar correo a ${d.rol} - ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }

      if (alMenosUno) {
        await this.prisma.fichaMonitoreo.update({
          where: { id: ficha.id },
          data: { correoEnviado: true },
        });
      }
    } catch (error) {
      this.logger.error(
        `Error al procesar el envío de correo para la ficha ${event.fichaId}`,
        error,
      );
      await this.auditar(
        usuarioId,
        `FALLO: Error al enviar correo - ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Quienes tienen correo, sin repetir direcciones. Los demás se omiten con un aviso. */
  private async destinatarios(
    candidatos: Array<Omit<Destinatario, 'correo'> & { correo: string | null }>,
    usuarioId: string | null,
    fichaId: string,
  ): Promise<Destinatario[]> {
    const vistos = new Set<string>();
    const resultado: Destinatario[] = [];
    for (const c of candidatos) {
      const correo = c.correo?.trim();
      if (!correo) {
        this.logger.warn(`${c.nombre} (${c.rol}) no tiene correo; se omite el envío.`);
        await this.auditar(
          usuarioId,
          `OMITIDO: ${c.rol} sin correo registrado para la ficha ${fichaId}.`,
        );
        continue;
      }
      const clave = correo.toLowerCase();
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      resultado.push({ rol: c.rol, nombre: c.nombre, correo });
    }
    return resultado;
  }

  /** La auditoría es secundaria: si falla, sólo se registra. */
  private async auditar(usuarioId: string | null, eventDetail: string): Promise<void> {
    try {
      await this.prisma.logAuditoria.create({
        data: { usuarioId, eventType: 'EMAIL_ENVIADO', eventDetail },
      });
    } catch (error) {
      this.logger.error('Error al guardar el log de auditoría del correo', error);
    }
  }
}
