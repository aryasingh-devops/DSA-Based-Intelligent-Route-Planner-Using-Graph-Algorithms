import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const projectDirectory = resolve(fileURLToPath(new URL(".", import.meta.url)));
const allowedFiles = new Set(["index.html", "styles.css", "app.js", "route-engine.js"]);
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};
const port = Number(process.env.PORT ?? 4173);

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end("Method not allowed");
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400);
    response.end("Invalid URL");
    return;
  }

  const name = pathname === "/" ? "index.html" : pathname.slice(1);
  if (!allowedFiles.has(name)) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  const filePath = resolve(projectDirectory, name);
  if (!filePath.startsWith(`${projectDirectory}${sep}`)) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  try {
    const content = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(name)],
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    });
    response.end(request.method === "HEAD" ? undefined : content);
  } catch (error) {
    console.error(`Unable to serve ${name}:`, error);
    response.writeHead(500);
    response.end("Unable to load the requested app file");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Wayfinder is ready at http://127.0.0.1:${port}`);
});
