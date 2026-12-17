import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import middleware, { config } from "./middleware.js";

const bot = { "user-agent": "Mozilla/5.0 (compatible; GPTBot/1.2)" };
function page(body, contentType) {
  return Response.json({ action: "serve", complete: true, status: 200, contentType, body });
}

let calls;
const realFetch = globalThis.fetch;
beforeEach(() => {
  calls = [];
  process.env.PEEC_SITE_ID = "site_test";
  process.env.PEEC_SITE_KEY = "key_test";
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return page("<main>agent version</main>", "text/html; charset=utf-8");
  };
});
afterEach(() => (globalThis.fetch = realFetch));

describe("docs proxy middleware", () => {
  it("asks Peec for a page and serves the agent version it returns", async () => {
    const response = await middleware(new Request("https://docs.dazie.io/quickstart?x=1", { headers: bot }));
    assert.equal(calls[0].url, "https://surface.peec.ai/v2/site_test/quickstart?x=1");
    assert.equal(calls[0].init.headers["x-peec-user-agent"], bot["user-agent"]);
    assert.equal(await response.text(), "<main>agent version</main>");
  });

  it("passes through files, Markdown exports and non-GET requests", async () => {
    for (const path of ["/llms.txt", "/quickstart.md", "/logo/dazie.png"]) assert.equal(await middleware(new Request(`https://docs.dazie.io${path}`, { headers: bot })), undefined);
    assert.equal(await middleware(new Request("https://docs.dazie.io/", { method: "POST" })), undefined);
    assert.equal(calls.length, 0);
  });

  it("passes through when Peec has no agent version", async () => {
    globalThis.fetch = async () => new Response(null, { status: 204 });
    assert.equal(await middleware(new Request("https://docs.dazie.io/faq", { headers: bot })), undefined);
  });

  it("leaves a Markdown request to Mintlify when Peec answers with HTML", async () => {
    const response = await middleware(new Request("https://docs.dazie.io/quickstart", { headers: { ...bot, accept: "text/markdown" } }));
    assert.equal(response, undefined);
    assert.equal(calls.length, 1);
  });

  it("serves Peec's version of a Markdown request when it is Markdown", async () => {
    globalThis.fetch = async () => page("# agent", "text/markdown");
    const response = await middleware(new Request("https://docs.dazie.io/quickstart", { headers: { ...bot, accept: "text/markdown" } }));
    assert.equal(await response.text(), "# agent");
  });

  it("falls back to Mintlify on an incomplete response", async () => {
    globalThis.fetch = async () => Response.json({ action: "serve", status: 200, contentType: "text/html", body: "partial" });
    assert.equal(await middleware(new Request("https://docs.dazie.io/faq", { headers: bot })), undefined);
  });

  it("returns the status check even when the caller asks for Markdown", async () => {
    globalThis.fetch = async (url) => {
      calls.push({ url: String(url) });
      return new Response(null, { status: 204 });
    };
    const request = new Request("https://docs.dazie.io/.well-known/peec-agent-surface?site=site_test", {
      headers: { accept: "text/markdown" },
    });
    const response = await middleware(request);
    assert.equal(calls[0].url, "https://surface.peec.ai/check/v2/site_test");
    assert.equal((await response.json()).status, "ok");
  });

  it("does nothing without the Peec site credentials", async () => {
    delete process.env.PEEC_SITE_KEY;
    assert.equal(await middleware(new Request("https://docs.dazie.io/faq", { headers: bot })), undefined);
  });

  it("keeps Mintlify internals, well-known files and the docs MCP out of the matcher", () => {
    const matches = (path) => config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));
    for (const path of ["/_mintlify/api/request", "/.well-known/agent-card.json", "/mcp"]) assert.equal(matches(path), false, path);
    assert.equal(matches("/quickstart"), true);
    assert.equal(matches("/.well-known/peec-agent-surface"), true);
    assert.equal(matches("/.well-known/peec-agent-surface/other"), false);
  });
});
