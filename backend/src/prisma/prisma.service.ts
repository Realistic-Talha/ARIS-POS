import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super();
  }

  async onModuleInit() {
    const STARTUP_CONNECT_TIMEOUT_MS = 8000;

    const connectAttempt = this.$connect()
      .then(() => {
        console.log('[Prisma] Database connection established.');
      })
      .catch((error) => {
        // Keep the API process alive so Electron can start and show actionable errors in feature flows.
        // Prisma will still throw on DB-backed requests until connectivity is restored.
        console.error('[Prisma] Initial database connection failed. The app will continue running.');
        console.error(error);
      });

    await Promise.race([
      connectAttempt,
      new Promise<void>((resolve) => {
        setTimeout(() => {
          console.warn(
            `[Prisma] Initial connection still pending after ${STARTUP_CONNECT_TIMEOUT_MS}ms. Continuing startup and retrying in background.`,
          );
          resolve();
        }, STARTUP_CONNECT_TIMEOUT_MS);
      }),
    ]);
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
