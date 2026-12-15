// Builds Clear metadata's Rust cleaner for the browser: rust/pdfclean to web/pdfclean.wasm, then checks it against
// the JavaScript it replaces (tools/pdfclean-check.mjs). Needs Rust with the wasm32-unknown-unknown target.
// Paths on this computer (the home folder, the repository) are written as "~" and "." in the file, so the published
// WebAssembly carries no local user name. lopdf's encryption code wants a random-number source it never uses here
// (locked PDFs are refused), so the build says there is none. Run: node tools/build-pdfclean.mjs
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url)).replace(/[\\/]$/, "");
const home = homedir();
const flags = [`--remap-path-prefix=${root}=.`, `--remap-path-prefix=${home}=~`, "--cfg", 'getrandom_backend="unsupported"'].join("\x1f");
execFileSync("cargo", ["build", "--release", "--target", "wasm32-unknown-unknown", "--manifest-path", root + "/rust/pdfclean/Cargo.toml"],
  { stdio: "inherit", env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags } });
const built = root + "/rust/pdfclean/target/wasm32-unknown-unknown/release/pdfclean.wasm";
const text = readFileSync(built).toString("latin1");
const user = home.split(/[\\/]/).pop();
if (text.includes(home) || text.includes(home.replace(/\\/g, "/")) || (user && text.includes(user))) {
  console.error("pdfclean.wasm still holds a path from this computer; not installed");
  process.exit(1);
}
copyFileSync(built, root + "/web/pdfclean.wasm");
console.log("web/pdfclean.wasm: " + readFileSync(built).length + " bytes");
if (!process.argv.includes("--no-check")) execFileSync(process.execPath, [root + "/tools/pdfclean-check.mjs"], { stdio: "inherit" });
