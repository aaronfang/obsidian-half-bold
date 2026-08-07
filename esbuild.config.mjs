import esbuild from "esbuild";
import { readFile } from "node:fs/promises";

const styles = await readFile("src/styles.css", "utf8");

await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian"],
  define: {
    __HALF_BOLD_STYLES__: JSON.stringify(styles),
  },
  format: "cjs",
  platform: "browser",
  target: "es2020",
  outfile: "main.js",
  sourcemap: false,
  logLevel: "info",
});
