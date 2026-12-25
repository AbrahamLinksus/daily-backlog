/** The log kept on the phone (docs/CONVENTIONS.md section 5): event names, ids and counts only. */
export interface LogEntry {
  at: number;
  event: string;
  data: Record<string, string | number>;
}

export interface Logger {
  /** Never throws. */
  log(event: string, data?: LogEntry['data']): void;
  /** Oldest first, the last 200 at most. */
  entries(): LogEntry[];
  /** Returns the function that unsubscribes. */
  subscribe(listener: () => void): () => void;
}
