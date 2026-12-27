import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import react from "@vitejs/plugin-react";
import type { Plugin, ResolvedConfig } from "vite";
import { defineConfig } from "vitest/config";
import { SITE_NAME, sitePages } from "./src/app/seo.ts";
import type { PageMeta, SitePage } from "./src/app/seo.ts";
import { seasonPath } from "./src/app/paths.ts";
import { leaguesSchema, teamsFileSchema } from "./src/data/schema.ts";
import type { League } from "./src/data/schema.ts";

const SITE_URL = new URL(process.env.SITE_URL ?? "https://robin-lc.github.io/basket-projections/");

const HEAD = /<!--page-head-->[\s\S]*?<!--\/page-head-->|<!--page-head-->/;

const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

function headTags(meta: PageMeta, url: string | undefined): string {
  const tags = [
    `<title data-page-head>${escape(meta.title)}</title>`,
    `<meta name="description" content="${escape(meta.description)}" data-page-head />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="fr_FR" />`,
    `<meta property="og:site_name" content="${escape(SITE_NAME)}" />`,
    `<meta property="og:title" content="${escape(meta.title)}" />`,
    `<meta property="og:description" content="${escape(meta.description)}" />`,
    `<meta name="twitter:card" content="summary" />`,
    ...(url === undefined
      ? [`<meta name="robots" content="noindex" />`]
      : [`<link rel="canonical" href="${url}" />`, `<meta property="og:url" content="${url}" />`]),
  ];
  return `<!--page-head-->\n    ${tags.join("\n    ")}\n    <!--/page-head-->`;
}

const withHead = (html: string, meta: PageMeta, url: string | undefined) =>
  html.replace(HEAD, headTags(meta, url));

interface PageFile extends SitePage {
  /** Relative to the build directory. */
  file: string;
  url: string;
}

/**
 * GitHub Pages serves "e1/notes" from e1/notes.html, and "e1" from e1/index.html (after a redirect to "e1/"): the
 * canonical address of a page is the one it answers with a 200.
 */
function pageFiles(pages: readonly SitePage[]): PageFile[] {
  return pages.map((page) => {
    const directory = page.path === "" || pages.some((p) => p.path.startsWith(`${page.path}/`));
    const path = directory && page.path !== "" ? `${page.path}/` : page.path;
    return {
      ...page,
      file: directory ? join(page.path, "index.html") : `${page.path}.html`,
      url: new URL(path, SITE_URL).href,
    };
  });
}

const readJson = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, "utf8"));

async function loadPages(publicDir: string): Promise<PageFile[]> {
  const data = join(publicDir, "data");
  const leagues = leaguesSchema.parse(await readJson(join(data, "leagues.json")));
  // the same files as loadLeague (src/data/api.ts)
  const teamsFiles = new Map(
    await Promise.all(
      leagues.flatMap((league) =>
        league.seasons.map(async (season) => {
          const path = seasonPath(league, season);
          return [
            path,
            teamsFileSchema.parse(await readJson(join(data, path, "teams.json"))),
          ] as const;
        }),
      ),
    ),
  );
  const clubs = (league: League, season: number) =>
    teamsFiles.get(seasonPath(league, season))?.teams.map((t) => t.name) ?? [];
  const pages = pageFiles(sitePages(leagues, clubs));
  const [first, ...others] = pages;
  if (!first) throw new Error("leagues.json ne contient aucune ligue");
  // "/" opens the first league (router.tsx): it is that page under another address
  return [{ ...first, path: "", file: "index.html" }, first, ...others];
}

const sitemap = (pages: readonly PageFile[]) =>
  [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...pages.filter((p) => p.path !== "").map((p) => `  <url><loc>${p.url}</loc></url>`),
    `</urlset>`,
    "",
  ].join("\n");

/**
 * One HTML file per page of the site, with its own title, description and canonical address, so that each is
 * indexed (a crawler reads them without running the app), plus sitemap.xml and the 404.html that GitHub Pages serves
 * for any other address (the app shows its "Page introuvable" there).
 */
function staticPages(): Plugin {
  let config: ResolvedConfig;
  let pages: PageFile[];
  return {
    name: "static-pages",
    async configResolved(resolved) {
      config = resolved;
      pages = await loadPages(resolved.publicDir);
    },
    transformIndexHtml: (html) => {
      const [home] = pages;
      return home ? withHead(html, home.meta, home.url) : html;
    },
    async writeBundle() {
      const out = config.build.outDir;
      const shell = await readFile(join(out, "index.html"), "utf8");
      const [home] = pages;
      const files = [
        ...pages.map((p) => ({ file: p.file, html: withHead(shell, p.meta, p.url) })),
        ...(home ? [{ file: "404.html", html: withHead(shell, home.meta, undefined) }] : []),
        { file: "sitemap.xml", html: sitemap(pages) },
      ];
      await Promise.all(
        files.map(async ({ file, html }) => {
          await mkdir(dirname(join(out, file)), { recursive: true });
          await writeFile(join(out, file), html);
        }),
      );
    },
  };
}

export default defineConfig({
  base: SITE_URL.pathname,
  plugins: [react(), staticPages()],
  build: { target: "es2023" },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
