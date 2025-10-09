/**
 * Configuration options for the retry utility.
 */
export interface RetryOptions {
  /**
   * Maximum number of attempts, including the initial call. Defaults to 3.
   */
  maxAttempts?: number;
  /**
   * Delay in milliseconds before the first retry attempt. Defaults to 1000.
   */
  initialDelay?: number;
  /**
   * Maximum delay in milliseconds between retries. Defaults to 30000.
   */
  maxDelay?: number;
}

type InternalRetryOptions = RetryOptions & {
  sleepFn?: (ms: number) => Promise<void>;
  random?: () => number;
};

interface ResolvedRetryOptions {
  maxAttempts: number;
  initialDelay: number;
  maxDelay: number;
  sleepFn: (ms: number) => Promise<void>;
  randomFn: () => number;
}

const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_INITIAL_DELAY = 1000;
const DEFAULT_MAX_DELAY = 30000;
const JITTER_FACTOR = 0.5;

const defaultSleep: ResolvedRetryOptions["sleepFn"] = (ms) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function resolveOptions(options?: InternalRetryOptions): ResolvedRetryOptions {
  const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new Error("maxAttempts must be a positive integer");
  }

  const initialDelay = options?.initialDelay ?? DEFAULT_INITIAL_DELAY;
  if (!isFiniteNumber(initialDelay) || initialDelay < 0) {
    throw new Error(
      "initialDelay must be a finite number greater than or equal to 0",
    );
  }

  const maxDelay = options?.maxDelay ?? DEFAULT_MAX_DELAY;
  if (!isFiniteNumber(maxDelay) || maxDelay < 0) {
    throw new Error(
      "maxDelay must be a finite number greater than or equal to 0",
    );
  }

  const sleepFn =
    typeof options?.sleepFn === "function" ? options.sleepFn : defaultSleep;
  const randomFn =
    typeof options?.random === "function" ? options.random : Math.random;

  return {
    maxAttempts,
    initialDelay,
    maxDelay,
    sleepFn,
    randomFn,
  };
}

function clampRandom(randomValue: number): number {
  if (!isFiniteNumber(randomValue)) {
    return Math.random();
  }

  return clamp(randomValue, 0, 1);
}

/**
 * Computes the wait duration for a retry attempt using exponential backoff with jitter.
 *
 * @param retryNumber - 1-based retry attempt number (1 for the first retry after an initial failure).
 * @param initialDelay - Base delay in milliseconds.
 * @param maxDelay - Upper bound for any computed delay.
 * @param randomFn - Source of randomness that returns a number between 0 and 1.
 * @returns Milliseconds to wait before performing the retry.
 */
export function calculateDelay(
  retryNumber: number,
  initialDelay: number,
  maxDelay: number,
  randomFn: () => number = Math.random,
): number {
  if (!Number.isInteger(retryNumber) || retryNumber < 1) {
    throw new Error("retryNumber must be a positive integer starting at 1");
  }

  if (!isFiniteNumber(initialDelay) || initialDelay < 0) {
    throw new Error(
      "initialDelay must be a finite number greater than or equal to 0",
    );
  }

  if (!isFiniteNumber(maxDelay) || maxDelay < 0) {
    throw new Error(
      "maxDelay must be a finite number greater than or equal to 0",
    );
  }

  const exponentialDelay = Math.min(initialDelay * 2 ** (retryNumber - 1), maxDelay);
  const jitterRange = exponentialDelay * JITTER_FACTOR;
  const randomValue = clampRandom(randomFn());
  const jitterOffset = (randomValue - 0.5) * 2 * jitterRange;
  const jitteredDelay = exponentialDelay + jitterOffset;
  const boundedDelay = clamp(jitteredDelay, 0, maxDelay);

  return Math.round(boundedDelay);
}

/**
 * Retries an asynchronous operation using exponential backoff with jitter.
 *
 * @param fn - Asynchronous function to execute with retry support.
 * @param options - Optional retry configuration.
 * @returns Resolves with the function result or rejects with the last encountered error.
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  if (typeof fn !== "function") {
    throw new Error("retry requires a function returning a Promise");
  }

  const resolved = resolveOptions(options as InternalRetryOptions | undefined);

  let lastError: unknown;

  for (let attempt = 0; attempt < resolved.maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      const isLastAttempt = attempt === resolved.maxAttempts - 1;
      if (isLastAttempt) {
        break;
      }

      const retryNumber = attempt + 1;
      const delay = calculateDelay(
        retryNumber,
        resolved.initialDelay,
        resolved.maxDelay,
        resolved.randomFn,
      );
      await resolved.sleepFn(delay);
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }

  throw new Error(`Retry failed with a non-error rejection: ${String(lastError)}`);
}
