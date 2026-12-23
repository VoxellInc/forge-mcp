import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const GRANT_STORE_VERSION = 1;
export const DEFAULT_GRANT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface AgentGrant {
  token: string;
  key_prefix: string;
  account?: string;
  issued_at: string;
  expires_at: string;
}

export interface SaveGrantInput {
  token: string;
  key_prefix?: string;
  account?: string;
  issued_at?: string;
  expires_at?: string;
}

export interface GrantStoreOptions {
  grantsPath?: string;
  now?: Date;
}

export function resolveGrantsPath(overridePath?: string): string {
  const explicit = typeof overridePath === "string" ? overridePath.trim() : "";
  if (explicit) {
    return explicit;
  }
  const fromEnv =
    typeof process.env.VOXELL_AGENT_GRANTS_PATH === "string"
      ? process.env.VOXELL_AGENT_GRANTS_PATH.trim()
      : "";
  if (fromEnv) {
    return fromEnv;
  }
  return path.join(os.homedir(), ".config", "voxell", "agent-grants.json");
}

export function normalizeGrantOrigin(baseUrl: string): string {
  return new URL(baseUrl).origin;
}

export function deriveKeyPrefix(token: string): string {
  const clean = token.trim();
  if (clean.startsWith("vf_sk_") && clean.length > 12) {
    return clean.slice(0, 10);
  }
  if (clean.length > 10) {
    return clean.slice(0, 8);
  }
  return "redacted";
}

export function isGrantExpired(expiresAt: unknown, nowMs = Date.now()): boolean {
  if (typeof expiresAt !== "string" || !expiresAt.trim()) {
    return true;
  }
  const expMs = Date.parse(expiresAt);
  return Number.isNaN(expMs) || expMs <= nowMs;
}

function readRawGrantsMap(filePath: string): Record<string, Record<string, unknown>> {
  let rawText: string;
  try {
    rawText = fs.readFileSync(filePath, "utf8");
  } catch {
    return {};
  }
  if (!rawText.trim()) {
    return {};
  }
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const obj = parsed as Record<string, unknown>;
    if (!obj.grants || typeof obj.grants !== "object" || Array.isArray(obj.grants)) {
      return {};
    }
    const result: Record<string, Record<string, unknown>> = {};
    for (const [origin, val] of Object.entries(obj.grants as Record<string, unknown>)) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        result[origin] = { ...(val as Record<string, unknown>) };
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeRawGrantsMapAtomic(
  filePath: string,
  grants: Record<string, Record<string, unknown>>,
): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(dir, 0o700);
    } catch {
      // Ignore chmod failures on filesystems without POSIX mode bits.
    }
  }

  const nonce = crypto.randomBytes(6).toString("hex");
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${nonce}.tmp`);
  const serialized =
    JSON.stringify(
      {
        version: GRANT_STORE_VERSION,
        grants,
      },
      null,
      2,
    ) + "\n";

  try {
    fs.writeFileSync(tmpPath, serialized, { encoding: "utf8", mode: 0o600 });
    try {
      fs.chmodSync(tmpPath, 0o600);
    } catch {
      // Ignore chmod failures on filesystems without POSIX mode bits.
    }
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Best-effort cleanup of temp file.
    }
    throw err;
  }
}

export function loadGrant(baseUrl: string, opts: GrantStoreOptions = {}): AgentGrant | null {
  const filePath = resolveGrantsPath(opts.grantsPath);
  if (!fs.existsSync(filePath)) {
    return null;
  }

  let origin: string;
  try {
    origin = normalizeGrantOrigin(baseUrl);
  } catch {
    return null;
  }

  const nowMs = (opts.now ?? new Date()).getTime();
  const grants = readRawGrantsMap(filePath);
  const entry = grants[origin];
  if (!entry) {
    return null;
  }

  const token = typeof entry.token === "string" ? entry.token.trim() : "";
  if (!token || isGrantExpired(entry.expires_at, nowMs)) {
    delete grants[origin];
    try {
      writeRawGrantsMapAtomic(filePath, grants);
    } catch {
      // Ignore write failures on read-only filesystems when pruning expired grants.
    }
    return null;
  }

  const keyPrefix =
    typeof entry.key_prefix === "string" && entry.key_prefix.trim()
      ? entry.key_prefix.trim()
      : deriveKeyPrefix(token);
  const account =
    typeof entry.account === "string" && entry.account.trim() ? entry.account.trim() : undefined;
  const issuedAt =
    typeof entry.issued_at === "string" && entry.issued_at.trim()
      ? entry.issued_at.trim()
      : new Date(nowMs).toISOString();
  const expiresAt = (entry.expires_at as string).trim();

  return {
    token,
    key_prefix: keyPrefix,
    ...(account ? { account } : {}),
    issued_at: issuedAt,
    expires_at: expiresAt,
  };
}

export function saveGrant(
  baseUrl: string,
  input: SaveGrantInput,
  opts: GrantStoreOptions = {},
): AgentGrant {
  const token = typeof input.token === "string" ? input.token.trim() : "";
  if (!token) {
    throw new Error("Cannot save empty agent grant token");
  }

  const filePath = resolveGrantsPath(opts.grantsPath);
  const origin = normalizeGrantOrigin(baseUrl);
  const now = opts.now ?? new Date();
  const issuedAt =
    typeof input.issued_at === "string" && input.issued_at.trim()
      ? input.issued_at.trim()
      : now.toISOString();
  const expiresAt =
    typeof input.expires_at === "string" && input.expires_at.trim()
      ? input.expires_at.trim()
      : new Date(now.getTime() + DEFAULT_GRANT_TTL_MS).toISOString();
  const keyPrefix =
    typeof input.key_prefix === "string" && input.key_prefix.trim()
      ? input.key_prefix.trim()
      : deriveKeyPrefix(token);
  const account =
    typeof input.account === "string" && input.account.trim() ? input.account.trim() : undefined;

  const saved: AgentGrant = {
    token,
    key_prefix: keyPrefix,
    ...(account ? { account } : {}),
    issued_at: issuedAt,
    expires_at: expiresAt,
  };

  const grants = readRawGrantsMap(filePath);
  grants[origin] = { ...saved };
  writeRawGrantsMapAtomic(filePath, grants);
  return saved;
}

export function removeGrant(baseUrl: string, opts: GrantStoreOptions = {}): boolean {
  const filePath = resolveGrantsPath(opts.grantsPath);
  if (!fs.existsSync(filePath)) {
    return false;
  }

  let origin: string;
  try {
    origin = normalizeGrantOrigin(baseUrl);
  } catch {
    return false;
  }

  const grants = readRawGrantsMap(filePath);
  if (!Object.prototype.hasOwnProperty.call(grants, origin)) {
    return false;
  }
  delete grants[origin];
  writeRawGrantsMapAtomic(filePath, grants);
  return true;
}
