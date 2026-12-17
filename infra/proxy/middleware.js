import { agentSurface } from "@peec-ai/agent-surface";

export const config = {
  matcher: ["/((?!(?:_mintlify|_next|api|mcp)(?:/|$)).*)"],
};

export default async function middleware(request) {
  const response = await agentSurface(request);
  if (!response) return;

  // Mintlify serves its own Markdown when Peec only has converted HTML.
  const wantsMarkdown = (request.headers.get("accept") ?? "").includes("text/markdown");
  if (request.method === "GET" && wantsMarkdown && /^text\/html\b/i.test(response.headers.get("content-type") ?? "")) return;
  return response;
}
