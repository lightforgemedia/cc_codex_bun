# Retry Utility

A TypeScript utility for retrying async operations with exponential backoff.

## Installation

```bash
npm install @adls/retry-utility
```

## Usage

### Basic Retry

```typescript
import { retry } from '@adls/retry-utility';

// Retry a fetch request
const data = await retry(
  async () => fetch('https://api.example.com/data').then(r => r.json()),
  { maxAttempts: 5, initialDelay: 500 }
);
```

### Retry with Result Details

```typescript
import { retryWithResult } from '@adls/retry-utility';

const result = await retryWithResult(
  async () => fetchData(),
  { maxAttempts: 3 }
);

if (result.success) {
  console.log('Success after', result.attempts, 'attempts');
  console.log('Data:', result.result);
} else {
  console.error('Failed after', result.attempts, 'attempts');
  console.error('Error:', result.error);
}
```

### Custom Retry Logic

```typescript
import { retry, type RetryOptions } from '@adls/retry-utility';

const options: RetryOptions = {
  maxAttempts: 5,
  initialDelay: 1000,
  backoffMultiplier: 2,
  maxDelay: 30000,
  shouldRetry: (error) => {
    // Only retry on network errors, not client errors
    return error.message.includes('network') || error.message.includes('timeout');
  }
};

const data = await retry(() => apiCall(), options);
```

## API

### `retry<T>(fn: () => Promise<T>, options?: RetryOptions): Promise<T>`

Retries an async function with exponential backoff.

**Parameters:**
- `fn` - Async function to retry
- `options` - Optional retry configuration

**Returns:** Promise that resolves with the result or rejects with the final error

### `retryWithResult<T>(fn: () => Promise<T>, options?: RetryOptions): Promise<RetryResult<T>>`

Retries an async function and returns detailed result information.

**Parameters:**
- `fn` - Async function to retry
- `options` - Optional retry configuration

**Returns:** Promise that resolves with `RetryResult` containing success/failure details

### `RetryOptions`

```typescript
interface RetryOptions {
  maxAttempts?: number;        // Default: 3
  initialDelay?: number;        // Default: 1000ms
  backoffMultiplier?: number;   // Default: 2
  maxDelay?: number;            // Default: 30000ms
  shouldRetry?: (error: Error) => boolean;  // Default: retry all
}
```

### `RetryResult<T>`

```typescript
interface RetryResult<T> {
  result?: T;       // The successful result, if any
  error?: Error;    // The final error, if all attempts failed
  attempts: number; // Number of attempts made
  success: boolean; // Whether the operation succeeded
}
```

## Development

```bash
# Install dependencies
bun install

# Run tests
bun test

# Type check
bun run type-check
```

## License

MIT
