import { Queue, Worker, Job } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from '../config/index.js';
import { logger } from './logger.js';
import { BillingService, BillingRunOptions } from '../modules/billing/billing.service.js';

let redisConnection: Redis | null = null;
let billingQueue: Queue | null = null;
let billingWorker: Worker | null = null;
let isRedisAvailable = false;

// Initialize Redis connection safely
export function getRedisConnection(): Redis | null {
  if (redisConnection) return redisConnection;

  try {
    const redis = new Redis(config.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      retryStrategy: (times) => {
        if (times > 3) {
          isRedisAvailable = false;
          return null; // Stop retrying in dev/local environments where Redis is optional
        }
        return Math.min(times * 500, 2000);
      },
      lazyConnect: true,
    });

    redis.on('connect', () => {
      isRedisAvailable = true;
      logger.info('Connected to Redis server for background job queues.');
    });

    redis.on('error', (err) => {
      isRedisAvailable = false;
      logger.warn({ msg: err.message }, 'Redis connection warning — background queues operating in resilient fallback mode');
    });

    redisConnection = redis;
    return redisConnection;
  } catch (error: any) {
    logger.warn({ msg: error.message }, 'Failed to initialize Redis connection');
    isRedisAvailable = false;
    return null;
  }
}

// Initialize BullMQ Queues and Workers
export async function initializeBackgroundQueues(): Promise<void> {
  const connection = getRedisConnection();
  if (!connection) return;

  try {
    await connection.connect().catch(() => {});
    if (!isRedisAvailable) return;

    // Billing Queue with retry configuration
    billingQueue = new Queue('billing-queue', {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 100,
        removeOnFail: 500,
      },
    });

    // Billing Worker
    billingWorker = new Worker(
      'billing-queue',
      async (job: Job<BillingRunOptions>) => {
        logger.info({ jobId: job.id, options: job.data }, 'Processing monthly billing job via BullMQ');
        const result = await BillingService.runMonthlyBilling(job.data);
        return result;
      },
      {
        connection,
        concurrency: 1, // Strict single-threaded concurrency to avoid race conditions
      }
    );

    billingWorker.on('completed', (job) => {
      logger.info({ jobId: job.id }, 'Billing background job completed successfully');
    });

    billingWorker.on('failed', (job, err) => {
      logger.error({ jobId: job?.id, error: err.message }, 'Billing background job failed');
    });

    logger.info('BullMQ billing-queue and workers initialized.');
  } catch (err: any) {
    logger.warn({ msg: err.message }, 'BullMQ initialization skipped — background jobs will run in synchronous fallback mode');
  }
}

// Enqueue or execute billing job idempotently
export async function dispatchBillingJob(options: BillingRunOptions): Promise<{
  mode: 'QUEUE' | 'SYNCHRONOUS';
  jobId?: string;
  result?: any;
}> {
  const connection = getRedisConnection();

  // If BullMQ & Redis are available, enqueue asynchronously with deduplication
  if (isRedisAvailable && billingQueue) {
    const deduplicationId = `billing-${options.companyId}-${options.year}-${options.month}${options.dealId ? `-${options.dealId}` : ''}`;
    const job = await billingQueue.add('run-monthly-billing', options, {
      jobId: deduplicationId,
    });
    return { mode: 'QUEUE', jobId: job.id };
  }

  // Resilient Fallback: Run directly against PostgreSQL without data corruption
  logger.info('Redis unavailable — executing billing job directly in synchronous resilient mode');
  const result = await BillingService.runMonthlyBilling(options);
  return { mode: 'SYNCHRONOUS', result };
}

// Graceful shutdown
export async function shutdownQueues(): Promise<void> {
  if (billingWorker) {
    await billingWorker.close();
  }
  if (billingQueue) {
    await billingQueue.close();
  }
  if (redisConnection) {
    await redisConnection.quit().catch(() => {});
  }
  logger.info('Background queues shut down gracefully.');
}

