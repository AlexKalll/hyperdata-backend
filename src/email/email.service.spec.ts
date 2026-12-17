import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailerService } from '@nestjs-modules/mailer';
import axios from 'axios';
import { EmailService } from './email.service';

jest.mock('axios');

interface SentEmail {
  from: string;
  to: string | string[];
  subject: string;
  html: string;
  text: string;
}

const sendMail = jest.fn<Promise<unknown>, [SentEmail]>();
const mailerService = { sendMail } as unknown as MailerService;
const post = jest.mocked(axios.post);

function makeService(
  settings: Record<string, string | undefined>,
  mailer = settings.EMAIL_PROVIDER === 'smtp' ? mailerService : undefined,
) {
  return new EmailService(
    {
      get: (key: string, fallback?: string) => settings[key] ?? fallback,
      getOrThrow: (key: string) => {
        if (settings[key] === undefined) throw new Error(`Missing ${key}`);
        return settings[key];
      },
    } as ConfigService,
    mailer,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  sendMail.mockResolvedValue({ messageId: 'smtp-email-1' });
  post.mockResolvedValue({ data: { id: 'resend-email-1' } });
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe.each(['resend', 'smtp'])('EmailService (%s)', (provider) => {
  let service: EmailService;

  const lastEmail = (): SentEmail =>
    provider === 'resend'
      ? (post.mock.calls[post.mock.calls.length - 1][1] as SentEmail)
      : sendMail.mock.calls[sendMail.mock.calls.length - 1][0];

  beforeEach(() => {
    service = makeService({
      FRONTEND_URL: 'http://localhost:3001/',
      EMAIL_PROVIDER: provider,
      ...(provider === 'resend'
        ? {
            RESEND_API_KEY: 're_test_key',
            EMAIL_FROM: 'Data Mahder <no-reply@mail.example.com>',
          }
        : { EMAIL_USER: 'sender@gmail.com', EMAIL_PASS: 'app-password' }),
    });
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('sends password-reset email through the selected provider', async () => {
    await service.sendPasswordResetCode('user@example.com', '123456');

    expect(lastEmail()).toEqual(
      expect.objectContaining({
        to: provider === 'resend' ? ['user@example.com'] : 'user@example.com',
        subject: 'Your Data Mahder password reset code',
      }),
    );
    expect(lastEmail().text).toContain('123456');
    expect(lastEmail().html).toContain('http://localhost:3001/login');
    expect(lastEmail().html).not.toContain('3001//login');
    if (provider === 'resend') {
      expect(sendMail).not.toHaveBeenCalled();
    } else {
      expect(post).not.toHaveBeenCalled();
    }
  });

  it.each(['Facilitator', 'Reviewer'])(
    'guides task %s accounts to complete their profile',
    async (role) => {
      for (const temporaryPassword of ['temporary-password', undefined]) {
        await service.sendAssignmentEmail('user@example.com', {
          role,
          resourceType: 'task',
          resourceName: 'Test task',
          temporaryPassword,
        });

        const sentEmail = lastEmail();
        expect(sentEmail.text).toContain('Account Setting');
        expect(sentEmail.text).toContain('first and last name');
        expect(sentEmail.text).toContain('other missing profile details');
        expect(sentEmail.text).toContain(
          temporaryPassword
            ? 'required password change'
            : 'After signing in, select Account Setting',
        );
      }
    },
  );

  it('does not add task profile instructions to project-manager assignment emails', async () => {
    await service.sendAssignmentEmail('user@example.com', {
      role: 'Project Manager',
      resourceType: 'project',
      resourceName: 'Test project',
      temporaryPassword: 'temporary-password',
    });

    expect(lastEmail().text).not.toContain('Account Setting');
  });

  it('should throw a stable error when mail delivery fails', async () => {
    if (provider === 'resend') {
      post.mockRejectedValue(new Error('network unavailable'));
    } else {
      sendMail.mockRejectedValue(new Error('smtp unavailable'));
    }

    await expect(
      service.sendPasswordResetCode('user@example.com', '123456'),
    ).rejects.toThrow('Email delivery is temporarily unavailable');
  });
});

describe('Email provider configuration and errors', () => {
  const settings = {
    FRONTEND_URL: 'http://localhost:3001/',
    RESEND_API_KEY: 're_test_key',
    EMAIL_FROM: 'Data Mahder <no-reply@mail.example.com>',
    EMAIL_REPLY_TO: 'support@example.com',
  };

  it('defaults to Resend and sends the documented HTTPS request with a deadline', async () => {
    await makeService(settings).sendAccountCreatedEmail(
      'user@example.com',
      'User',
      'temporary-password',
    );

    expect(post).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        from: settings.EMAIL_FROM,
        to: ['user@example.com'],
        reply_to: settings.EMAIL_REPLY_TO,
        html: expect.stringContaining('temporary-password'),
        text: expect.stringContaining('temporary-password'),
      }),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer re_test_key',
          'Content-Type': 'application/json',
          'User-Agent': 'mahder-api',
        }),
        timeout: 20000,
        signal: expect.any(AbortSignal),
        maxRedirects: 0,
      }),
    );
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('sends SMTP notifications through Nest MailerService without Resend credentials', async () => {
    const service = makeService({
      FRONTEND_URL: settings.FRONTEND_URL,
      EMAIL_PROVIDER: 'smtp',
      EMAIL_USER: 'sender@gmail.com',
      EMAIL_PASS: 'app-password',
      EMAIL_REPLY_TO: settings.EMAIL_REPLY_TO,
    });
    await service.sendTaskFlaggedEmail('user@example.com', 'User', 'Test task');

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"Data Mahder" <sender@gmail.com>',
        replyTo: settings.EMAIL_REPLY_TO,
        text: expect.stringContaining('set to inactive'),
      }),
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('honors an explicit SMTP sender override', async () => {
    const service = makeService({
      ...settings,
      EMAIL_PROVIDER: 'smtp',
      EMAIL_USER: 'sender@gmail.com',
      EMAIL_PASS: 'app-password',
    });
    await service.sendPasswordResetCode('user@example.com', '123456');
    expect(sendMail.mock.calls[0][0].from).toBe(settings.EMAIL_FROM);
  });

  it.each([401, 403, 429, 500])(
    'returns a stable error for HTTP %s without logging secrets or switching transports',
    async (status) => {
      const sensitiveError = {
        code: 'ERR_BAD_REQUEST',
        response: { status, data: { message: '123456 temporary-password' } },
        config: { headers: { Authorization: 'Bearer re_test_key' } },
      };
      post.mockRejectedValue(sensitiveError);

      await expect(
        makeService(settings, mailerService).sendPasswordResetCode(
          'user@example.com',
          '123456',
        ),
      ).rejects.toThrow('Email delivery is temporarily unavailable');
      expect(Logger.prototype.error).toHaveBeenCalledWith(
        'Email send request failed',
        { provider: 'resend', code: 'ERR_BAD_REQUEST', statusCode: status },
      );
      expect(sendMail).not.toHaveBeenCalled();
    },
  );

  it('does not treat an unconfirmed API response as an accepted email', async () => {
    post.mockResolvedValue({ data: { error: 'unexpected response' } });
    await expect(
      makeService(settings).sendPasswordResetCode('user@example.com', '123456'),
    ).rejects.toThrow('Email delivery is temporarily unavailable');
  });
});
