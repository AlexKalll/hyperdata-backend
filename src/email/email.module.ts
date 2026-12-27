import { Module } from '@nestjs/common';
import { ConditionalModule, ConfigModule, ConfigService } from '@nestjs/config';
import { MailerModule } from '@nestjs-modules/mailer';
import { EmailService } from './email.service';

@Module({
  imports: [
    ConditionalModule.registerWhen(
      MailerModule.forRootAsync({
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (configService: ConfigService) => ({
          transport: {
            service: 'gmail',
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 20000,
            dnsTimeout: 10000,
            auth: {
              user: configService.getOrThrow<string>('EMAIL_USER'),
              pass: configService.getOrThrow<string>('EMAIL_PASS'),
            },
          },
        }),
      }),
      (env) => env.EMAIL_PROVIDER === 'smtp',
    ),
  ],
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
