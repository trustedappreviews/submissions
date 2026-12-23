#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const ALLOWED_KEYS = new Set(["appleUrl", "playUrl", "category", "useCase", "displayName", "detail"]);
const VALID_CATEGORIES = new Set([
  "productivity",
  "utilities",
  "education",
  "health-fitness",
  "finance",
  "photo-video",
  "travel",
  "lifestyle",
  "games",
]);
const FILE_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/;
const PLAY_PACKAGE_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+$/;

function hasForbiddenText(value) {
  return /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f<>]/.test(value);
}

function parseAppleId(rawUrl) {
  let uri;
  try {
    uri = new URL(rawUrl);
  } catch {
    return { ok: false, error: "appleUrl must be a valid absolute URL." };
  }

  if (uri.protocol !== "https:" || (uri.hostname !== "apps.apple.com" && uri.hostname !== "itunes.apple.com")) {
    return { ok: false, error: "appleUrl must use https://apps.apple.com or https://itunes.apple.com." };
  }

  if (uri.username || uri.password || uri.port) {
    return { ok: false, error: "appleUrl must not include credentials or a custom port." };
  }

  const segments = uri.pathname.split("/").filter(Boolean);
  const idMatch = segments.map((segment) => /^id([0-9]+)$/i.exec(segment)).filter(Boolean);
  if (idMatch.length !== 1) {
    return { ok: false, error: "appleUrl must contain a single /id<digits> path segment." };
  }

  const externalId = idMatch[0][1].replace(/^0+/, "");
  if (!externalId || externalId.length > 20) {
    return { ok: false, error: "appleUrl numeric app ID is invalid." };
  }

  return { ok: true, id: externalId };
}

function parsePlayId(rawUrl) {
  let uri;
  try {
    uri = new URL(rawUrl);
  } catch {
    return { ok: false, error: "playUrl must be a valid absolute URL." };
  }

  if (uri.protocol !== "https:" || uri.hostname !== "play.google.com") {
    return { ok: false, error: "playUrl must use https://play.google.com." };
  }

  if (uri.username || uri.password || uri.port) {
    return { ok: false, error: "playUrl must not include credentials or a custom port." };
  }

  if (uri.pathname.toLowerCase() !== "/store/apps/details") {
    return { ok: false, error: "playUrl path must be /store/apps/details." };
  }

  const ids = uri.searchParams.getAll("id");
  if (ids.length !== 1 || !PLAY_PACKAGE_PATTERN.test(ids[0])) {
    return { ok: false, error: "playUrl must contain one valid package ?id=<package> parameter." };
  }

  return { ok: true, id: ids[0] };
}

async function main() {
  const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
  const appsDir = path.join(rootDir, "apps");
  const entries = await readdir(appsDir, { withFileTypes: true });
  const jsonFiles = entries
    .filter((entry) => entry.isFile() && entry.name !== ".gitkeep")
    .map((entry) => entry.name)
    .sort();

  const errors = [];
  const seenApple = new Map();
  const seenPlay = new Map();

  for (const fileName of jsonFiles) {
    const relPath = `apps/${fileName}`;
    if (!FILE_NAME_PATTERN.test(fileName)) {
      errors.push(`${relPath}: filename must be lowercase kebab-case ending in .json.`);
      continue;
    }

    let raw;
    try {
      raw = await readFile(path.join(appsDir, fileName), "utf8");
    } catch (error) {
      errors.push(`${relPath}: unable to read file (${error.message}).`);
      continue;
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      errors.push(`${relPath}: invalid JSON (${error.message}).`);
      continue;
    }

    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      errors.push(`${relPath}: JSON root must be an object.`);
      continue;
    }

    const unknownKeys = Object.keys(data).filter((key) => !ALLOWED_KEYS.has(key));
    if (unknownKeys.length > 0) {
      errors.push(
        `${relPath}: unsupported field(s): ${unknownKeys.join(", ")}. Websites, badges, and artwork are verified on the website after publication.`
      );
    }

    const hasApple = typeof data.appleUrl === "string" && data.appleUrl.trim().length > 0;
    const hasPlay = typeof data.playUrl === "string" && data.playUrl.trim().length > 0;
    if (!hasApple && !hasPlay) {
      errors.push(`${relPath}: at least one of appleUrl or playUrl is required.`);
    }

    if (hasApple) {
      const parsed = parseAppleId(data.appleUrl.trim());
      if (!parsed.ok) {
        errors.push(`${relPath}: ${parsed.error}`);
      } else if (seenApple.has(parsed.id)) {
        errors.push(`${relPath}: duplicate Apple app ID ${parsed.id} (already listed in ${seenApple.get(parsed.id)}).`);
      } else {
        seenApple.set(parsed.id, relPath);
      }
    } else if (data.appleUrl !== undefined && data.appleUrl !== null) {
      errors.push(`${relPath}: appleUrl must be a non-empty string when provided.`);
    }

    if (hasPlay) {
      const parsed = parsePlayId(data.playUrl.trim());
      if (!parsed.ok) {
        errors.push(`${relPath}: ${parsed.error}`);
      } else if (seenPlay.has(parsed.id)) {
        errors.push(`${relPath}: duplicate Google Play ID ${parsed.id} (already listed in ${seenPlay.get(parsed.id)}).`);
      } else {
        seenPlay.set(parsed.id, relPath);
      }
    } else if (data.playUrl !== undefined && data.playUrl !== null) {
      errors.push(`${relPath}: playUrl must be a non-empty string when provided.`);
    }

    if (typeof data.category !== "string" || !VALID_CATEGORIES.has(data.category.trim().toLowerCase())) {
      errors.push(`${relPath}: category must be one of: ${Array.from(VALID_CATEGORIES).join(", ")}.`);
    }

    if (typeof data.useCase !== "string") {
      errors.push(`${relPath}: useCase is required.`);
    } else {
      const trimmed = data.useCase.trim();
      if (trimmed.length < 10 || trimmed.length > 160 || hasForbiddenText(trimmed)) {
        errors.push(`${relPath}: useCase must be plain text between 10 and 160 characters.`);
      }
    }

    if (data.displayName !== undefined && data.displayName !== null) {
      if (typeof data.displayName !== "string" || data.displayName.trim().length === 0 || data.displayName.trim().length > 80 || hasForbiddenText(data.displayName)) {
        errors.push(`${relPath}: displayName must be plain text up to 80 characters.`);
      }
    }

    if (data.detail !== undefined && data.detail !== null) {
      if (typeof data.detail !== "string" || data.detail.trim().length < 10 || data.detail.trim().length > 1200 || hasForbiddenText(data.detail)) {
        errors.push(`${relPath}: detail must be plain text between 10 and 1200 characters.`);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`Validation failed with ${errors.length} error(s):\n`);
    for (const message of errors) {
      console.error(`  - ${message}`);
    }
    process.exit(1);
  }

  console.log(`Validated ${jsonFiles.length} app submission file(s) with 0 errors.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
