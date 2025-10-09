# Exponential Backoff Retry Utility

This example package provides a reusable `retryWithBackoff` helper for wrapping unreliable asynchronous operations. It ships with strict TypeScript typings, comprehensive tests, and documentation suitable for production use.

## Installation

Inside the `examples/exponential-backoff` directory:

```
bun install
```

## Usage

```ts
import { retryWithBackoff } from "./src/retry";

const payload = await retryWithBackoff(async () => {
  const response = await fetch("https://api.example.com/data");
  if (!response.ok) {
    throw new Error(`Unexpected response: ${response.status}`);
  }
  return response.json();
}, {
  maxRetries: 5,
  initialDelay: 200,
  maxDelay: 5_000,
  multiplier: 2,
});
```

### Handling selective retries

Provide a `shouldRetry` predicate to stop retrying for known fatal errors:

```ts
import { retryWithBackoff, RetryContext } from "./src/retry";

await retryWithBackoff(doSomethingAsync, {
  shouldRetry: (error, context: RetryContext) => {
    if (error instanceof AuthorizationError) {
      return false;
    }
    console.warn(`Retry #${context.attempt} failed. Waiting ${context.delay}ms.`);
    return true;
  },
});
```

### Instrumentation

Use the `onRetry` hook to emit metrics and `scheduler` to plug in a custom wait strategy (or to stub delays in tests):

```ts
await retryWithBackoff(sendMessage, {
  onRetry: async (error, context) => {
    await metrics.increment("message_retry", {
      attempt: context.attempt,
      message: (error as Error).message,
    });
  },
  scheduler: async (delay) => {
    await jobQueue.enqueue("sleep", { delay });
  },
});
```

## API

- `retryWithBackoff<T>(fn, options?)`: Invokes `fn` immediately and retries with exponential backoff when it rejects. Returns the resolved value from `fn` or rethrows the last error.
- `RetryOptions`: Configuration object supporting the following fields:
  - `maxRetries` (default `3`): Number of retry attempts after the initial call.
  - `initialDelay` (default `100`): Delay in milliseconds before the first retry.
  - `maxDelay` (default `10000`): Maximum delay allowed between retries.
  - `multiplier` (default `2`): Factor applied to the delay on each retry.
  - `shouldRetry(error, context)`: Predicate that can veto further retries.
  - `onRetry(error, context)`: Hook executed before waiting for the next attempt.
  - `scheduler(delay, context)`: Custom wait handler (defaults to `setTimeout`).
- `RetryContext`: Structure describing retry metadata (`attempt`, `retriesRemaining`, `delay`).
- `DEFAULT_RETRY_OPTIONS`: Exported constants for the default configuration.

## Running Tests

```
bun run test
```

## Type Checking

```
bun run type-check
```

## Notes

The `scheduler` option is especially handy in environments where you do not want to block the event loop or during unit testing when you prefer to bypass real timeouts. All defaults are deterministic and can be imported from `DEFAULT_RETRY_OPTIONS` for reuse across services.
