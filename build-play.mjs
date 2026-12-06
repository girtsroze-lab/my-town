// Builds one self-contained play.html (no server needed; double-click to open).
import * as esbuild from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "fs";

const result = await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify: false,
  format: "iife",
  write: false,
  target: "es2020",
});
const js = result.outputFiles[0].text;
const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>My Town</title>
    <style>html,body{margin:0;background:#1d2b1f;overflow:hidden}</style>
  </head>
  <body>
    <script>${js}</script>
  </body>
</html>`;
mkdirSync("dist", { recursive: true });
writeFileSync("dist/play.html", html);
console.log("wrote dist/play.html", html.length, "bytes");
