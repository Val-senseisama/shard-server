/**
 * Publish a JS-only app update to our own update server.
 *
 *   npm run ota:publish -- --message="Fix streak copy"
 *   npm run ota:publish -- --list
 *   npm run ota:publish -- --rollback              back to the JS in the binary
 *   npm run ota:publish -- --rollback-to=<id>      re-release an earlier update
 *   npm run ota:publish -- --dry-run               check and export, write nothing
 *
 * Reads the app from ../shard, uploads files to the R2 bucket `shard-ota` with your
 * `wrangler login`, then records the release in the MONGO_URI from .env.
 *
 * SAFETY: an update must not reach a binary that lacks its native code. Each
 * store build is tagged `v<runtimeVersion>` in the app repo, and this refuses to
 * publish if dependencies, plugins or android/ changed since that tag. Those need
 * a new store build with a new runtimeVersion.
 */
import dotenv from "dotenv";
dotenv.config();
import { execFile, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import mongoose from "mongoose";
import { mapWithConcurrency } from "./Helpers/Helpers.js";
import OtaReleaseModel, { type OtaAssetRef } from "./models/OtaUpdate.js";

const APP = path.resolve(process.cwd(), "../shard");
const BUCKET = "shard-ota";
const ASSET_BASE = "https://shard-updates.zevbii.com";

const run = promisify(execFile);
const flag = (n: string) => process.argv.includes(`--${n}`);
const arg = (n: string) =>
  process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const git = (...a: string[]) => execFileSync("git", a, { cwd: APP, encoding: "utf8" });

const platform = "android" as const;
const channel = arg("channel") ?? "production";
const appJson = JSON.parse(readFileSync(path.join(APP, "app.json"), "utf8")).expo;
const runtimeVersion = arg("runtime-version") ?? (appJson.runtimeVersion as string);
const scope = { runtimeVersion, channel, platform };

const CONTENT_TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
  webp: "image/webp", svg: "image/svg+xml", ttf: "font/ttf", otf: "font/otf",
  mp3: "audio/mpeg", wav: "audio/wav", mp4: "video/mp4", json: "application/json",
};

/** What changed natively since the store build this update would land on. */
function nativeChanges(): string[] {
  const tag = `v${runtimeVersion}`;
  try {
    git("rev-parse", "--verify", `${tag}^{commit}`);
  } catch {
    throw new Error(`No tag ${tag} in the app repo, so its native code can't be compared. Tag the commit the store build was made from.`);
  }
  const at = (file: string) => JSON.parse(git("show", `${tag}:${file}`));
  const now = JSON.parse(readFileSync(path.join(APP, "package.json"), "utf8"));
  const changes: string[] = [];
  const before = at("package.json").dependencies ?? {};
  for (const name of new Set([...Object.keys(before), ...Object.keys(now.dependencies ?? {})])) {
    if (before[name] !== now.dependencies?.[name]) changes.push(`dependency ${name}`);
  }
  if (JSON.stringify(at("app.json").expo.plugins) !== JSON.stringify(appJson.plugins)) {
    changes.push("app.json plugins");
  }
  const native = git("diff", "--name-only", tag, "--", "android").trim();
  if (native) changes.push(...native.split("\n"));
  return changes;
}

async function list() {
  const rows = await OtaReleaseModel.find(scope).sort({ createdAt: -1 }).limit(20).lean();
  if (!rows.length) console.log(`Nothing published for ${runtimeVersion} (${channel}).`);
  rows.forEach((r, i) =>
    console.log(`${i === 0 ? "→" : " "} ${r.createdAt.toISOString()}  ${r.updateId ?? "ROLLBACK TO BINARY"}  ${r.message ?? ""}`)
  );
}

