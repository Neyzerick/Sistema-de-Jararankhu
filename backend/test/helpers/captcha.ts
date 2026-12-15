import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AppModule } from '../../src/app.module.js';
import { LoginCaptchaService } from '../../src/auth/login-captcha.service.js';

export const captchaToken = 'captcha-de-la-prueba';

// Las suites de operación siguen pasando por el login HTTP, con un verificador
// fijo para centrar las pruebas en los flujos de operación.
export function crearModuloConCaptchaDePrueba() {
  return Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LoginCaptchaService)
    .useValue({
      verificarReto(token: string) {
        if (token !== captchaToken) throw new BadRequestException();
      },
    })
    .compile();
}
