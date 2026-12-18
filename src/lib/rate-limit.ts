import "server-only";
import { getEnv } from "./cf";

/** Fixed-window limiter in KV. Returns true when the call is allowed. */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const kv = getEnv().KV;
  const bucket = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSeconds)}`;
  const count = Number((await kv.get(bucket)) ?? 0);
  if (count >= limit) return false;
  await kv.put(bucket, String(count + 1), { expirationTtl: Math.max(60, windowSeconds) });
  return true;
}
