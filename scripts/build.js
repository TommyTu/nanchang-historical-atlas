const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const repoDir = path.resolve(__dirname, "..");
const srcDir = path.join(repoDir, "src");
const repoIndexPath = path.join(repoDir, "index.html");
const compiledCssPath = path.join(repoDir, ".compiled.css");

let compiledCss = "";
try {
  execSync(
    "npx --no-install tailwindcss -c ./tailwind.config.js -i ./src/input.css -o ./.compiled.css --minify",
    {
      cwd: repoDir,
      stdio: "inherit"
    }
  );
  if (fs.existsSync(compiledCssPath)) {
    compiledCss = fs.readFileSync(compiledCssPath, "utf8");
  }
} finally {
  fs.rmSync(compiledCssPath, { force: true });
}

const templateSrc = fs.readFileSync(path.join(srcDir, "template.html"), "utf8");
const d3Src = fs.readFileSync(path.join(repoDir, "node_modules/d3/dist/d3.min.js"), "utf8");
const roughSrc = fs.readFileSync(path.join(repoDir, "node_modules/roughjs/bundled/rough.js"), "utf8");
const appSrc = fs.readFileSync(path.join(srcDir, "app.js"), "utf8");

// Validate app.js syntax before bundling
new Function("d3", "rough", appSrc);

const safeInlineJs = (s) => s.replace(/<\/script/gi, "<\\/script");
const safeInlineCss = (s) => s.replace(/<\/style/gi, "<\\/style");

let out = templateSrc;
if (compiledCss.trim().length > 0) {
  out = out.replace(/<script\s+src="https:\/\/www\.gstatic\.com\/antigravity\/web\/dev\/tailwindcss\.min\.js"\s*><\/script>\s*/i, "");
  out = out.replace("/*__TAILWIND_INLINE__*/", () => safeInlineCss(compiledCss));
} else {
  out = out.replace("/*__TAILWIND_INLINE__*/", "");
}

out = out
  .replace("/*__D3_INLINE__*/", () => safeInlineJs(d3Src))
  .replace("/*__ROUGH_INLINE__*/", () => safeInlineJs(roughSrc))
  .replace("/*__APP_INLINE__*/", () => safeInlineJs(appSrc));

// Verify zero leftover placeholders
const leftover = out.match(/\/\*__[A-Z0-9_]+__\*\//g);
if (leftover) {
  throw new Error(`Unresolved placeholders in bundled output: ${leftover.join(", ")}`);
}

fs.writeFileSync(repoIndexPath, out, "utf8");

if (process.env.ARTIFACT_OUT) {
  const artifactOut = path.resolve(process.env.ARTIFACT_OUT);
  fs.mkdirSync(path.dirname(artifactOut), { recursive: true });
  fs.writeFileSync(artifactOut, out, "utf8");
}

const bytes = Buffer.byteLength(out, "utf8");
const kb = (bytes / 1024).toFixed(1);
console.log(`Built standalone zero-CDN atlas: ${kb} KB (${bytes} bytes)`);
console.log(`-> Pages:    ${repoIndexPath}`);
if (process.env.ARTIFACT_OUT) {
  console.log(`-> Artifact: ${path.resolve(process.env.ARTIFACT_OUT)}`);
}
if (bytes >= 600 * 1024) {
  throw new Error(`Bundle size ${kb} KB exceeds 600 KB budget`);
}
