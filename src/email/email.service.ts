import {
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailerService } from '@nestjs-modules/mailer';
import axios from 'axios';
import { EMAIL_BRAND_NAME, renderEmail } from './email.templates';

export interface AssignmentEmailOptions {
  recipientName?: string;
  role: string;
  resourceType: 'project' | 'task';
  resourceName: string;
  temporaryPassword?: string;
}

export interface EmailNotificationResult {
  email_warning?: string;
}

export const EMAIL_NOTIFICATION_WARNING =
  'The changes were saved, but the notification email could not be sent.';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly frontendUrl: string;
  private readonly provider: 'resend' | 'smtp';
  private readonly from: string;
  private readonly replyTo?: string;
  private readonly resendApiKey?: string;

  constructor(
    configService: ConfigService,
    @Optional() private readonly mailerService?: MailerService,
  ) {
    this.frontendUrl = configService
      .getOrThrow<string>('FRONTEND_URL')
      .replace(/\/+$/, '');
    this.provider = configService.get<'resend' | 'smtp'>(
      'EMAIL_PROVIDER',
      'resend',
    );
    this.replyTo =
      configService.get<string>('EMAIL_REPLY_TO')?.trim() || undefined;

    if (this.provider === 'resend') {
      this.from = configService.getOrThrow<string>('EMAIL_FROM').trim();
      this.resendApiKey = configService
        .getOrThrow<string>('RESEND_API_KEY')
        .trim();
    } else if (this.provider === 'smtp') {
      const emailUser = configService.getOrThrow<string>('EMAIL_USER').trim();
      this.from =
        configService.get<string>('EMAIL_FROM')?.trim() ||
        `"${EMAIL_BRAND_NAME}" <${emailUser}>`;
      if (!this.mailerService) {
        throw new Error('SMTP requires the configured Nest MailerService');
      }
    } else {
      throw new Error('EMAIL_PROVIDER must be resend or smtp');
    }
  }

  async sendPasswordResetCode(to: string, code: string): Promise<void> {
    await this.sendEmail(to, `Your ${EMAIL_BRAND_NAME} password reset code`, {
      preheader:
        'Your password reset code is ready. It expires in five minutes.',
      greeting: 'Hello,',
      paragraphs: [
        `We received a request to reset the password for your ${EMAIL_BRAND_NAME} account.`,
        'Enter the verification code below in the password reset form to continue.',
      ],
      highlight: { label: 'Verification code', value: code },
      action: {
        label: `Open ${EMAIL_BRAND_NAME}`,
        url: `${this.frontendUrl}/login`,
      },
      note: 'This code expires in five minutes and can only be used once. If you did not request a password reset, you can safely ignore this message.',
    });
  }

  async sendAccountCreatedEmail(
    to: string,
    name: string,
    temporaryPassword: string,
  ): Promise<void> {
    await this.sendEmail(to, `Your ${EMAIL_BRAND_NAME} account is ready`, {
      preheader:
        'Sign in with your temporary password and choose your own password.',
      greeting: `Hello ${name?.trim() || 'there'},`,
      paragraphs: [
        `An administrator has created your ${EMAIL_BRAND_NAME} account.`,
        `Sign in with ${to} or your registered phone number and the temporary password below. Contributors should use the Mahder mobile app.`,
        'You will be asked to choose a new password before continuing.',
      ],
      highlight: { label: 'Temporary password', value: temporaryPassword },
      action: {
        label: `Open ${EMAIL_BRAND_NAME}`,
        url: `${this.frontendUrl}/login`,
      },
      note: 'Keep this password private. If you did not expect this account, contact your administrator.',
    });
  }

  async sendAssignmentEmail(
    to: string,
    options: AssignmentEmailOptions,
  ): Promise<void> {
    const resourceLabel = options.resourceType;
    const greetingName = options.recipientName?.trim() || 'there';
    const paragraphs = [
      `You have been assigned the role of ${options.role} for the ${resourceLabel} “${options.resourceName}” on ${EMAIL_BRAND_NAME}.`,
      options.temporaryPassword
        ? `Your ${EMAIL_BRAND_NAME} account has been created. Sign in with the temporary password below.`
        : `Sign in to your ${EMAIL_BRAND_NAME} account to view the assignment and get started.`,
    ];
    if (
      options.resourceType === 'task' &&
      ['facilitator', 'reviewer'].includes(options.role.trim().toLowerCase())
    ) {
      paragraphs.push(
        `${options.temporaryPassword ? 'After your first sign-in and required password change' : 'After signing in'}, select Account Setting from your website profile menu. Enter your first and last name (and middle name if applicable) and complete any other missing profile details before starting the assignment.`,
      );
    }

    await this.sendEmail(
      to,
      `Your ${EMAIL_BRAND_NAME} ${resourceLabel} assignment`,
      {
        preheader: `You have a new ${resourceLabel} assignment on ${EMAIL_BRAND_NAME}.`,
        greeting: `Hello ${greetingName},`,
        paragraphs,
        highlight: options.temporaryPassword
          ? { label: 'Temporary password', value: options.temporaryPassword }
          : undefined,
        action: {
          label: `Sign in to ${EMAIL_BRAND_NAME}`,
          url: `${this.frontendUrl}/login`,
        },
        note: options.temporaryPassword
          ? 'For your security, keep this temporary password private and change it after signing in.'
          : 'If you have questions about this assignment, contact your project manager.',
      },
    );
  }

  async sendTaskFlaggedEmail(
    to: string,
    recipientName: string | undefined,
    taskName: string,
  ): Promise<void> {
    await this.sendEmail(to, `An update about your ${EMAIL_BRAND_NAME} task`, {
      preheader: `There is an update to one of your ${EMAIL_BRAND_NAME} task assignments.`,
      greeting: `Hello ${recipientName?.trim() || 'there'},`,
      paragraphs: [
        `Your assignment for “${taskName}” has been flagged by the project team and set to inactive.`,
        `Sign in to ${EMAIL_BRAND_NAME} to review the assignment details or contact your project manager if you need help.`,
      ],
      action: {
        label: `Open ${EMAIL_BRAND_NAME}`,
        url: `${this.frontendUrl}/login`,
      },
    });
  }

  private async sendEmail(
    to: string,
    subject: string,
    content: Parameters<typeof renderEmail>[0],
  ): Promise<void> {
    const message = renderEmail(content);
    try {
      if (this.provider === 'smtp') {
        await this.mailerService!.sendMail({
          from: this.from,
          to,
          subject,
          ...message,
          ...(this.replyTo ? { replyTo: this.replyTo } : {}),
        });
      } else {
        const { data } = await axios.post<{ id?: string }>(
          'https://api.resend.com/emails',
          {
            from: this.from,
            to: [to],
            subject,
            ...message,
            ...(this.replyTo ? { reply_to: this.replyTo } : {}),
          },
          {
            headers: {
              Authorization: `Bearer ${this.resendApiKey}`,
              'Content-Type': 'application/json',
              'User-Agent': 'mahder-api',
            },
            timeout: 20000,
            signal: AbortSignal.timeout(20000),
            maxRedirects: 0,
          },
        );
        if (typeof data?.id !== 'string' || !data.id) {
          throw new Error('Email provider did not confirm acceptance');
        }
      }
    } catch (error) {
      const deliveryError = error as {
        code?: string;
        responseCode?: number;
        response?: { status?: number };
      } | null;
      // Provider errors may contain credentials or message bodies. Log metadata only.
      this.logger.error('Email send request failed', {
        provider: this.provider,
        code: deliveryError?.code,
        statusCode:
          deliveryError?.response?.status ?? deliveryError?.responseCode,
      });
      throw new ServiceUnavailableException(
        'Email delivery is temporarily unavailable. Please try again later or contact support.',
      );
    }
  }
}
