/**
 * Self-hosted expo-updates server (Expo Updates protocol v0 and v1).
 *
 * Answers "is there a newer update?" only. The files come straight from
 * Cloudflare R2. Publish with `npm run ota:publish`; see src/publish-ota.ts.
 *
 * The URL of this route is compiled into the Android app (app.json and
 * AndroidManifest.xml), so moving it strands every installed build.
 */
import { randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import OtaReleaseModel from "../models/OtaUpdate.js";
import { logError } from "../Helpers/Helpers.js";

/** Both arrive as client-controlled headers and go into a query. */
const SAFE = /^[A-Za-z0-9._-]{1,64}$/;

function sendPart(res: Response, protocol: number, name: string, body: unknown) {
  const boundary = `shard-${randomUUID()}`;
  res.set({
    "expo-protocol-version": String(protocol),
    "expo-sfv-version": "0",
    // A cached manifest is how a device gets stuck on an old bundle.
    "cache-control": "private, max-age=0",
    "content-type": `multipart/mixed; boundary=${boundary}`,
  });
  // A Buffer, because express appends a charset to string bodies.
  res.status(200).send(
    Buffer.from(
      `--${boundary}\r\n` +
        `content-disposition: form-data; name="${name}"\r\n` +
        `content-type: application/json; charset=utf-8\r\n\r\n` +
        `${JSON.stringify(body)}\r\n--${boundary}--\r\n`
    )
  );
}

export async function serveManifest(req: Request, res: Response) {
  const platform = req.header("expo-platform") ?? "";
  const runtimeVersion = req.header("expo-runtime-version") ?? "";
  const channel = req.header("expo-channel-name") ?? "production";
  const protocol = req.header("expo-protocol-version") === "1" ? 1 : 0;

  if (!["android", "ios"].includes(platform) || !SAFE.test(runtimeVersion) || !SAFE.test(channel)) {
    return res.status(400).json({ error: "Missing or malformed expo headers" });
  }

  // Protocol 0 can only say "nothing new" (204); it has no rollback.
  const directive = (body: Record<string, unknown>) =>
    protocol === 0 ? res.status(204).end() : sendPart(res, protocol, "directive", body);

  try {
    const live = await OtaReleaseModel.findOne({ runtimeVersion, channel, platform })
      .sort({ createdAt: -1 })
      .lean();

    if (live?.kind === "rollback") {
      return directive({
        type: "rollBackToEmbedded",
        parameters: { commitTime: live.createdAt.toISOString() },
      });
    }
    if (!live?.launchAsset || req.header("expo-current-update-id") === live.updateId) {
      return directive({ type: "noUpdateAvailable" });
    }

    return sendPart(res, protocol, "manifest", {
      id: live.updateId,
      createdAt: live.createdAt.toISOString(),
      runtimeVersion,
      launchAsset: live.launchAsset,
      assets: live.assets ?? [],
      metadata: {},
      extra: live.extra ?? {},
    });
  } catch (error) {
    // The app keeps running the JS it already has.
    logError("ota:manifest", error);
    return res.status(503).json({ error: "Update check failed" });
  }
}

// Generous: many phones can share one carrier IP.
const limiter = rateLimit({
  windowMs: 60_000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
});

export const otaRouter = Router();
otaRouter.get("/manifest", limiter, serveManifest);
