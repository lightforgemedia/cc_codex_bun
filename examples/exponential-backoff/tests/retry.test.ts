import { describe, test, expect } from "bun:test";
import { retryWithBackoff, RetryOptions } from "../src/retry";

describe("retryWithBackoff", () => {
  test("returns value when fn resolves on first attempt", async () => {
    let calls = 0;
    const result = await retryWithBackoff(async () => {
      calls += 1;
      return "ok";
    });

    expect(result).toBe("ok");
    expect(calls).toBe(1);
  });

  test("retries until success using default configuration", async () => {
    const delays: number[] = [];
    const sleepStub = (ms: number): Promise<void> => {
      delays.push(ms);
      return Promise.resolve();
    };

    let callCount = 0;
    const result = await retryWithBackoff(
      async () => {
        callCount += 1;
        if (callCount <= 3) {
          throw new Error("flaky attempt " + callCount);
        }
        return "success";
      },
      { sleep: sleepStub },
    );

    expect(result).toBe("success");
    expect(callCount).toBe(4);
    expect(delays).toEqual([100, 200, 400]);
  });

  test("throws after exhausting retries and preserves the last error", async () => {
    const sleepStub = (_ms: number): Promise<void> => Promise.resolve();
    const expectedError = new Error("permanent failure");
    let callCount = 0;

    await expect(
      retryWithBackoff(
        async () => {
          callCount += 1;
          throw expectedError;
        },
        { maxRetries: 2, sleep: sleepStub },
      ),
    ).rejects.toBe(expectedError);

    expect(callCount).toBe(3);
  });

  test("applies custom option overrides and caps delay at maxDelay", async () => {
    const delays: number[] = [];
    const options: RetryOptions = {
      maxRetries: 4,
      initialDelay: 50,
      maxDelay: 200,
      multiplier: 3,
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
    };

    let callCount = 0;
    const result = await retryWithBackoff(async () => {
      callCount += 1;
      if (callCount < 4) {
        throw new Error("still failing");
      }
      return "done";
    }, options);

    expect(result).toBe("done");
    expect(callCount).toBe(4);
    expect(delays).toEqual([50, 150, 200]);
  });

  test("does not invoke sleep when the first attempt succeeds", async () => {
    let sleepCalls = 0;

    const result = await retryWithBackoff(
      async () => "instant",
      {
        sleep: async (_ms) => {
          sleepCalls += 1;
        },
      },
    );

    expect(result).toBe("instant");
    expect(sleepCalls).toBe(0);
  });

  test("validates option combinations before executing fn", async () => {
    const executed: string[] = [];

    await expect(
      retryWithBackoff(async () => {
        executed.push("called");
        return "ok";
      }, { initialDelay: 500, maxDelay: 100 }),
    ).rejects.toThrow("maxDelay must be greater than or equal to initialDelay");

    expect(executed).toHaveLength(0);
  });
});
