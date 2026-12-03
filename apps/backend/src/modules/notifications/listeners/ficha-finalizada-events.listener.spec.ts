import { jest } from '@jest/globals';
import { FichaFinalizadaEventsListener } from './ficha-finalizada-events.listener.js';
import type { NotificationsService } from '../services/notifications.service.js';

describe('FichaFinalizadaEventsListener', () => {
  let notifications: { notificarFichaPendienteDeFirma: jest.Mock<any> };
  let listener: FichaFinalizadaEventsListener;

  beforeEach(() => {
    notifications = { notificarFichaPendienteDeFirma: jest.fn<any>().mockResolvedValue(undefined) };
    listener = new FichaFinalizadaEventsListener(notifications as unknown as NotificationsService);
  });

  it('ficha.finalizada -> avisa al evaluado que debe firmar', async () => {
    await listener.onFichaFinalizada({ fichaId: 'f-1' });
    expect(notifications.notificarFichaPendienteDeFirma).toHaveBeenCalledWith('f-1');
  });

  it('si la notificacion falla, el handler no propaga el error', async () => {
    notifications.notificarFichaPendienteDeFirma.mockRejectedValue(new Error('boom'));
    await expect(listener.onFichaFinalizada({ fichaId: 'f-1' })).resolves.toBeUndefined();
  });
});
