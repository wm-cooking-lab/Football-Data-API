import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ClubModule } from './club.module';

async function bootstrap() {
  const app = await NestFactory.create(ClubModule);

  const config = new DocumentBuilder()
    .setTitle('Football Data API')
    .setDescription('Football clubs, players and favorites')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
