










const DROP_REQUEST = new Set(["host", "connection", "content-length", "transfer-encoding", "keep-alive", "upgrade"]);

const DROP_RESPONSE = new Set(["content-encoding", "content-length", "transfer-encoding", "connection", "keep-alive"]);

async function forward(request) {
  const backend = (process.env.BACKEND_URL || "").replace(/\/+$/, "");
  if (!backend) {
    return Response.json({ message: "BACKEND_URL is not set on the frontend project" }, { status: 500 });
  }

  const incoming = new URL(request.url);
  const path = incoming.searchParams.get("__path") ?? "";
  incoming.searchParams.delete("__path");
  const query = incoming.searchParams.toString();
  const target = `${backend}/api/${path}${query ? `?${query}` : ""}`;

  const headers = new Headers();
  for (const [key, value] of request.headers) {
    if (!DROP_REQUEST.has(key.toLowerCase())) headers.set(key, value);
  }
  headers.set("x-forwarded-host", incoming.host);
  headers.set("x-forwarded-proto", incoming.protocol.replace(":", ""));

  const hasBody = !["GET", "HEAD"].includes(request.method);
  let upstream;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      
      
      redirect: "manual",
    });
  } catch {
    return Response.json({ message: "Can't reach the backend" }, { status: 502 });
  }

  const out = new Headers();
  for (const [key, value] of upstream.headers) {
    const k = key.toLowerCase();
    if (DROP_RESPONSE.has(k) || k === "set-cookie") continue;
    out.append(key, value);
  }
  
  for (const cookie of upstream.headers.getSetCookie()) out.append("set-cookie", cookie);

  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: out,
  });
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = forward;
export const HEAD = forward;
