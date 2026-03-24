import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, from, of } from 'rxjs';
import { mergeMap, tap } from 'rxjs/operators';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  private readonly retentionDays = 14;

  private async cleanupOldIdempotencyRows() {
    const threshold = new Date();
    threshold.setDate(threshold.getDate() - this.retentionDays);

    try {
      await this.prisma.setting.deleteMany({
        where: {
          key: { startsWith: 'idem:' },
          updatedAt: { lt: threshold },
        },
      });
    } catch {
      // Cleanup should not impact request processing.
    }
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      method?: string;
      originalUrl?: string;
      headers?: Record<string, string | undefined>;
    }>();

    const method = (req.method ?? 'GET').toUpperCase();
    const idempotencyKey = req.headers?.['x-idempotency-key'];

    if (method === 'GET' || !idempotencyKey) {
      return next.handle();
    }

    // Execute occasional cleanup to keep idempotency storage bounded.
    if (Math.random() < 0.01) {
      void this.cleanupOldIdempotencyRows();
    }

    const path = (req.originalUrl ?? '').split('?')[0];
    const storageKey = `idem:${method}:${path}:${idempotencyKey}`;

    return from(
      this.prisma.setting.findUnique({
        where: { key: storageKey },
        select: { value: true },
      }),
    ).pipe(
      mergeMap((existing) => {
        if (existing?.value) {
          try {
            const parsed = JSON.parse(existing.value) as unknown;
            return of(parsed);
          } catch {
            // Corrupt cache entry should not block live processing.
          }
        }

        return next.handle().pipe(
          tap(async (payload) => {
            try {
              await this.prisma.setting.upsert({
                where: { key: storageKey },
                update: { value: JSON.stringify(payload) },
                create: { key: storageKey, value: JSON.stringify(payload) },
              });
            } catch {
              // Idempotency persistence should never break the primary request path.
            }
          }),
        );
      }),
    );
  }
}
