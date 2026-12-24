// Runs src/**/*.test.ts in plain Node. The modules that need a running app or a
// Windows desktop are replaced: a test answers for them through globalThis.
// The native helper has its own tests: npm run test:hands
import { spawnSync } from "node:child_process";
import { globSync, rmSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const outdir = path.resolve(".vite/tests");
rmSync(outdir, { recursive: true, force: true });

const STUBS = [
  [/^electron$/, "module.exports = {}"],
  [
    /computer-use[\\/]hands-client$|^\.\/hands-client$/,
    `exports.callHands = (args, options = {}) => globalThis.fakeHands(args, options);
     exports.stopHands = () => {};`,
  ],
  [
    /^\.\.\/agent-events$/,
    `exports.requestInAppDecision = (item) => globalThis.fakeDecision(item);`,
  ],
  [/\/clippyApi$/, "exports.clippyApi = globalThis.fakeClippyApi;"],
  [
    /\/agent-packs$/,
    `exports.getChatAnimationKeys = exports.getAnimationKeysBrackets = () => [];
     exports.getAgentPack = () => ({ animations: {} });`,
  ],
  [/^\.\/point$/, "exports.stopPointing = () => {};"],
  [
    /^\.\.\/logger$/,
    `const log = (...args) => globalThis.logged?.push(args.join(" "));
     exports.getLogger = () => ({ info: log, warn: log, error: log });`,
  ],
];

await build({
  entryPoints: globSync("src/**/*.test.ts"),
  bundle: true,
  platform: "node",
  format: "cjs",
  outExtension: { ".js": ".cjs" },
  outdir,
  logLevel: "warning",
  plugins: [
    {
      name: "stubs",
      setup({ onResolve, onLoad }) {
        STUBS.forEach(([filter, contents], index) => {
          onResolve({ filter }, () => ({
            path: String(index),
            namespace: "stub",
          }));
          onLoad(
            { filter: new RegExp(`^${index}$`), namespace: "stub" },
            () => ({ contents }),
          );
        });
      },
    },
  ],
});

const { status } = spawnSync(
  process.execPath,
  ["--test", ...globSync(".vite/tests/**/*.test.cjs")],
  { stdio: "inherit" },
);
process.exit(status ?? 1);
