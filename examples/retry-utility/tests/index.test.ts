import { describe, test, expect } from "bun:test";
import { retry, calculateDelay, RetryOptions } from "../src/index";

type RetryTestOptions = RetryOptions & {
  random: () => number;
  sleepFn: (ms: number) => Promise<void>;
};

describe("retry", () => {
  test("resolves on first attempt without retries", async () => {
    let callCount = 0;
    const result = await retry(async () => {
      callCount += 1;
      return "success";
    });

    expect(result).toBe("success");
    expect(callCount).toBe(1);
  });

  test("retries until success using exponential backoff", async () => {
    let callCount = 0;
    const delays: number[] = [];
    const options: RetryTestOptions = {
      maxAttempts: 5,
      initialDelay: 100,
      maxDelay: 1000,
      random: () => 0.5,
      sleepFn: async (ms) => {
        delays.push(ms);
      },
    };

    const result = await retry(async () => {
      callCount += 1;
      if (callCount < 3) {
        throw new Error(`attempt ${callCount}`);
      }
      return "done";
    }, options);

    expect(result).toBe("done");
    expect(callCount).toBe(3);
    expect(delays).toEqual([100, 200]);
  });

  test("applies jitter when scheduling retries", async () => {
    let callCount = 0;
    const delays: number[] = [];
    const randomValues: number[] = [0, 1];
    const options: RetryTestOptions = {
      maxAttempts: 4,
      initialDelay: 100,
      maxDelay: 1000,
      random: () => {
        const value = randomValues.shift();
        return value ?? 0.5;
      },
      sleepFn: async (ms) => {
        delays.push(ms);
      },
    };

    const result = await retry(async () => {
      callCount += 1;
      if (callCount < 3) {
        throw new Error("retry me");
      }
      return "done";
    }, options);

    expect(result).toBe("done");
    expect(delays[0]).toBe(50);
    expect(delays[1]).toBe(300);
    expect(delays.length).toBe(2);
  });

  test("throws last error after exhausting attempts", async () => {
    let callCount = 0;
    const delays: number[] = [];
    const finalError = new Error("final failure");
    const errors = [new Error("fail 1"), new Error("fail 2"), finalError];
    const options: RetryTestOptions = {
      maxAttempts: 3,
      initialDelay: 10,
      maxDelay: 50,
      random: () => 0.5,
      sleepFn: async (ms) => {
        delays.push(ms);
      },
    };

    await expect(
      retry(async () => {
        const currentError = errors[callCount] ?? finalError;
        callCount += 1;
        throw currentError;
      }, options),
    ).rejects.toBe(finalError);

    expect(callCount).toBe(3);
    expect(delays).toEqual([10, 20]);
  });

  test("validates maxAttempts positive integer", async () => {
    let invoked = false;

    await expect(
      retry(async () => {
        invoked = true;
        return "noop";
      }, { maxAttempts: 0 }),
    ).rejects.toThrow("maxAttempts must be a positive integer");

    expect(invoked).toBe(false);
  });

  test("validates initialDelay non-negative", async () => {
    let invoked = false;

    await expect(
      retry(async () => {
        invoked = true;
        return "noop";
      }, { initialDelay: -1 }),
    ).rejects.toThrow(
      "initialDelay must be a finite number greater than or equal to 0",
    );

    expect(invoked).toBe(false);
  });

  test("validates maxDelay non-negative", async () => {
    let invoked = false;

    await expect(
      retry(async () => {
        invoked = true;
        return "noop";
      }, { maxDelay: -5 }),
    ).rejects.toThrow(
      "maxDelay must be a finite number greater than or equal to 0",
    );

    expect(invoked).toBe(false);
  });

  test("supports zero delays without waiting", async () => {
    let callCount = 0;
    const delays: number[] = [];
    const options: RetryTestOptions = {
      maxAttempts: 3,
      initialDelay: 0,
      maxDelay: 0,
      random: () => 0.5,
      sleepFn: async (ms) => {
        delays.push(ms);
      },
    };

    const result = await retry(async () => {
      callCount += 1;
      if (callCount < 2) {
        throw new Error("fail once");
      }
      return "success";
    }, options);

    expect(result).toBe("success");
    expect(delays).toEqual([0]);
    expect(callCount).toBe(2);
  });
});

describe("calculateDelay", () => {
  test("matches exponential growth up to max delay", () => {
    const random = () => 0.5;
    const first = calculateDelay(1, 100, 500, random);
    const second = calculateDelay(2, 100, 500, random);
    const third = calculateDelay(3, 100, 500, random);

    expect(first).toBe(100);
    expect(second).toBe(200);
    expect(third).toBe(400);
  });

  test("clamps delay at maximum threshold", () => {
    const random = () => 0.5;
    const second = calculateDelay(2, 400, 500, random);
    const third = calculateDelay(3, 400, 500, random);

    expect(second).toBe(500);
    expect(third).toBe(500);
  });

  test("applies jitter within expected bounds", () => {
    const base = calculateDelay(1, 1000, 5000, () => 0.5);
    const low = calculateDelay(1, 1000, 5000, () => 0);
    const high = calculateDelay(1, 1000, 5000, () => 1);

    expect(base).toBe(1000);
    expect(low).toBeGreaterThanOrEqual(500);
    expect(low).toBeLessThanOrEqual(base);
    expect(high).toBeGreaterThanOrEqual(base);
    expect(high).toBeLessThanOrEqual(1500);
    expect(high - low).toBeGreaterThan(0);
  });

  test("rejects invalid retry numbers", () => {
    expect(() => calculateDelay(0, 100, 1000)).toThrow(
      "retryNumber must be a positive integer starting at 1",
    );
  });
});
