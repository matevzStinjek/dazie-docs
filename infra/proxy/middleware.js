import { agentSurface } from "@peec-ai/agent-surface";

export const config = {
  matcher: ["/.well-known/peec-agent-surface", "/((?!_mintlify/|_next/|\\.well-known/|api/|mcp).*)"],
};

export default async function middleware(request) {
  const { pathname } = new URL(request.url);
  if (/\.[a-z0-9]+$/i.test(pathname)) return;

  const response = await agentSurface(request);
  if (!response || pathname === "/.well-known/peec-agent-surface") return response;

  // Mintlify serves its own Markdown when Peec only has HTML.
  const wantsMarkdown = (request.headers.get("accept") ?? "").includes("text/markdown");
  if (wantsMarkdown && !/markdown/i.test(response.headers.get("content-type") ?? "")) return;
  return response;
}
