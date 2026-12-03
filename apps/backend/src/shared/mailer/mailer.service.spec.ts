import { jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import { MailerService } from './mailer.service.js';

describe('MailerService — correo de ficha firmada al monitor', () => {
  const config = {
    get: () => undefined,
    getOrThrow: () => 'https://monitoreo.test',
  } as unknown as ConfigService;

  it('incluye el botón de acceso al sistema, como el correo del evaluado', async () => {
    const service = new MailerService(config);
    const sendMail = jest.spyOn(service, 'sendMail').mockResolvedValue(undefined);

    await service.sendFichaFirmadaMonitorEmail(
      'monitor@test.pe',
      'Pedro',
      'Rosminda',
      Buffer.from('%PDF'),
      'ficha.pdf',
    );

    const [, , text, html] = sendMail.mock.calls[0];
    expect(html).toContain('Acceder al Sistema');
    expect(html).toContain('href="https://monitoreo.test/login"');
    expect(text).toContain('https://monitoreo.test/login');
  });
});
