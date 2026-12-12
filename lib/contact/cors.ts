import { getAllowedOrigins } from "./config";

/** Returns the request's origin when it is on the ALLOWED_ORIGINS list. */
export function getAllowedOrigin(request: Request): string | null {
  const origin = request.headers.get("origin");
  return origin && getAllowedOrigins().includes(origin) ? origin : null;
}

export function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Expose-Headers": "Retry-After",
    Vary: "Origin",
  };
}

export function preflightHeaders(origin: string): Record<string, string> {
  return {
    ...corsHeaders(origin),
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}
