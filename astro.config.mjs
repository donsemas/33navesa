import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";
import sitemap from "@astrojs/sitemap";

// Все страницы-заглушки (компонент Redirect.astro) собираются в статику и отдают
// 200 + meta-refresh. На хосте они закрыты 301 в public/.htaccess, но из карты сайта
// их надо исключать; раньше это делали руками через списки MERGED_TO_*, из-за чего
// часть дублей попадала в sitemap. Теперь список собирается из исходников.
function collectRedirectStubs(dir, base = dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectRedirectStubs(full, base, acc);
    } else if (entry.name === "index.astro" && fs.readFileSync(full, "utf8").includes("components/Redirect.astro")) {
      const rel = path.relative(base, dir).split(path.sep).join("/");
      acc.push(rel === "" ? "/" : `/${rel}/`);
    }
  }
  return acc;
}
const REDIRECT_STUBS = collectRedirectStubs(path.resolve("src/pages"));

export default defineConfig({
  site: "https://33navesa.ru",
  output: "static",
  integrations: [tailwind(), sitemap({
    // страницы-заглушки редиректов и /offline/ — не для индекса
    filter: (page) => {
      const p = new URL(page).pathname;
      return !p.includes("/offline/") && !REDIRECT_STUBS.some((s) => p === s || p.startsWith(s));
    },
  })],
  trailingSlash: "always",
});
