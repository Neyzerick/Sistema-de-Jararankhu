import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  //'http://10.65.111.53:3000',

  //10.188.229.84
  app.enableCors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true,
  });

  app.setGlobalPrefix('api');

  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('API de Jararankhu Anticafé')
      .setDescription('Empieza en Sistema con GET /api. Pulsa «Try it out» y «Execute» para consultar el backend. Las operaciones con candado requieren una sesión válida. Las solicitudes se ejecutan sobre los datos del entorno actual.')
      .setVersion('0.0.1')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config), {
      customSiteTitle: 'API de Jararankhu',
      swaggerOptions: { docExpansion: 'none', filter: true, showExtensions: true, validatorUrl: null },
    });
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const port = process.env.PORT ?? 3001;
  await app.listen(port, '0.0.0.0');
  //await app.listen(port);
  console.log(`Backend de Jararankhu Anticafé ejecutándose en: http://localhost:${port}/api`);
}

await bootstrap();
