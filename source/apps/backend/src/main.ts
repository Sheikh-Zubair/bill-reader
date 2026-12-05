import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { loadDotEnv } from './config/dotenv';
import { APP_CONFIG, type AppConfig } from './config/env';
import { AppModule } from './app/app.module';
import { ErrorFilter } from './common/error.filter';

loadDotEnv();

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['log', 'warn', 'error'],
    bodyParser: false,
  });
  const config = app.get<AppConfig>(APP_CONFIG);
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.disable('x-powered-by');
  app.enableCors({ origin: config.corsOrigins });
  app.useBodyParser('json', { limit: '100kb' });
  app.useGlobalFilters(new ErrorFilter());
  app.enableShutdownHooks();
  await app.listen(config.port);
  // Set when Nx waits for this server to be ready
  if (process.env['NX_READY_SIGNAL_SOCKET']) {
    try {
      // Function keeps TypeScript and bundlers from rewriting or bundling the import
      const load = new Function('s', 'return import(s)') as (
        s: string,
      ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
      (await load('@nx/js/ready-signal')).emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js isn't installed
    }
  }
  const ai = config.aiConfigured
    ? `${config.aiMode === 'fake' ? 'fake' : config.provider} AI`
    : 'AI NOT CONFIGURED';
  Logger.log(`API on http://localhost:${config.port}/api (${ai})`, 'Bootstrap');
}

const [command] = process.argv.slice(2);
if (command === 'generate' || command === 'eval') {
  import('./cli').then(async ({ runCli }) => {
    process.exitCode = await runCli(command, process.argv.slice(3));
  });
} else {
  bootstrap();
}
