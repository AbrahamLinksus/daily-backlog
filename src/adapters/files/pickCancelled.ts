/** Whether a picker of expo-file-system failed only because the owner closed it. */

/** The library's code is made from a class name, which `consumer-rules.pro` keeps from R8. */
export const isCancelled = (error: unknown): boolean =>
  error instanceof Error &&
  (('code' in error && error.code === 'ERR_PICKER_CANCELLED') ||
    error.message.includes('file picker was cancelled'));
