import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly frontendUrl: string;
  private readonly mailFrom: string;
  private readonly resend: Resend | null = null;

  constructor(private readonly configService: ConfigService) {
    this.frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3000';
    this.mailFrom =
      this.configService.get<string>('MAIL_FROM') ||
      'Jararankhu Anticafé <onboarding@resend.dev>';

    const resendApiKey = this.configService.get<string>('RESEND_API_KEY');
    if (resendApiKey) {
      this.resend = new Resend(resendApiKey);
      this.logger.log('✅ Servicio de correo Resend inicializado correctamente.');
    } else {
      this.logger.warn(
        '⚠️ RESEND_API_KEY no encontrada en variables de entorno. Los correos se simularán en los logs locales de desarrollo.',
      );
    }
  }

  /**
   * Helper para enmascarar tokens en logs y evitar fugas de información sensible.
   */
  private maskToken(token: string): string {
    if (!token || token.length < 8) return '[PROTEGIDO]';
    return `${token.substring(0, 4)}...[TOKEN_ENMASCARADO_${token.length}_CHARS]`;
  }

  /**
   * Envía el correo de bienvenida y activación de cuenta con Resend.
   */
  async sendActivationEmail(email: string, username: string, token: string) {
    const activationLink = `${this.frontendUrl}/activate-account?token=${token}`;
    const maskedLink = `${this.frontendUrl}/activate-account?token=${this.maskToken(token)}`;

    this.logger.log('====================================================');
    this.logger.log(`📧 [EMAIL DE ACTIVACIÓN] Destinatario: ${email}`);
    this.logger.log(`👤 Usuario: @${username}`);
    this.logger.log(`🔗 Enlace de activación: ${maskedLink}`);
    this.logger.log('====================================================');

    if (!this.resend) {
      // Modo desarrollo / simulación sin API Key
      return true;
    }

    try {
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Activa tu cuenta - Jararankhu Anticafé</title>
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #1C2627; margin: 0; padding: 30px 15px;">
          <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 580px; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.25);">
            <!-- Header con gradiente -->
            <tr>
              <td style="background: linear-gradient(135deg, #086CA2 0%, #C659A2 55%, #FDD263 100%); padding: 35px 30px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">Jararankhu Anticafé</h1>
                <p style="color: rgba(255,255,255,0.9); margin: 6px 0 0 0; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 2px;">Sistema de Gestión</p>
              </td>
            </tr>

            <!-- Contenido -->
            <tr>
              <td style="padding: 40px 35px;">
                <h2 style="color: #1C2627; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 16px;">¡Bienvenido al equipo, @${username}!</h2>
                <p style="color: #4b5563; font-size: 15px; line-height: 1.6; margin: 0 0 24px 0;">
                  Se ha creado una cuenta para ti en el sistema de gestión de <strong>Jararankhu Anticafé</strong>. Para comenzar a utilizarla, necesitas activar tu cuenta y establecer tu contraseña personal.
                </p>

                <div style="text-align: center; margin: 35px 0;">
                  <a href="${activationLink}" style="background: linear-gradient(135deg, #C659A2 0%, #FA924B 100%); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 12px; font-size: 15px; font-weight: 700; display: inline-block; box-shadow: 0 4px 15px rgba(198, 89, 162, 0.35);">
                    Activar mi cuenta y crear contraseña →
                  </a>
                </div>

                <div style="background-color: #fdf2f8; border-left: 4px solid #C659A2; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
                  <p style="color: #831843; font-size: 13px; margin: 0; line-height: 1.5;">
                    ⏱️ <strong>Importante:</strong> Por motivos de seguridad, este enlace de activación expirará en <strong>48 horas</strong>.
                  </p>
                </div>

                <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin: 0 0 10px 0;">
                  Si el botón no funciona, copia y pega este enlace en tu navegador:
                </p>
                <p style="color: #086CA2; font-size: 12px; word-break: break-all; margin: 0 0 20px 0;">
                  ${activationLink}
                </p>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color: #f9fafb; padding: 20px 35px; border-top: 1px solid #e5e7eb; text-align: center;">
                <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                  Este es un mensaje automático generado por el Sistema de Gestión de Jararankhu Anticafé.<br>
                  Si no reconoces esta acción, puedes ignorar este correo con total tranquilidad.
                </p>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `;

      const { data, error } = await this.resend.emails.send({
        from: this.mailFrom,
        to: [email],
        subject: 'Activa tu cuenta en Jararankhu Anticafé',
        html: htmlContent,
      });

      if (error) {
        this.logger.error(`Error al enviar correo con Resend: ${error.message}`);
        return false;
      }

      this.logger.log(`✅ Correo de activación entregado a Resend con ID: ${data?.id}`);
      return true;
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Excepción inesperada al enviar correo: ${errorMsg}`);
      return false;
    }
  }

  /**
   * Envía el correo de recuperación de contraseña con Resend.
   */
  async sendPasswordResetEmail(email: string, username: string, token: string) {
    const resetLink = `${this.frontendUrl}/reset-password?token=${token}`;
    const maskedLink = `${this.frontendUrl}/reset-password?token=${this.maskToken(token)}`;

    this.logger.log('====================================================');
    this.logger.log(`📧 [EMAIL RECUPERACIÓN DE CONTRASEÑA] Destinatario: ${email}`);
    this.logger.log(`👤 Usuario: @${username}`);
    this.logger.log(`🔗 Enlace de recuperación: ${maskedLink}`);
    this.logger.log('====================================================');

    if (!this.resend) {
      // Modo desarrollo / simulación sin API Key
      return true;
    }

    try {
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Restablecer contraseña - Jararankhu Anticafé</title>
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #1C2627; margin: 0; padding: 30px 15px;">
          <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 580px; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.25);">
            <!-- Header con gradiente -->
            <tr>
              <td style="background: linear-gradient(135deg, #086CA2 0%, #C659A2 55%, #FDD263 100%); padding: 35px 30px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">Jararankhu Anticafé</h1>
                <p style="color: rgba(255,255,255,0.9); margin: 6px 0 0 0; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 2px;">Recuperación de Acceso</p>
              </td>
            </tr>

            <!-- Contenido -->
            <tr>
              <td style="padding: 40px 35px;">
                <h2 style="color: #1C2627; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 16px;">Hola, @${username}</h2>
                <p style="color: #4b5563; font-size: 15px; line-height: 1.6; margin: 0 0 24px 0;">
                  Recibimos una solicitud para restablecer la contraseña de tu cuenta en el sistema de gestión. Haz clic en el siguiente botón para definir una nueva contraseña:
                </p>

                <div style="text-align: center; margin: 35px 0;">
                  <a href="${resetLink}" style="background: linear-gradient(135deg, #086CA2 0%, #C659A2 100%); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 12px; font-size: 15px; font-weight: 700; display: inline-block; box-shadow: 0 4px 15px rgba(8, 108, 162, 0.35);">
                    Restablecer mi contraseña →
                  </a>
                </div>

                <div style="background-color: #eff6ff; border-left: 4px solid #086CA2; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
                  <p style="color: #1e3a8a; font-size: 13px; margin: 0; line-height: 1.5;">
                    ⏱️ <strong>Seguridad:</strong> Este enlace de recuperación expirará en <strong>2 horas</strong>. Al completarlo, cualquier sesión anterior quedará invalidada.
                  </p>
                </div>

                <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin: 0 0 10px 0;">
                  Si el botón no funciona, copia y pega este enlace en tu navegador:
                </p>
                <p style="color: #086CA2; font-size: 12px; word-break: break-all; margin: 0 0 20px 0;">
                  ${resetLink}
                </p>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color: #f9fafb; padding: 20px 35px; border-top: 1px solid #e5e7eb; text-align: center;">
                <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                  Si tú no solicitaste este cambio, puedes ignorar este mensaje; tu contraseña actual continuará siendo segura.<br>
                  Jararankhu Anticafé © Todos los derechos reservados.
                </p>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `;

      const { data, error } = await this.resend.emails.send({
        from: this.mailFrom,
        to: [email],
        subject: 'Restablecer contraseña - Jararankhu Anticafé',
        html: htmlContent,
      });

      if (error) {
        this.logger.error(`Error al enviar correo con Resend: ${error.message}`);
        return false;
      }

      this.logger.log(`✅ Correo de recuperación entregado a Resend con ID: ${data?.id}`);
      return true;
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Excepción inesperada al enviar correo: ${errorMsg}`);
      return false;
    }
  }
}

