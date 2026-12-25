import { getPublicOrigin, metadataCorsOptionsRequestHandler } from "mcp-handler";
import { NextResponse } from "next/server";

export function GET(request: Request) {
  const origin = getPublicOrigin(request);
  return NextResponse.json({
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: ["mcp:tools"],
    bearer_methods_supported: ["header"],
  });
}

export const OPTIONS = metadataCorsOptionsRequestHandler();
