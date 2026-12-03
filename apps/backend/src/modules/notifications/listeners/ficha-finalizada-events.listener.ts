import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from '../services/notifications.service.js';

/** Payload de `ficha.finalizada`, que emite FichaService al cerrar el monitoreo. */
export interface FichaFinalizadaEvent {
  fichaId: string;
}

/**
 * Al finalizar el monitor la ficha, avisa a la persona evaluada que debe firmarla.
 * Es asíncrono y nunca propaga errores: no debe afectar la petición del monitor.
 */
@Injectable()
export class FichaFinalizadaEventsListener {
  private readonly logger = new Logger(FichaFinalizadaEventsListener.name);

  constructor(private readonly notifications: NotificationsService) {}

  @OnEvent('ficha.finalizada', { async: true })
  async onFichaFinalizada(event: FichaFinalizadaEvent): Promise<void> {
    try {
      await this.notifications.notificarFichaPendienteDeFirma(event.fichaId);
    } catch (err) {
      this.logger.error(`Error al avisar la firma pendiente de la ficha ${event.fichaId}:`, err);
    }
  }
}
