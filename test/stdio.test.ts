// Smoke test of the shipped CLI entrypoint (dist/src/cli.js) launched through a symlink,
// matching how npx and node_modules/.bin shims invoke @voxell/forge-mcp with zero API key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// Compiled test runs from dist/test/stdio.test.js; shipped CLI is at dist/src/cli.js.
const bin = join(here, "..", "src", "cli.js");

test("stdio(symlink): starts keylessly and serves initialize + tools/list + list_models_and_spaces", async () => {
  assert.ok(existsSync(bin), `Expected compiled CLI at ${bin}`);
  const dir = mkdtempSync(join(tmpdir(), "forge-mcp-bin-"));
  const link = join(dir, "forge-mcp");
  symlinkSync(bin, link);

  try {
    const child = spawn(process.execPath, [link], {
      env: { PATH: process.env.PATH ?? "" }, // deliberately zero FORGE_API_KEY
      stdio: ["pipe", "pipe", "pipe"],
    });

    const lines: string[] = [];
    let buf = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buf += chunk;
      let idx = buf.indexOf("\n");
      while (idx !== -1) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (line) lines.push(line);
        idx = buf.indexOf("\n");
      }
    });

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-03-26" },
      }) + "\n",
    );
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
      }) + "\n",
    );
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "list_models_and_spaces", arguments: {} },
      }) + "\n",
    );
    child.stdin.end();

    await new Promise<void>((resolve, reject) => {
      child.on("error", reject);
      child.on("close", () => resolve());
    });

    assert.equal(lines.length, 3);
    const initResp = JSON.parse(lines[0]) as { result: { serverInfo: { version: string } } };
    assert.equal(initResp.result.serverInfo.version, "0.2.1");

    const listResp = JSON.parse(lines[1]) as { result: { tools: Array<{ name: string }> } };
    assert.deepEqual(
      listResp.result.tools.map((t) => t.name),
      [
        "forge_xray_audit",
        "forge_bakeoff_compare",
        "search_verified_docs",
        "ask_cited_answer",
        "embed",
        "list_models_and_spaces",
        "resolve_library_id",
        "query_verified_docs",
      ],
    );

    const callResp = JSON.parse(lines[2]) as {
      result: { structuredContent: { models: Array<{ id: string }>; public_spaces: Array<{ id: string }> } };
    };
    assert.deepEqual(
      callResp.result.structuredContent.models.map((m) => m.id),
      ["turbo", "preon", "pro"],
    );
    assert.equal(callResp.result.structuredContent.public_spaces.length, 5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
