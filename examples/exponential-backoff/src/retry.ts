/**
 * Options that control how {@link retryWithBackoff} performs retries.
 */
export interface RetryOptions {
  /**
   * Maximum number of retry attempts after the initial call.
   * Defaults to 3 (total attempts = maxRetries + 1).
   */
  maxRetries?: number;
  /**
   * Delay in milliseconds before the first retry attempt.
   * Must be a positive number. Defaults to 100.
   */
  initialDelay?: number;
  /**
   * Maximum delay between retries in milliseconds.
   * Must be >= initialDelay. Defaults to 10000.
   */
  maxDelay?: number;
  /**
   * Multiplier applied to the delay after every failed attempt.
   * Must be > 0. Defaults to 2.
   */
  multiplier?: number;
  /**
   * Custom sleep implementation, primarily for testing.
   * Defaults to a setTimeout-based implementation.
   */
  sleep?: (ms: number) => Promise<void>;
}

interface ResolvedRetryOptions {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  multiplier: number;
  sleep: (ms: number) => Promise<void>;
}

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_INITIAL_DELAY = 100;
const DEFAULT_MAX_DELAY = 10_000;
const DEFAULT_MULTIPLIER = 2;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const validateOptions = (options: ResolvedRetryOptions): void => {
  if (!Number.isInteger(options.maxRetries) || options.maxRetries < 0) {
    throw new Error("retryWithBackoff: maxRetries must be a non-negative integer.");
  }

  if (!Number.isFinite(options.initialDelay) || options.initialDelay <= 0) {
    throw new Error("retryWithBackoff: initialDelay must be a positive number.");
  }

  if (!Number.isFinite(options.maxDelay) || options.maxDelay <= 0) {
    throw new Error("retryWithBackoff: maxDelay must be a positive number.");
  }

  if (options.initialDelay > options.maxDelay) {
    throw new Error("retryWithBackoff: maxDelay must be greater than or equal to initialDelay.");
  }

  if (!Number.isFinite(options.multiplier) || options.multiplier <= 0) {
    throw new Error("retryWithBackoff: multiplier must be a positive number.");
  }

  if (typeof options.sleep !== "function") {
    throw new Error("retryWithBackoff: sleep must be a function.");
  }
};

const resolveOptions = (options?: RetryOptions): ResolvedRetryOptions => {
  const resolved: ResolvedRetryOptions = {
    maxRetries: options?.maxRetries ?? DEFAULT_MAX_RETRIES,
    initialDelay: options?.initialDelay ?? DEFAULT_INITIAL_DELAY,
    maxDelay: options?.maxDelay ?? DEFAULT_MAX_DELAY,
    multiplier: options?.multiplier ?? DEFAULT_MULTIPLIER,
    sleep: options?.sleep ?? defaultSleep,
  };

  validateOptions(resolved);

  return resolved;
};

/**
 * Retries an asynchronous function using exponential backoff.
 *
 * @param fn The asynchronous function to execute. The function is re-invoked on failure.
 * @param options Optional configuration controlling retry behaviour.
 * @returns The resolved value of {@link fn} if it eventually succeeds.
 * @throws The last error thrown by {@link fn} after exhausting all retries.
 */
export const retryWithBackoff = async <T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> => {
  if (typeof fn !== "function") {
    throw new TypeError("retryWithBackoff: fn must be a function that returns a Promise.");
  }

  const config = resolveOptions(options);

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === config.maxRetries) {
        throw error;
      }

      const delay = Math.min(
        config.initialDelay * Math.pow(config.multiplier, attempt),
        config.maxDelay,
      );

      await config.sleep(delay);
    }
  }

  throw new Error("retryWithBackoff: unreachable state encountered.");
};
