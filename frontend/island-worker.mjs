// The only dynamic Pages route is a fixed-source, public character image relay.
// Browser credentials and arbitrary URLs are never forwarded to the image host.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/portrait/"))
      return env.ASSETS.fetch(request);
    if (!["GET", "HEAD"].includes(request.method))
      return new Response("Method not allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    let name;
    try {
      name = decodeURIComponent(url.pathname.slice("/api/portrait/".length));
    } catch {
      return new Response("Invalid name", { status: 400 });
    }
    if (!/^[\p{L}\p{N}_.-]{1,40}$/u.test(name))
      return new Response("Invalid name", { status: 400 });
    const cacheKey = new Request(
      `${url.origin}/api/portrait/${encodeURIComponent(name)}`,
    );
    const cache = typeof caches === "undefined" ? null : caches.default;
    const cached = await cache?.match(cacheKey);
    if (cached)
      return request.method === "HEAD" ? new Response(null, cached) : cached;
    try {
      const upstream = await fetch(
        `https://mkk.gg/portrait/scania2/${encodeURIComponent(name)}?v=6`,
        {
          redirect: "manual",
          signal: AbortSignal.timeout(10000),
          headers: { Accept: "image/png" },
        },
      );
      if (
        !upstream.ok ||
        !upstream.headers.get("content-type")?.startsWith("image/png")
      )
        return new Response("Portrait unavailable", {
          status: 502,
          headers: { "Cache-Control": "no-store" },
        });
      const headers = new Headers({
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=600",
        "X-Content-Type-Options": "nosniff",
      });
      for (const h of ["x-portrait-body", "x-portrait-frame"]) {
        const v = upstream.headers.get(h);
        if (v && /^\d+,\d+,\d+,\d+$/.test(v)) headers.set(h, v);
      }
      const response = new Response(upstream.body, { headers });
      if (cache) ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return request.method === "HEAD"
        ? new Response(null, response)
        : response;
    } catch (error) {
      console.warn(
        JSON.stringify({
          event: "portrait_unavailable",
          reason: error instanceof Error ? error.message : "Unknown error",
        }),
      );
      return new Response("Portrait unavailable", {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      });
    }
  },
};
