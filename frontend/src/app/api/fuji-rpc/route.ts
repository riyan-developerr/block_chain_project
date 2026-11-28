import { NextRequest, NextResponse } from "next/server";

const UPSTREAM_RPCS = [
  process.env.NEXT_PUBLIC_FUJI_RPC_URL || "https://api.avax-test.network/ext/bc/C/rpc",
  "https://avalanche-fuji-c-chain-rpc.publicnode.com",
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.text();

    for (const rpcUrl of UPSTREAM_RPCS) {
      if (!rpcUrl.startsWith("http")) continue;
      try {
        const upstream = await fetch(rpcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          cache: "no-store",
        });

        if (upstream.ok) {
          const data = await upstream.text();
          return new NextResponse(data, {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
      } catch {
        // Fall through to backup public Fuji RPC
      }
    }

    return NextResponse.json(
      { jsonrpc: "2.0", error: { code: -32603, message: "Fuji RPC unreachable" }, id: null },
      { status: 502 }
    );
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", error: { code: -32700, message: "Invalid JSON-RPC payload" }, id: null },
      { status: 400 }
    );
  }
}
