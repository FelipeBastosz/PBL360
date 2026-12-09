import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { MailTransport, type MailMessage } from './mail-transport';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const message: MailMessage = {
  to: 'ana@discente.uefs.br',
  subject: 'Código de Verificação',
  text: 'Código 123456',
  html: '<strong>123456</strong>',
};

const createTransport = nodemailer.createTransport as jest.MockedFunction<
  typeof nodemailer.createTransport
>;

const transporterWith = (sendMail: jest.Mock) =>
  ({ sendMail }) as Pick<nodemailer.Transporter, 'sendMail'> as unknown as nodemailer.Transporter;

describe('MailTransport', () => {
  const fetchMock = jest.spyOn(global, 'fetch');

  beforeEach(() => {
    jest.clearAllMocks();
    createTransport.mockReturnValue(transporterWith(jest.fn().mockResolvedValue(undefined)));
  });

  afterEach(() => fetchMock.mockReset());
  afterAll(() => fetchMock.mockRestore());

  describe('SMTP delivery', () => {
    it('uses SMTP when Gmail API credentials are absent', async () => {
      const sendMail = jest.fn().mockResolvedValue(undefined);
      createTransport.mockReturnValue(transporterWith(sendMail));
      const transport = new MailTransport(
        new ConfigService({ mail: { smtpUser: 'pbl360@example.com', smtpPass: 'secret' } }),
      );

      await transport.send(message);

      expect(createTransport.mock.calls).toEqual([
        [{ service: 'gmail', auth: { user: 'pbl360@example.com', pass: 'secret' } }],
      ]);
      expect(sendMail.mock.calls).toEqual([[{ from: 'PBL360 <pbl360@example.com>', ...message }]]);
      expect(fetchMock.mock.calls).toEqual([]);
    });

    it('uses empty SMTP credentials when settings are absent', () => {
      new MailTransport(new ConfigService({}));

      expect(createTransport.mock.calls).toEqual([
        [{ service: 'gmail', auth: { user: '', pass: '' } }],
      ]);
    });

    it('propagates SMTP delivery errors to its caller', async () => {
      const failure = new Error('SMTP unavailable');
      createTransport.mockReturnValue(transporterWith(jest.fn().mockRejectedValue(failure)));
      const transport = new MailTransport(
        new ConfigService({ mail: { smtpUser: 'pbl360@example.com' } }),
      );

      await expect(transport.send(message)).rejects.toBe(failure);
    });
  });

  describe('Gmail API delivery', () => {
    type GmailCall = [string, RequestInit];
    const sendThroughGmail = async (): Promise<{ token: GmailCall; send: GmailCall }> => {
      const transport = new MailTransport(
        new ConfigService({
          mail: {
            smtpUser: 'pbl360@gmail.com',
            gmailClientId: 'client-id',
            gmailClientSecret: 'client-secret',
            gmailRefreshToken: '1//refresh',
          },
        }),
      );
      fetchMock
        .mockResolvedValueOnce(Response.json({ access_token: 'access-token' }))
        .mockResolvedValueOnce(Response.json({ id: '1' }));

      await transport.send(message);

      const [token, send] = fetchMock.mock.calls as [GmailCall, GmailCall];

      return { token, send };
    };

    it('requests an access token with the refresh credentials', async () => {
      const {
        token: [tokenUrl, tokenInit],
      } = await sendThroughGmail();

      expect(tokenUrl).toBe('https://oauth2.googleapis.com/token');
      expect(Object.fromEntries(tokenInit.body as URLSearchParams)).toEqual({
        client_id: 'client-id',
        client_secret: 'client-secret',
        refresh_token: '1//refresh',
        grant_type: 'refresh_token',
      });
    });

    it('posts the message to Gmail with the bearer token', async () => {
      const {
        send: [sendUrl, sendInit],
      } = await sendThroughGmail();

      expect(sendUrl).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
      expect(sendInit.headers).toMatchObject({ authorization: 'Bearer access-token' });
    });

    it('sends the composed message encoded as base64url', async () => {
      const {
        send: [, sendInit],
      } = await sendThroughGmail();
      const { raw } = JSON.parse(sendInit.body as string) as { raw: string };
      const mime = Buffer.from(raw, 'base64url').toString();

      expect(mime).toContain('From: PBL360 <pbl360@gmail.com>');
      expect(mime).toContain('To: ana@discente.uefs.br');
      expect(mime).toContain('Subject: =?UTF-8?');
      expect(mime).toContain('text/html');
    });

    it('fails when Google refuses the refresh token', async () => {
      const transport = new MailTransport(
        new ConfigService({
          mail: {
            gmailClientId: 'client-id',
            gmailClientSecret: 'secret',
            gmailRefreshToken: 'bad',
          },
        }),
      );
      fetchMock.mockResolvedValueOnce(new Response('invalid_grant', { status: 400 }));

      await expect(transport.send(message)).rejects.toThrow(
        'Google refused the Gmail token (400): invalid_grant',
      );
    });

    it('fails when Gmail refuses the message', async () => {
      const transport = new MailTransport(
        new ConfigService({
          mail: {
            gmailClientId: 'client-id',
            gmailClientSecret: 'secret',
            gmailRefreshToken: 'ok',
          },
        }),
      );
      fetchMock
        .mockResolvedValueOnce(Response.json({ access_token: 'access-token' }))
        .mockResolvedValueOnce(new Response('quota exceeded', { status: 429 }));

      await expect(transport.send(message)).rejects.toThrow(
        'Gmail rejected the e-mail (429): quota exceeded',
      );
    });
  });
});
