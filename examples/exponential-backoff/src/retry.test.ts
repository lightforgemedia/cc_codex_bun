import { describe, expect, test } from "bun:test";
import { retryWithBackoff, RetryContext, RetryScheduler } from "./retry";

const noopScheduler: RetryScheduler = async () => {
  // Intentionally empty to avoid real timeouts during tests.
};

describe("retryWithBackoff", () => {
  test("returns the result when the operation succeeds immediately", async () => {
    const result = await retryWithBackoff(async () => "success");
    expect(result).toBe("success");
  });

  test("retries failing operations until they succeed", async () => {
    let attempts = 0;
    const delays: number[] = [];
    const scheduler: RetryScheduler = async (delay) => {
      delays.push(delay);
    };

    const result = await retryWithBackoff(async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new Error(`attempt ${attempts} failed`);
      }
      return "ok";
    }, { initialDelay: 1, multiplier: 2, maxDelay: 10, scheduler });

    expect(result).toBe("ok");
    expect(attempts).toBe(3);
    expect(delays).toEqual([1, 2]);
  });

  test("throws the last error after exhausting all retries", async () => {
    let attempts = 0;
    const terminalError = new Error("still failing");

    const execution = retryWithBackoff(async () => {
      attempts += 1;
      throw terminalError;
    }, { maxRetries: 2, scheduler: noopScheduler });

    await expect(execution).rejects.toBe(terminalError);
    expect(attempts).toBe(3);
  });

  test("applies exponential backoff and caps delays at the configured maximum", async () => {
    let attempts = 0;
    const observedDelays: number[] = [];
    const contexts: RetryContext[] = [];
    const scheduler: RetryScheduler = async (delay, context) => {
      observedDelays.push(delay);
      contexts.push(context);
    };

    const result = await retryWithBackoff(async () => {
      attempts += 1;
      if (attempts <= 3) {
        throw new Error("transient");
      }
      return "done";
    }, { maxRetries: 5, initialDelay: 100, multiplier: 3, maxDelay: 500, scheduler });

    expect(result).toBe("done");
    expect(attempts).toBe(4);
    expect(observedDelays).toEqual([100, 300, 500]);
    expect(contexts.map((context) => context.attempt)).toEqual([1, 2, 3]);
    expect(contexts.map((context) => context.retriesRemaining)).toEqual([5, 4, 3]);
  });

  test("shouldRetry returning false stops further attempts", async () => {
    let attempts = 0;
    const fatalError = new Error("fatal");

    const execution = retryWithBackoff(async () => {
      attempts += 1;
      throw fatalError;
    }, {
      maxRetries: 5,
      shouldRetry: (error, context) => {
        expect(error).toBe(fatalError);
        expect(context.attempt).toBe(1);
        return false;
      },
      scheduler: async () => {
        throw new Error("scheduler should not run when shouldRetry returns false");
      },
    });

    await expect(execution).rejects.toBe(fatalError);
    expect(attempts).toBe(1);
  });

  test("invokes onRetry before waiting and before the next attempt", async () => {
    let attempts = 0;
    const order: string[] = [];

    const result = await retryWithBackoff(async () => {
      attempts += 1;
      order.push(`attempt-${attempts}`);
      if (attempts === 1) {
        throw new Error("transient");
      }
      return "success";
    }, {
      onRetry: async (_error, context) => {
        order.push(`onRetry-${context.attempt}`);
        await Promise.resolve();
      },
      scheduler: async (_delay, context) => {
        order.push(`scheduler-${context.attempt}`);
      },
    });

    expect(result).toBe("success");
    expect(order).toEqual([
      "attempt-1",
      "onRetry-1",
      "scheduler-1",
      "attempt-2",
    ]);
  });

  test("validates options before invoking the supplied function", async () => {
    let executed = false;

    const execution = retryWithBackoff(async () => {
      executed = true;
      return "irrelevant";
    }, { maxRetries: -1 });

    await expect(execution).rejects.toBeInstanceOf(RangeError);
    expect(executed).toBe(false);
  });
});
