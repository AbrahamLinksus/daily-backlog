/** How long a backup waits for the publish before it. One that hangs must not stop backups. */
export const PUBLISH_WAIT_MS = 30_000;

/** What `work` gives, or `late` if it takes longer than `ms`. The work itself goes on. */
export async function withinLimit<T>(work: Promise<T>, ms: number, late: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(late), ms);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}
