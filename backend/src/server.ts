import { app } from './app.js';
import { config } from './config/index.js';
import { logger } from './common/logger.js';
import { prisma } from './common/prisma.js';

async function startServer() {
  try {
    await prisma.$connect();
    logger.info('Connected to PostgreSQL database successfully.');

    app.listen(config.port, () => {
      logger.info(`Buildrich Scaffolding API server running on port ${config.port} in ${config.nodeEnv} mode.`);
    });
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

startServer();

