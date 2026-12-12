type LogValue = string | number | boolean | null | undefined | string[];

/** Strips email addresses and Resend keys, which provider errors can quote. */
export function redact(text: string): string {
  return text
    .replace(/[^\s<>"'()]+@[^\s<>"'()]+/g, "[email]")
    .replace(/\bre_[A-Za-z0-9_]+/g, "[key]")
    .slice(0, 500);
}

/** One JSON line per event. Never pass in what the customer typed. */
export function log(
  level: "info" | "warn" | "error",
  event: string,
  details: Record<string, LogValue> = {},
): void {
  console[level](JSON.stringify({ level, event, ...details }));
}
