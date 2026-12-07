import { app } from './app.js';
import { config } from './config/index.js';
import { logger } from './common/logger.js';
import { prisma } from './common/prisma.js';
import { initializeBackgroundQueues, shutdownQueues } from './common/queue.js';

async function startServer() {
  try {
    if (config.jwtSecretIsInsecure) {
      logger.warn(
        'SECURITY: JWT_SECRET is missing, too short, or a default value published in the repository. ' +
          'Anyone with the repo can forge login tokens. Set a long random JWT_SECRET (and put the old value in ' +
          'JWT_PREVIOUS_SECRETS so existing sessions keep working until they expire).'
      );
    }
    if (config.corsOrigins.includes('*')) {
      logger.warn('SECURITY: CORS_ORIGIN="*" allows every website to call this API.');
    }

    await prisma.$connect();
    logger.info('Connected to PostgreSQL database successfully.');

    // Initialize background job queue (Redis + BullMQ)
    await initializeBackgroundQueues();

    const server = app.listen(config.port, () => {
      logger.info(`Buildrich Scaffolding API server running on port ${config.port} in ${config.nodeEnv} mode.`);
    });

    const gracefulShutdown = async (signal: string) => {
      logger.info(`${signal} received — initiating graceful server shutdown...`);
      server.close(async () => {
        await shutdownQueues();
        await prisma.$disconnect();
        logger.info('Server and background services shut down cleanly.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

startServer();

