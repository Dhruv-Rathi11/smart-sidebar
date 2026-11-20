import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';

function createMockD1() {
  const dailyMetrics = new Map<string, number>();
  const feedbackList: any[] = [];

  return {
    dailyMetrics,
    feedbackList,
    prepare(sql: string) {
      let params: any[] = [];
      return {
        bind(...args: any[]) {
          params = args;
          return this;
        },
        async run() {
          const s = sql.trim().toLowerCase();
          if (s.startsWith('insert into feedback')) {
            const [id, whatWorked, whatBroke, mostUsedWidget, pricingWillingness, email, createdAt] = params;
            feedbackList.push({
              id,
              whatWorked,
              whatBroke,
              mostUsedWidget,
              pricingWillingness,
              email,
              createdAt,
            });
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          return null;
        },
        async all() {
          return { results: [] };
        },
      };
    },
    async batch(statements: any[]) {
      for (const st of statements) {
        if (st.bindParams) {
          if (st.bindParams.length === 3) {
            const [dayBucket, version, count] = st.bindParams;
            const key = `${dayBucket}|${version}|bar_expands`;
            const current = dailyMetrics.get(key) || 0;
            dailyMetrics.set(key, current + count);
          } else if (st.bindParams.length === 4) {
            const [dayBucket, version, metricName, count] = st.bindParams;
            const key = `${dayBucket}|${version}|${metricName}`;
            const current = dailyMetrics.get(key) || 0;
            dailyMetrics.set(key, current + count);
          }
        }
      }
      return [];
    },
  };
}

describe('Anonymous Metrics & Feedback API Routes', () => {
  let mockDb: any;
  let env: any;

  beforeEach(() => {
    const d1Helper = createMockD1();
    mockDb = {
      ...d1Helper,
      prepare(sql: string) {
        let params: any[] = [];
        return {
          sql,
          bindParams: [] as any[],
          bind(...args: any[]) {
            params = args;
            this.bindParams = args;
            return this;
          },
          async run() {
            return d1Helper.prepare(sql).bind(...params).run();
          },
        };
      },
    };

    env = {
      DB: mockDb,
      RL: {
        get: async () => null,
        put: async () => {},
      },
      ALLOWED_ORIGINS: 'https://slimbar.app,https://example.com',
      PUBLIC_WEB_URL: 'https://slimbar.app',
      EXTENSION_ID: 'abcdefghijklmnop1234567890abcdef',
    };
  });

  describe('POST /v1/metrics', () => {
    it('accepts and increments anonymous batched counters', async () => {
      const payload = {
        version: '1.0.0',
        dayBucket: '2026-11-20',
        bar_expands: 12,
        widget_usage: {
          music: 5,
          pomodoro: 3,
        },
      };

      const res = await app.request('/v1/metrics', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'chrome-extension://abcdefghijklmnop1234567890abcdef',
        },
        body: JSON.stringify(payload),
      }, env);

      expect(res.status).toBe(200);
      const data = (await res.json()) as any;
      expect(data).toEqual({ ok: true });

      expect(mockDb.dailyMetrics.get('2026-11-20|1.0.0|bar_expands')).toBe(12);
      expect(mockDb.dailyMetrics.get('2026-11-20|1.0.0|widget:music')).toBe(5);
      expect(mockDb.dailyMetrics.get('2026-11-20|1.0.0|widget:pomodoro')).toBe(3);

      // Increment batch again
      await app.request('/v1/metrics', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'chrome-extension://abcdefghijklmnop1234567890abcdef',
        },
        body: JSON.stringify({
          version: '1.0.0',
          dayBucket: '2026-11-20',
          bar_expands: 8,
          widget_usage: {
            music: 2,
          },
        }),
      }, env);

      expect(mockDb.dailyMetrics.get('2026-11-20|1.0.0|bar_expands')).toBe(20);
      expect(mockDb.dailyMetrics.get('2026-11-20|1.0.0|widget:music')).toBe(7);
    });

    it('rejects invalid payload formats or negative numbers', async () => {
      const res = await app.request('/v1/metrics', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'chrome-extension://abcdefghijklmnop1234567890abcdef',
        },
        body: JSON.stringify({
          version: '1.0.0',
          dayBucket: 'invalid-date',
          bar_expands: -5,
        }),
      }, env);

      expect(res.status).toBe(400);
      const data = (await res.json()) as any;
      expect(data.error).toBe('Invalid metrics payload');
    });
  });

  describe('POST /v1/feedback', () => {
    it('accepts user feedback and records it in database', async () => {
      const feedbackPayload = {
        whatWorked: 'Music hub across YouTube and Spotify is seamless!',
        whatBroke: 'Nothing broke, worked great.',
        mostUsedWidget: 'music',
        pricingWillingness: '$29 lifetime',
        email: 'beta-tester@example.com',
      };

      const res = await app.request('/v1/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://slimbar.app',
        },
        body: JSON.stringify(feedbackPayload),
      }, env);

      expect(res.status).toBe(200);
      const data = (await res.json()) as any;
      expect(data).toEqual({ ok: true });
      expect(mockDb.feedbackList.length).toBe(1);
      expect(mockDb.feedbackList[0].whatWorked).toContain('seamless');
      expect(mockDb.feedbackList[0].email).toBe('beta-tester@example.com');
    });

    it('accepts anonymous feedback without email', async () => {
      const res = await app.request('/v1/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://slimbar.app',
        },
        body: JSON.stringify({
          whatWorked: 'Great Pomodoro timer!',
        }),
      }, env);

      expect(res.status).toBe(200);
      expect(mockDb.feedbackList.length).toBe(1);
      expect(mockDb.feedbackList[0].email).toBeNull();
    });
  });
});
