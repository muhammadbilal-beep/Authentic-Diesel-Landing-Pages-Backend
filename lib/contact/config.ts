import { z } from "zod";

// Read on every request rather than at import time, so a missing variable is a
// logged error on that request and never a crash at startup.

const RECIPIENT_VARIABLES = ["FIRST_EMAIL", "SECOND_EMAIL"] as const;

export interface Recipient {
  /** Used in logs in place of the address. */
  variable: (typeof RECIPIENT_VARIABLES)[number];
  address: string;
}

export interface MailConfig {
  apiKey: string;
  from: string;
  recipients: Recipient[];
}

export type MailConfigResult =
  /** `problems` lists any recipient that was left out. */
  | { ok: true; config: MailConfig; problems: string[] }
  | { ok: false; problems: string[] };

const isEmail = (value: string) => z.email().safeParse(value).success;

/** One usable recipient is enough. The API key and sender are always needed. */
export function getMailConfig(): MailConfigResult {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.FROM_EMAIL?.trim();
  const recipients: Recipient[] = [];
  const problems: string[] = [];

  for (const variable of RECIPIENT_VARIABLES) {
    const address = process.env[variable]?.trim();
    if (!address) problems.push(`${variable} is missing`);
    else if (!isEmail(address)) problems.push(`${variable} is not a valid email address`);
    else recipients.push({ variable, address });
  }

  if (!apiKey) problems.push("RESEND_API_KEY is missing");
  if (!from) problems.push("FROM_EMAIL is missing");

  if (!apiKey || !from || recipients.length === 0) return { ok: false, problems };
  return { ok: true, config: { apiKey, from, recipients }, problems };
}

export function getAllowedOrigins(): string[] {
  return (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);
}

function positiveInteger(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function getRateLimitConfig() {
  return {
    max: positiveInteger("RATE_LIMIT_MAX", 10),
    windowMs: positiveInteger("RATE_LIMIT_WINDOW_SECONDS", 600) * 1000,
    trustedProxies: positiveInteger("TRUSTED_PROXY_COUNT", 1),
  };
}
