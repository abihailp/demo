import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import handler from "./dist/server/server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.join(__dirname, "dist", "client");

// const headHTML = `
// <head>
//   <meta charset="UTF-8" />
//   <meta name="viewport" content="width=device-width, initial-scale=1.0" />
//   <

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

const port0 = process.env.X_ZOHO_CATALYST_LISTEN_PORT || process.env.ZC_SLATE_PORT || process.env.PORT;
const port = parseInt(port0, 10) || 3000;
const host = "0.0.0.0";

const server = http.createServer(async (req, res) => {
  try {
    const protocol = req.headers["x-forwarded-proto"] || "http";
    const reqHost = req.headers.host || `${host}:${port}`;
    const url = new URL(req.url || "/", `${protocol}://${reqHost}`);
    const pathname = decodeURIComponent(url.pathname);

    // 1. Serve static files from dist/client (CSS, JS, images, fonts)
    if (pathname !== "/") {
      const filePath = path.join(clientDir, pathname);

      if (
        filePath.startsWith(clientDir + path.sep) &&
        fs.existsSync(filePath) &&
        fs.statSync(filePath).isFile()
      ) {
        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || "application/octet-stream";

        res.writeHead(200, {
          "Content-Type": contentType,
          "Cache-Control": pathname.startsWith("/assets/")
            ? "public, max-age=31536000, immutable"
            : "public, max-age=3600",
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    // 2. Convert Node IncomingMessage to Web Request for TanStack Start SSR handler
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else if (value !== undefined) {
        headers.set(key, value);
      }
    }

    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const webRequest = new Request(url.toString(), {
      method: req.method,
      headers,
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: hasBody ? "half" : undefined,
    });

    const webResponse = await handler.fetch(webRequest);

    // 3. Stream Web Response back to Node ServerResponse
    const resHeaders = {};
    webResponse.headers.forEach((value, key) => {
      resHeaders[key] = value;
    });

    res.writeHead(webResponse.status, resHeaders);

    if (webResponse.body) {
      Readable.fromWeb(webResponse.body).pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    console.error("Server error:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "text/plain" });
    }
    res.end("Internal Server Error");
  }
});
//abihail petit-frere - 12/14/2026
server.listen(port, host, () => {
  console.log(`Server listening on http://${host}:${port}`);
});
