/** An error's code, else its name: safe to log, unlike its message. */
export function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown';
  return 'code' in error && typeof error.code === 'string' && error.code !== ''
    ? error.code
    : error.name;
}
