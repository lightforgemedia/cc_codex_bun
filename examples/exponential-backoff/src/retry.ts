/**
 * Runtime context supplied to retry callbacks.
 */
export interface RetryContext {
  /**
   * One-based counter describing the retry attempt that is about to run.
   */
  readonly attempt: number;
  /**
   * Number of retries that remain (including the attempt described by {@link attempt}).
   */
  readonly retriesRemaining: number;
  /**
   * Delay in milliseconds before the next retry attempt executes.
   */
  readonly delay: number;
}

/**
 * Supported configuration options for {@link retryWithBackoff}.
 */
export interface RetryOptions {
  /**
   * Maximum number of retry attempts that will be scheduled after the initial call.
   * Must be a non-negative integer. Defaults to {@link DEFAULT_RETRY_OPTIONS.maxRetries}.
   */
  readonly maxRetries?: number;
  /**
   * Delay, in milliseconds, applied before the first retry.
   * Defaults to {@link DEFAULT_RETRY_OPTIONS.initialDelay}.
   */
  readonly initialDelay?: number;
  /**
   * Maximum delay, in milliseconds, allowed between retries.
   * Defaults to {@link DEFAULT_RETRY_OPTIONS.maxDelay}.
   */
  readonly maxDelay?: number;
  /**
   * Factor applied to the delay for each subsequent retry.
   * Defaults to {@link DEFAULT_RETRY_OPTIONS.multiplier}.
   */
  readonly multiplier?: number;
  /**
   * Predicate that decides whether the encountered error should trigger another retry.
   * Returning false stops the retry loop and rethrows the error immediately.
   */
  readonly shouldRetry?: (error: unknown, context: RetryContext) => boolean;
  /**
   * Hook invoked before each retry is scheduled. May perform logging or metrics
   * and can be asynchronous.
   */
  readonly onRetry?: (error: unknown, context: RetryContext) => void | Promise<void>;
  /**
   * Custom scheduler used to wait between retries. Useful for testing to avoid real delays.
   */
  readonly scheduler?: RetryScheduler;
}

/**
 * Function signature for retry schedulers.
 */
export type RetryScheduler = (delay: number, context: RetryContext) => Promise<void>;

/**
 * Default retry configuration used by {@link retryWithBackoff}.
 */
export const DEFAULT_RETRY_OPTIONS = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 10_000,
  multiplier: 2,
} as const satisfies Required<Pick<RetryOptions, "maxRetries" | "initialDelay" | "maxDelay" | "multiplier">>;

const defaultScheduler: RetryScheduler = (delay: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, delay);
  });

/**
 * Retries an asynchronous operation using exponential backoff.
 *
 * @typeParam T - Resolved type of the supplied function.
 * @param fn - Function that will be retried until it resolves or retry budget is exhausted.
 * @param options - Optional configuration for delay and retry behaviour.
 * @returns The resolved value from {@link fn}.
 * @throws RangeError - When invalid retry options are provided.
 * @throws unknown - Rethrows the last encountered error when retries are exhausted or suppressed.
 *
 * @example
 * ```ts
 * const result = await retryWithBackoff(
 *   () => fetch("https://api.example.com/data").then((response) => {
 *     if (!response.ok) {
 *       throw new Error("Upstream returned an error");
 *     }
 *     return response.json();
 *   }),
 *   { maxRetries: 5, initialDelay: 250 }
 * );
 * ```
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  if (typeof fn !== "function") {
    throw new TypeError("retryWithBackoff expects a function that returns a Promise.");
  }

  const maxRetries = options.maxRetries ?? DEFAULT_RETRY_OPTIONS.maxRetries;
  const initialDelay = options.initialDelay ?? DEFAULT_RETRY_OPTIONS.initialDelay;
  const maxDelay = options.maxDelay ?? DEFAULT_RETRY_OPTIONS.maxDelay;
  const multiplier = options.multiplier ?? DEFAULT_RETRY_OPTIONS.multiplier;

  validateOptions(maxRetries, initialDelay, maxDelay, multiplier);

  const shouldRetry = options.shouldRetry ?? (() => true);
  const scheduler = options.scheduler ?? defaultScheduler;
  const onRetry = options.onRetry;

  let retryCount = 0;

  while (true) {
    try {
      return await fn();
    } catch (error) {
      if (retryCount >= maxRetries) {
        throw error;
      }

      const delay = computeDelay(initialDelay, multiplier, maxDelay, retryCount);
      const context: RetryContext = {
        attempt: retryCount + 1,
        retriesRemaining: maxRetries - retryCount,
        delay,
      };

      if (!shouldRetry(error, context)) {
        throw error;
      }

      if (onRetry) {
        await onRetry(error, context);
      }

      await scheduler(delay, context);
      retryCount += 1;
    }
  }
}

function computeDelay(initialDelay: number, multiplier: number, maxDelay: number, retryCount: number): number {
  const exponentialDelay = initialDelay * multiplier ** retryCount;
  return Math.min(maxDelay, exponentialDelay);
}

function validateOptions(
  maxRetries: number,
  initialDelay: number,
  maxDelay: number,
  multiplier: number,
): void {
  if (!Number.isInteger(maxRetries) || maxRetries < 0) {
    throw new RangeError("maxRetries must be a non-negative integer.");
  }

  if (!Number.isFinite(initialDelay) || initialDelay < 0) {
    throw new RangeError("initialDelay must be a finite number greater than or equal to 0.");
  }

  if (!Number.isFinite(maxDelay) || maxDelay < 0) {
    throw new RangeError("maxDelay must be a finite number greater than or equal to 0.");
  }

  if (!Number.isFinite(multiplier) || multiplier < 1) {
    throw new RangeError("multiplier must be a finite number greater than or equal to 1.");
  }
}
