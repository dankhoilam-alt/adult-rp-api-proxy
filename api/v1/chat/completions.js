
export const config = {
  runtime: "nodejs"
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const {
    UPSTREAM_BASE_URL,
    UPSTREAM_API_KEY,
    PROXY_ACCESS_KEY
  } = process.env;

  if (!UPSTREAM_BASE_URL || !UPSTREAM_API_KEY ||
      !PROXY_ACCESS_KEY) {
    return res.status(500).json({
      error: "Server configuration missing"
    });
  }

  if (req.headers.authorization !==
      `Bearer ${PROXY_ACCESS_KEY}`) {
    return res.status(401).json({
      error: "Unauthorized"
    });
  }

  try {
    const base = UPSTREAM_BASE_URL.replace(/\/+$/, "");

    const upstream = await fetch(
      `${base}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${UPSTREAM_API_KEY}`
        },
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(240000)
      }
    );

    res.status(upstream.status);

    for (const header of [
      "content-type",
      "cache-control",
      "x-request-id"
    ]) {
      const value = upstream.headers.get(header);
      if (value) res.setHeader(header, value);
    }

    if (!upstream.body) return res.end();

    for await (const chunk of upstream.body) {
      if (res.destroyed) break;
      if (!res.write(Buffer.from(chunk))) {
        await new Promise(resolve =>
          res.once("drain", resolve)
        );
      }
    }

    return res.end();

  } catch (error) {
    if (!res.headersSent) {
      return res.status(502).json({
        error: "Upstream connection failed",
        message: error.name === "TimeoutError"
          ? "Upstream timeout"
          : "Provider unavailable"
      });
    }

    return res.end();
  }
}
