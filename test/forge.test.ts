import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FORGE_MODELS,
  ForgeClient,
  ForgeError,
  buildEmbedBody,
  buildPublicSpaces,
  normalizeAgentDocuments,
  normalizeTexts,
  parseEmbedResponse,
  resolveSpaceSlug,
  validateCorpusId,
} from "../src/forge.js";

test("FORGE_MODELS advertises turbo (1024d), preon (384d), and pro (2560d) and retires ultra from advertised list", () => {
  assert.deepEqual(
    FORGE_MODELS.map((m) => [m.id, m.dim, m.default]),
    [
      ["turbo", 1024, true],
      ["preon", 384, false],
      ["pro", 2560, false],
    ],
  );
  assert.ok(!FORGE_MODELS.some((m) => m.id === "ultra"));
});

test("buildEmbedBody defaults to model=turbo, input_type=document, and keeps transparent backend alias for ultra", () => {
  const def = buildEmbedBody({ input: "hello" });
  assert.equal(def.model, "turbo");
  assert.equal(def.input_type, "document");
  assert.deepEqual(def.texts, ["hello"]);
  assert.equal(def.dim, undefined);

  const pro = buildEmbedBody({ input: ["q1"], model: "pro", dim: 512, input_type: "query" });
  assert.equal(pro.model, "pro");
  assert.equal(pro.dim, 512);
  assert.equal(pro.input_type, "query");

  const alias = buildEmbedBody({ input: "legacy", model: "ultra" });
  assert.equal(alias.model, "ultra");
});

test("normalizeTexts validates string and string[] inputs", () => {
  assert.deepEqual(normalizeTexts("ok"), ["ok"]);
  assert.deepEqual(normalizeTexts(["a", "b"]), ["a", "b"]);
  assert.throws(() => normalizeTexts(""));
  assert.throws(() => normalizeTexts("   "));
  assert.throws(() => normalizeTexts([]));
  assert.throws(() => normalizeTexts(42));
  assert.throws(() => normalizeTexts(["valid", ""]));
});

test("parseEmbedResponse validates vectors and infers dim when omitted", () => {
  const r = parseEmbedResponse({ embeddings: [[0.25, 0.75]], tokens: 7, latency_ms: 4 }, "turbo");
  assert.equal(r.model, "turbo");
  assert.equal(r.dim, 2);
  assert.equal(r.tokens, 7);
  assert.throws(() => parseEmbedResponse({}, "turbo"));
  assert.throws(() => parseEmbedResponse({ embeddings: [] }, "turbo"));
});

test("resolveSpaceSlug maps friendly Space IDs to live public Space endpoints", () => {
  assert.equal(resolveSpaceSlug("nasa_technical_reports"), "nasa_technical_reports");
  assert.equal(resolveSpaceSlug("voxell_forge_docs"), "product_faq");
  assert.equal(resolveSpaceSlug("sec_edgar"), "sec_edgar_filings");
  assert.equal(resolveSpaceSlug("sec-edgar"), "sec_edgar_filings");
  assert.equal(resolveSpaceSlug("uspto"), "uspto_patents");
  assert.equal(resolveSpaceSlug("uspto_patents"), "uspto_patents");
  assert.equal(resolveSpaceSlug("arxiv_papers"), "industry_technical_papers");
  assert.throws(() => resolveSpaceSlug("../bad"));
});

test("buildPublicSpaces lists primary-source and documentation Spaces", () => {
  const spaces = buildPublicSpaces("https://api.voxell.ai");
  assert.deepEqual(
    spaces.map((s) => s.id),
    [
      "sec_edgar_filings",
      "uspto_patents",
      "nasa_technical_reports",
      "industry_technical_papers",
      "voxell_forge_docs",
    ],
  );
});

test("validateCorpusId rejects path traversal", () => {
  assert.equal(validateCorpusId("eng_docs_v2"), "eng_docs_v2");
  assert.throws(() => validateCorpusId("../secret"));
});

test("normalizeAgentDocuments accepts {name,text}, {title,content}, and {url}", () => {
  const docs = normalizeAgentDocuments([
    { name: "a.md", text: "Body A" },
    { title: "b.md", content: "Body B" },
    { url: "https://voxell.ai/llms.txt" },
  ]);
  assert.equal(docs.length, 3);
  assert.throws(() => normalizeAgentDocuments([]));
  assert.throws(() => normalizeAgentDocuments([{ name: "empty.md" }]));
});

test("ForgeClient.embed fails closed with ForgeError(401) when FORGE_API_KEY is unset", async () => {
  const client = new ForgeClient({
    apiKey: "",
    baseUrl: "https://api.voxell.ai",
    disableGrantStore: true,
  });
  await assert.rejects(
    () => client.embed({ input: "hello" }),
    (e: unknown) => e instanceof ForgeError && e.status === 401,
  );
});
