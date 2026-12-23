#!/usr/bin/env node
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const BATCH_SIZE = 25;

function getChangedFiles(rootDir) {
  if (process.env.SYNC_ALL === "true") {
    return null;
  }

  const baseSha = process.env.GITHUB_BEFORE_SHA;
  const headSha = process.env.GITHUB_SHA || "HEAD";
  if (!baseSha || /^0+$/.test(baseSha)) {
    return null;
  }

  const output = execFileSync(
    "git",
    ["diff", "--name-only", "--diff-filter=AM", `${baseSha}..${headSha}`, "--", "apps/"],
    { cwd: rootDir, encoding: "utf8" }
  );

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^apps\/[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(line) && existsSync(path.join(rootDir, line)));
}

async function listAllAppFiles(rootDir) {
  const entries = await readdir(path.join(rootDir, "apps"), { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(entry.name))
    .map((entry) => `apps/${entry.name}`)
    .sort();
}

function parsePullRequestNumber(commitMessage) {
  const match = /\(#(\d+)\)/.exec(commitMessage || "");
  return match ? Number(match[1]) : null;
}

async function main() {
  const apiUrl = (process.env.DIRECTORY_API_URL || "").trim().replace(/\/+$/, "");
  const secret = (process.env.DIRECTORY_SYNC_SECRET || "").trim();
  const repository = (process.env.GITHUB_REPOSITORY || "").trim();
  const commitSha = (process.env.GITHUB_SHA || "").trim();

  if (!apiUrl || !secret) {
    console.error("Missing required DIRECTORY_API_URL or DIRECTORY_SYNC_SECRET environment variables.");
    process.exit(1);
  }

  if (secret.length < 24) {
    console.error("DIRECTORY_SYNC_SECRET must be at least 24 characters long.");
    process.exit(1);
  }

  const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
  const changed = getChangedFiles(rootDir);
  const files = changed ?? (await listAllAppFiles(rootDir));

  if (files.length === 0) {
    console.log("No added or modified apps/*.json files to sync.");
    return;
  }

  let commitMessage = "";
  try {
    commitMessage = execFileSync("git", ["log", "-1", "--pretty=%s"], { cwd: rootDir, encoding: "utf8" }).trim();
  } catch {
    commitMessage = "";
  }
  const pullRequestNumber = parsePullRequestNumber(commitMessage);

  const items = [];
  for (const relPath of files) {
    const raw = await readFile(path.join(rootDir, relPath), "utf8");
    const parsed = JSON.parse(raw);
    items.push({
      filePath: relPath,
      appleUrl: parsed.appleUrl ?? null,
      playUrl: parsed.playUrl ?? null,
      category: parsed.category,
      useCase: parsed.useCase,
      displayName: parsed.displayName ?? null,
      detail: parsed.detail ?? null,
    });
  }

  const allResults = [];
  let totalFailed = 0;

  for (let offset = 0; offset < items.length; offset += BATCH_SIZE) {
    const batch = items.slice(offset, offset + BATCH_SIZE);
    const payload = JSON.stringify({
      repository,
      commitSha,
      pullRequestNumber,
      items: batch,
    });
    const signature = `sha256=${createHmac("sha256", secret).update(payload, "utf8").digest("hex")}`;

    const response = await fetch(`${apiUrl}/api/v1/intake/github-pr`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Directory-Signature-256": signature,
      },
      body: payload,
    });

    const text = await response.text();
    if (!response.ok) {
      console.error(`Directory intake API returned HTTP ${response.status}: ${text}`);
      process.exit(1);
    }

    const envelope = JSON.parse(text);
    const data = envelope.data;
    totalFailed += data.failed || 0;
    allResults.push(...(data.results || []));
  }

  const lines = [
    "### Trusted App Reviews GitHub PR Sync",
    "",
    "| File | Status | Slug / Submission | Note |",
    "| --- | --- | --- | --- |",
    ...allResults.map(
      (item) =>
        `| \`${item.filePath}\` | \`${item.status}\` | ${item.appSlug ? `\`/apps/${item.appSlug}\`` : item.submissionId ?? "—"} | ${item.reason ?? ""} |`
    ),
  ];

  console.log(lines.join("\n"));

  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
  }

  if (totalFailed > 0) {
    console.error(`${totalFailed} submission item(s) failed intake validation or store lookup.`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
