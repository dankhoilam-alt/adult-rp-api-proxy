
export const config = {
  runtime: "nodejs",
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

  const auth = req.headers.authorization;

  if (auth !== `Bearer ${PROXY_ACCESS_KEY}`) {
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
        body: JSON.stringify(req.body)
      }
    );

    res.status(upstream.status);

    const contentType =
      upstream.headers.get("content-type");

    if (contentType) {
      res.setHeader("Content-Type", contentType);
    }

    const cache = upstream.headers.get("cache-control");
    if (cache) {
      res.setHeader("Cache-Control", cache);
    }

    if (!upstream.body) {
      return res.end();
    }

    for await (const chunk of upstream.body) {
      if (res.destroyed) break;
      res.write(Buffer.from(chunk));
    }

    return res.end();

  } catch {
    return res.status(502).json({
      error: "Upstream connection failed"
    });
  }
}
