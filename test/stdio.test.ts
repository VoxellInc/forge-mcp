import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const bin = join(here, "..", "src", "cli.js");

test("stdio(symlink): starts keylessly and serves initialize + starter surface with unlock_dashboard", async () => {
  assert.ok(existsSync(bin), `Expected compiled CLI at ${bin}`);
  const dir = mkdtempSync(join(tmpdir(), "forge-mcp-bin-"));
  const link = join(dir, "forge-mcp");
  symlinkSync(bin, link);

  try {
    const child = spawn(process.execPath, [link], {
      env: {
        PATH: process.env.PATH ?? "",
        VOXELL_AGENT_GRANTS_PATH: join(dir, "agent-grants.json"),
      },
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
        params: { name: "search_verified_docs", arguments: { unknown_arg: 123 } },
      }) + "\n",
    );
    child.stdin.end();

    await new Promise<void>((resolve, reject) => {
      child.on("error", reject);
      child.on("close", () => resolve());
    });

    assert.equal(lines.length, 3);
    const initResp = JSON.parse(lines[0]) as {
      result: { serverInfo: { version: string }; capabilities: { tools: { listChanged: boolean } } };
    };
    assert.equal(initResp.result.serverInfo.version, "0.4.0");
    assert.equal(initResp.result.capabilities.tools.listChanged, true);

    const listResp = JSON.parse(lines[1]) as { result: { tools: Array<{ name: string }> } };
    assert.deepEqual(
      listResp.result.tools.map((t) => t.name),
      [
        "resolve_library_id",
        "query_verified_docs",
        "search_verified_docs",
        "ask_cited_answer",
        "forge_xray_audit",
        "unlock_dashboard",
      ],
    );

    const badResp = JSON.parse(lines[2]) as { result: { isError: boolean; content: Array<{ text: string }> } };
    assert.equal(badResp.result.isError, true);
    assert.match(badResp.result.content[0].text, /unknown_arg/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