async function publish() {
  const changes = nativeChanges();
  if (changes.length) {
    throw new Error(`These need a new store build, not an update:\n  - ${changes.join("\n  - ")}`);
  }

  // Expo refuses to export outside the project; node_modules is ignored by git.
  const cache = path.join(APP, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = mkdtempSync(path.join(cache, "shard-ota-"));
  try {
    execFileSync("npx", ["expo", "export", "--platform", platform, "--output-dir", out], {
      cwd: APP,
      stdio: "inherit",
    });
    const files = JSON.parse(readFileSync(path.join(out, "metadata.json"), "utf8")).fileMetadata[platform];
    const blobs = new Map<string, { contentType: string; file: string; size: number }>();

    const add = (rel: string, contentType: string, ext?: string): OtaAssetRef => {
      const file = path.join(out, rel);
      const bytes = readFileSync(file);
      const hash = createHash("sha256").update(bytes).digest("base64url");
      blobs.set(hash, { contentType, file, size: bytes.length });
      return {
        hash,
        key: path.basename(rel).replace(/\.(hbc|js)$/, ""),
        contentType,
        ...(ext ? { fileExtension: `.${ext}` } : {}),
        url: `${ASSET_BASE}/${hash}`,
      };
    };

    const launchAsset = add(files.bundle, "application/javascript");
    const assets = files.assets.map((a: { path: string; ext: string }) =>
      add(a.path, CONTENT_TYPES[a.ext] ?? "application/octet-stream", a.ext)
    );
    // expo-constants reads the app config from here once an update is running.
    const expoClient = JSON.parse(
      execFileSync("npx", ["expo", "config", "--json", "--type", "public"], { cwd: APP, encoding: "utf8" })
    );
    const size = [...blobs.values()].reduce((n, b) => n + b.size, 0);
    console.log(`${blobs.size} files, ${(size / 1e6).toFixed(1)} MB`);
    if (flag("dry-run")) return console.log("Dry run: nothing written.");

    // Files first, release row last, so a device never sees a half-uploaded update.
    // Named by content, so anything already uploaded is skipped.
    await mapWithConcurrency([...blobs], 4, async ([hash, blob]) => {
      const url = `${ASSET_BASE}/${hash}`;
      if ((await fetch(url, { method: "HEAD" })).ok) return;
      await run("npx", [
        "--yes", "wrangler@4", "r2", "object", "put", `${BUCKET}/${hash}`, "--remote",
        "--file", blob.file, "--content-type", blob.contentType,
        "--cache-control", "public, max-age=31536000, immutable",
      ]);
      // Read it back the way a phone will: a release must never point at a file
      // that is missing or different.
      const served = Buffer.from(await (await fetch(`${url}?verify=${randomUUID()}`)).arrayBuffer());
      if (createHash("sha256").update(served).digest("base64url") !== hash) {
        throw new Error(`${url} did not come back intact.`);
      }
    });
    const updateId = randomUUID();
    await OtaReleaseModel.create({
      ...scope,
      kind: "update",
      updateId,
      launchAsset,
      assets,
      extra: { expoClient },
      message: arg("message"),
      createdAt: new Date(),
    });
    console.log(`Published ${updateId} for ${runtimeVersion} (${channel}).`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/**
 * Both rollbacks add a NEW row. A device only accepts something newer than what
 * it is running, so pointing back at the old row would do nothing.
 */
async function rollback(toId?: string) {
  if (!toId) {
    await OtaReleaseModel.create({ ...scope, kind: "rollback", createdAt: new Date() });
    return console.log("Devices will go back to the JS in the binary.");
  }
  const old = await OtaReleaseModel.findOne({ ...scope, updateId: toId }).lean();
  if (!old) throw new Error(`No update ${toId}. Try --list.`);
  const { _id, ...rest } = old;
  const updateId = randomUUID();
  await OtaReleaseModel.create({ ...rest, updateId, message: `Re-release of ${toId}`, createdAt: new Date() });
  console.log(`Re-released ${toId} as ${updateId}.`);
}

if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not set.");
await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });
try {
  if (flag("list")) await list();
  else if (flag("rollback") || arg("rollback-to")) await rollback(arg("rollback-to"));
  else await publish();
} catch (error: any) {
  console.error(`\n✖ ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
// Helpers.js opens connections of its own, which would keep this running for ever.
process.exit();
