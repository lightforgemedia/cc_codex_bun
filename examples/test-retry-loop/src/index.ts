// This file has a TypeScript error that should trigger a retry
export function greet(name: string): string {
  // Error: 'x' is not defined
  return `Hello, ${name}! ${x}`;
}
