import { app } from './app.js';
import { pool } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { startBackgroundExpiryJob, stopBackgroundExpiryJob } from './services/bookingEngine.js';

const PORT = Number(process.env.PORT) || 5000;

async function bootstrap() {
  try {
    // Run pending database migrations
    await runMigrations();

    // Start background cleaner job (every 60s)
    startBackgroundExpiryJob(60000);

    const server = app.listen(PORT, () => {
      console.log(`🚀 Daymark API running on port ${PORT}`);
    });

    // Graceful shutdown handling
    const shutdown = async () => {
      console.log('Shutting down Daymark API...');
      stopBackgroundExpiryJob();
      server.close(() => {
        pool.end(() => {
          console.log('Database pool closed. Exiting process.');
          process.exit(0);
        });
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    console.error('Fatal initialization error:', err);
    process.exit(1);
  }
}

bootstrap();
