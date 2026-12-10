import test from "node:test";
import assert from "node:assert/strict";
import worker from "../island-worker.mjs";
test("portrait relay restricts origins and methods, forwards only PNG and body coordinates", async () => {
  const original = globalThis.fetch;
  let fetched;
  globalThis.fetch = async (url, options) => {
    fetched = { url, options };
    return new Response("png", {
      headers: {
        "content-type": "image/png",
        "x-portrait-body": "41,41,26,31",
        "set-cookie": "secret",
      },
    });
  };
  const env = { ASSETS: { fetch: async () => new Response("static") } },
    ctx = { waitUntil() {} };
  try {
    for (const path of [
      "/api/portrait/http%3A%2F%2Fevil.test",
      "/api/portrait/a%2Fb",
      "/api/portrait/%ZZ",
    ])
      assert.equal(
        (
          await worker.fetch(
            new Request("https://village.test" + path),
            env,
            ctx,
          )
        ).status,
        400,
      );
    assert.equal(
      (
        await worker.fetch(
          new Request("https://village.test/api/portrait/name", {
            method: "POST",
          }),
          env,
          ctx,
        )
      ).status,
      405,
    );
    const response = await worker.fetch(
      new Request("https://village.test/api/portrait/%EA%B8%B0%EB%BD%90", {
        headers: { Authorization: "secret", Cookie: "secret" },
      }),
      env,
      ctx,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-portrait-body"), "41,41,26,31");
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal(
      fetched.url,
      "https://mkk.gg/portrait/scania2/%EA%B8%B0%EB%BD%90?v=6",
    );
    assert.deepEqual(fetched.options.headers, { Accept: "image/png" });
    assert.equal(fetched.options.redirect, "manual");
    globalThis.fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://another.test" },
      });
    assert.equal(
      (
        await worker.fetch(
          new Request("https://village.test/api/portrait/name"),
          env,
          ctx,
        )
      ).status,
      502,
    );
    assert.equal(
      await (
        await worker.fetch(new Request("https://village.test/admin"), env, ctx)
      ).text(),
      "static",
    );
    globalThis.fetch = async () =>
      new Response("<html>error</html>", {
        headers: { "content-type": "text/html" },
      });
    assert.equal(
      (
        await worker.fetch(
          new Request("https://village.test/api/portrait/name"),
          env,
          ctx,
        )
      ).status,
      502,
    );
  } finally {
    globalThis.fetch = original;
  }
});
