# Exponential Backoff Retry Utility

A reusable exponential backoff helper for retrying asynchronous operations while maintaining deterministic timings and clear configuration defaults.

## Features
- Configurable retry count, delays, and backoff multiplier
- Deterministic delay calculation with max delay capping
- Fully typed TypeScript API
- Comprehensive test suite using `bun test`

## Installation

```sh
bun install
```

## Usage

```typescript
import { retryWithBackoff } from "./src/retry";

const value = await retryWithBackoff(async () => {
  const response = await fetch("https://api.example.com/data");
  if (!response.ok) {
    throw new Error(`Request failed with ${response.status}`);
  }
  return response.json();
}, { maxRetries: 5, initialDelay: 200 });
```

## API

### retryWithBackoff<T>(fn, options?)
Retries `fn` up to `maxRetries + 1` times, waiting between attempts according to exponential backoff rules. Resolves with the first successful result, or rethrows the last error once retries are exhausted.

### RetryOptions
| Option | Type | Default | Description |
| ------ | ---- | ------- | ----------- |
| `maxRetries` | `number` | `3` | Number of retry attempts after the initial call. |
| `initialDelay` | `number` | `100` | Delay in milliseconds before the first retry. |
| `maxDelay` | `number` | `10000` | Maximum delay applied between retries. |
| `multiplier` | `number` | `2` | Factor by which the delay grows after each retry (capped at `maxDelay`). |
| `sleep` | `(ms: number) => Promise<void>` | `setTimeout`-based | Override for the waiting mechanism, useful for tests. |

## Testing

```sh
bun run type-check
bun test
```

The first command ensures the TypeScript configuration remains sound, and the second runs the retry behaviour regression tests.
