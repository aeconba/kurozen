/**
 * cPanel (kurozen.tr) build: the static site wired to the PHP API, with server/api copied to out/api.
 *
 *   npm run build:cpanel
 *
 * config.php is never copied: it holds the database password and is created once on the server.
 * The plain `npm run build` (GitHub Pages) stays the browser-only demo.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env, NEXT_PUBLIC_API_BASE: "/api" };
delete env.NEXT_PUBLIC_BASE_PATH;

const build = spawnSync("npx", ["next", "build"], { cwd: root, env, stdio: "inherit", shell: process.platform === "win32" });
if (build.status !== 0) process.exit(build.status ?? 1);

// The live site is not a demo: the page that explains the browser-only demo is left out (it answers 404).
rmSync(join(root, "out", "demo-hakkinda"), { recursive: true, force: true });

const target = join(root, "out", "api");
rmSync(target, { recursive: true, force: true });
cpSync(join(root, "server", "api"), target, {
  recursive: true,
  filter: (source) => !relative(join(root, "server", "api"), source).endsWith("config.php") || source.endsWith("config.sample.php"),
});
if (existsSync(join(target, "config.php"))) throw new Error("config.php pakete girmemeli");
console.log("\ncPanel paketi hazır: out/ klasörünün içeriğini public_html'e yükle (api/ dahil).");
