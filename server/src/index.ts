import { app } from './app.js';
import { pool } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { startBackgroundExpiryJob, stopBackgroundExpiryJob } from './services/bookingEngine.js';
import { logError, logInfo } from './logger.js';

const PORT = Number(process.env.PORT) || 5000;

async function bootstrap() {
  try {
    await runMigrations();

    startBackgroundExpiryJob(60000);

    const server = app.listen(PORT, () => {
      logInfo('api_started', { port: PORT });
    });

    const shutdown = async () => {
      logInfo('api_shutdown_started');
      stopBackgroundExpiryJob();
      server.close(() => {
        pool.end(() => {
          logInfo('database_pool_closed');
          process.exit(0);
        });
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    logError('api_initialization_failed', err);
    process.exit(1);
  }
}

bootstrap();
