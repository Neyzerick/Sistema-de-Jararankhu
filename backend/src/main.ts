import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function iniciarAplicacion() {
  const aplicacion = await NestFactory.create(AppModule);

  //'http://10.65.111.53:3000',

  //10.188.229.84
  aplicacion.enableCors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true,
  });

  aplicacion.setGlobalPrefix('api');

  if (process.env.NODE_ENV !== 'production') {
    const configuracionSwagger = new DocumentBuilder()
      .setTitle('API de Jararankhu Anticafé')
      .setDescription('Empieza en Sistema con GET /api. Pulsa «Try it out» y «Execute» para consultar el backend. Las operaciones con candado requieren una sesión válida. Las solicitudes se ejecutan sobre los datos del entorno actual.')
      .setVersion('0.0.1')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', aplicacion, () => SwaggerModule.createDocument(aplicacion, configuracionSwagger), {
      customSiteTitle: 'API de Jararankhu',
      swaggerOptions: { docExpansion: 'none', filter: true, showExtensions: true, validatorUrl: null },
    });
  }

  aplicacion.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const puerto = process.env.PORT ?? 3001;
  await aplicacion.listen(puerto, '0.0.0.0');
  //await app.listen(port);
  console.log(`Backend de Jararankhu Anticafé ejecutándose en: http://localhost:${puerto}/api`);
}

await iniciarAplicacion();
