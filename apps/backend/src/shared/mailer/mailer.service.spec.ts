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

describe('MailerService — registro del envío', () => {
  it('registra la respuesta del servidor SMTP, no solo que no hubo excepción', async () => {
    const config = { get: () => undefined, getOrThrow: () => 'x' } as unknown as ConfigService;
    const service = new MailerService(config);
    const sendMail = jest.fn(() =>
      Promise.resolve({
        accepted: ['a@test.pe'],
        rejected: [],
        response: '250 2.0.0 OK 123 - gsmtp',
        messageId: '<id@test>',
      }),
    );
    (service as unknown as { transporter: unknown }).transporter = { sendMail };
    const log = jest.spyOn(service['logger'], 'log').mockImplementation(() => undefined);

    await service.sendMail('a@test.pe', 'Asunto', 'texto', '<p>html</p>');

    const mensaje = String(log.mock.calls[0][0]);
    expect(mensaje).toContain('250 2.0.0 OK 123 - gsmtp');
    expect(mensaje).toContain('<id@test>');
    expect(mensaje).toContain('a@test.pe');
  });
});
