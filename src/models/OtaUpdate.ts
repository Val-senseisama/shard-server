import { Schema, model } from "mongoose";

/**
 * Self-hosted app updates: which update is live. The files themselves are in the
 * Cloudflare R2 bucket `shard-ota`.
 */

export interface OtaAssetRef {
  /** base64url SHA-256 of the file, which the app verifies after download. */
  hash: string;
  key: string;
  contentType: string;
  fileExtension?: string;
  /** Absolute, so files can move hosts without breaking published updates. */
  url: string;
}

export interface OtaRelease {
  runtimeVersion: string;
  channel: string;
  platform: "android" | "ios";
  /** `rollback` tells devices to go back to the JS built into the binary. */
  kind: "update" | "rollback";
  updateId?: string;
  launchAsset?: OtaAssetRef;
  assets?: OtaAssetRef[];
  extra?: Record<string, unknown>;
  message?: string;
  createdAt: Date;
}

const AssetRef = new Schema(
  { hash: String, key: String, contentType: String, fileExtension: String, url: String },
  { _id: false }
);

// Append-only: the newest row for a (runtime, channel, platform) is what is live.
const OtaReleaseSchema = new Schema<OtaRelease>(
  {
    runtimeVersion: { type: String, required: true },
    channel: { type: String, required: true },
    platform: { type: String, enum: ["android", "ios"], required: true },
    kind: { type: String, enum: ["update", "rollback"], required: true },
    updateId: String,
    launchAsset: AssetRef,
    assets: { type: [AssetRef], default: undefined },
    extra: Schema.Types.Mixed,
    message: String,
    createdAt: { type: Date, required: true },
  },
  { minimize: false }
);
OtaReleaseSchema.index({ runtimeVersion: 1, channel: 1, platform: 1, createdAt: -1 });

export default model<OtaRelease>("OtaRelease", OtaReleaseSchema);
