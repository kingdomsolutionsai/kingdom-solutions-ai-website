import { LEGACY_HANDBOOK_PDF_PATH } from "../../shared/handbook";
import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";
import { injectSeoMetadata, isKnownRoute, injectNoindexForUnknownRoute } from "../seoMetadata";

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      let page = await vite.transformIndexHtml(url, template);

      if (isKnownRoute(url)) {
        page = injectSeoMetadata(page, url);
        res.status(200).set({ "Content-Type": "text/html" }).end(page);
      } else {
        page = injectNoindexForUnknownRoute(page);
        res.status(404).set({ "Content-Type": "text/html" }).end(page);
      }
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  // Serve static assets but exclude index.html so all page routes
  // go through our SEO metadata injection handler below
  // The old public Handbook address now points to the signup page.
  app.get(LEGACY_HANDBOOK_PDF_PATH, (_req, res) => res.redirect(301, "/handbook"));
  app.use(express.static(distPath, {
    index: false,
    // Keep downloadable files out of search results.
    setHeaders: (res, filePath) => {
      if (filePath.toLowerCase().endsWith(".pdf")) res.setHeader("X-Robots-Tag", "noindex, nofollow");
    },
  }));

  // All page requests (including /) go through SEO injection or 404 handling
  app.use("*", (req, res) => {
    const htmlPath = path.resolve(distPath, "index.html");
    let html = fs.readFileSync(htmlPath, "utf-8");

    if (isKnownRoute(req.originalUrl)) {
      html = injectSeoMetadata(html, req.originalUrl);
      res.status(200).set({ "Content-Type": "text/html" }).end(html);
    } else {
      html = injectNoindexForUnknownRoute(html);
      res.status(404).set({ "Content-Type": "text/html" }).end(html);
    }
  });
}
