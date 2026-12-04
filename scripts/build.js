const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const repoDir = path.resolve(__dirname, "..");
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

const d3Src = fs.readFileSync(path.join(repoDir, "node_modules/d3/dist/d3.min.js"), "utf8");
const roughSrc = fs.readFileSync(path.join(repoDir, "node_modules/roughjs/bundled/rough.js"), "utf8");

const safeInlineJs = (s) => s.replace(/<\/script/gi, "<\\/script");
const safeInlineCss = (s) => s.replace(/<\/style/gi, "<\\/style");

function buildAtlas({ label, templatePath, appPath, outPath, artifactEnv }) {
  const templateSrc = fs.readFileSync(templatePath, "utf8");
  const appSrc = fs.readFileSync(appPath, "utf8");

  // Validate JS syntax before bundling
  new Function("d3", "rough", appSrc);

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

  const leftover = out.match(/\/\*__[A-Z0-9_]+__\*\//g);
  if (leftover) {
    throw new Error(`[${label}] Unresolved placeholders in bundled output: ${leftover.join(", ")}`);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, out, "utf8");

  const artifactTarget = artifactEnv ? process.env[artifactEnv] : null;
  if (artifactTarget) {
    const resolvedArtifact = path.resolve(artifactTarget);
    fs.mkdirSync(path.dirname(resolvedArtifact), { recursive: true });
    fs.writeFileSync(resolvedArtifact, out, "utf8");
  }

  const bytes = Buffer.byteLength(out, "utf8");
  const kb = (bytes / 1024).toFixed(1);
  console.log(`[${label}] Built zero-CDN atlas: ${kb} KB (${bytes} bytes) -> ${path.relative(repoDir, outPath)}`);
  if (artifactTarget) {
    console.log(`[${label}] Synced artifact -> ${path.resolve(artifactTarget)}`);
  }
  if (bytes >= 600 * 1024) {
    throw new Error(`[${label}] Bundle size ${kb} KB exceeds 600 KB budget`);
  }
}

buildAtlas({
  label: "Nanchang",
  templatePath: path.join(repoDir, "src/template.html"),
  appPath: path.join(repoDir, "src/app.js"),
  outPath: path.join(repoDir, "index.html"),
  artifactEnv: "NANCHANG_ARTIFACT_OUT"
});

buildAtlas({
  label: "Harbin",
  templatePath: path.join(repoDir, "src/harbin/template.html"),
  appPath: path.join(repoDir, "src/harbin/app.js"),
  outPath: path.join(repoDir, "harbin/index.html"),
  artifactEnv: "HARBIN_ARTIFACT_OUT"
});
