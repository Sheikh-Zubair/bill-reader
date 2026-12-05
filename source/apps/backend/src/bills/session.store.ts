import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { BillFacts } from '@bill-reader/contracts';
import { AppError } from '../common/app-error';
import { APP_CONFIG, type AppConfig } from '../config/env';

export type BillSession = {
  id: string;
  createdAt: number;
  expiresAt: number;
  facts: BillFacts;
  threadId: string;
};

/** In-memory sessions with TTL and a size cap (oldest evicted first). Images are never stored. */
@Injectable()
export class SessionStore {
  private readonly sessions = new Map<string, BillSession>();
  now: () => number = Date.now;

  constructor(
    @Inject(APP_CONFIG)
    private readonly config: Pick<AppConfig, 'sessionTtlMs' | 'sessionMax'>,
  ) {}

  newId(): string {
    return randomUUID();
  }

  save(id: string, facts: BillFacts): BillSession {
    this.prune();
    while (this.sessions.size >= this.config.sessionMax) {
      const oldest = this.sessions.keys().next().value as string;
      this.sessions.delete(oldest);
    }
    const createdAt = this.now();
    const session = {
      id,
      createdAt,
      expiresAt: createdAt + this.config.sessionTtlMs,
      facts,
      threadId: randomUUID(),
    };
    this.sessions.set(id, session);
    return session;
  }

  get(id: string): BillSession {
    const session = this.sessions.get(id);
    if (!session || session.expiresAt <= this.now()) {
      this.sessions.delete(id);
      throw new AppError('SESSION_NOT_FOUND');
    }
    return session;
  }

  delete(id: string): void {
    this.sessions.delete(id);
  }

  private prune(): void {
    const now = this.now();
    for (const [id, s] of this.sessions)
      if (s.expiresAt <= now) this.sessions.delete(id);
  }
}
