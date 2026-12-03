export function createRateLimiter({ limit = 120, windowMs = 60_000, now = Date.now } = {}) {
  const clients = new Map();

  return function rateLimit(request, response, next) {
    const time = now();
    const key = request.ip || request.socket?.remoteAddress || "unknown";
    let entry = clients.get(key);
    if (!entry || time >= entry.resetAt) {
      entry = { count: 0, resetAt: time + windowMs };
      clients.set(key, entry);
    }

    entry.count += 1;
    response.set("RateLimit-Limit", String(limit));
    response.set("RateLimit-Remaining", String(Math.max(0, limit - entry.count)));
    response.set("RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));
    if (entry.count > limit) {
      return response.status(429).json({ error: "Too many requests. Please try again shortly." });
    }

    if (clients.size > 10_000) {
      for (const [clientKey, client] of clients) {
        if (time >= client.resetAt) clients.delete(clientKey);
      }
      if (clients.size > 10_000) clients.delete(clients.keys().next().value);
    }
    return next();
  };
}

export default createRateLimiter();
