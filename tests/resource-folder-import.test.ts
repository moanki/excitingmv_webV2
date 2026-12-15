import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

import { documentContentType, parseDocumentRelativePath, validateDocumentFolder, validateDocumentName } from "../lib/resource-folder-import";

const require = createRequire(import.meta.url);

test("folder importer preserves nested folders and accepts common documents, not active content", () => {
  assert.deepEqual(parseDocumentRelativePath("Resort Offers/Anantara/offer1.pdf"), {
    folderPath: "Resort Offers/Anantara", filename: "offer1.pdf", resourceType: "PDF"
  });
  for (const ext of ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "csv", "txt", "md", "odt", "ods", "odp", "rtf"]) {
    assert.ok(parseDocumentRelativePath(`Resort Offers/Anantara/offer.${ext}`).resourceType);
    assert.ok(documentContentType(`offer.${ext}`));
  }
  for (const path of ["Resort Offers/../offer.pdf", "Resort Offers/offer.html", "Resort Offers/offer.svg", "offer.pdf", "Resort Offers/offer.exe"]) {
    assert.throws(() => parseDocumentRelativePath(path));
  }
});

test("folder import requires admin and applies public or private access to nested documents", async () => {
  let authorized = false;
  let fileExists = false;
  let duplicate: { file_path: string; access_level: string } | null = null;
  const saved: any[] = [];
  const storage = { from: (bucket: string) => {
    assert.equal(bucket, "partner-resources");
    return { info: async () => fileExists ? { data: { size: 2048 }, error: null } : { data: null, error: new Error("missing") } };
  } };
  const supabase = { storage, from: () => ({ select: () => {
    const builder: any = { eq: () => builder, limit: async () => ({ data: duplicate ? [duplicate] : [], error: null }) };
    return builder;
  } }) };
  const modules: Record<string, any> = {
    "next/server": { NextResponse: { json: (payload: any, options: any) => ({ ...payload, status: options?.status ?? 200 }) } },
    "next/cache": { revalidatePath() {} },
    "@/lib/auth/require-admin": { requireAdminJson: async () => authorized ? { ok: true } : { ok: false, response: { status: 401 } } },
    "@/lib/storage/resource-files": {
      RESOURCE_FILE_BUCKET: "partner-resources", ensurePrivateResourceBucket: async () => supabase,
      resourceStoragePath: (path: string) => { if (!/^files\/[\w-]+\.pdf$/.test(path)) throw new Error("Invalid path"); return path; },
      createSignedFolderDocumentUpload: async () => ({ bucket: "partner-resources", path: "files/random.pdf", token: "signed" })
    },
    "@/lib/resource-folder-import": { documentContentType, parseDocumentRelativePath, validateDocumentFolder, validateDocumentName },
    "@/lib/services/resource-service": { saveResource: async (value: any) => saved.push(value) }
  };
  const exports: Record<string, any> = {};
  const source = readFileSync(new URL("../app/api/admin/resources/folder-import/route.ts", import.meta.url), "utf8");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { exports, URL, require: (name: string) => modules[name] ?? require(name) });
  const request = (body: any, origin = "https://testing.example") => ({
    url: "https://testing.example/api/admin/resources/folder-import",
    headers: new Headers({ origin }), json: async () => body
  });
  const body = { mode: "attach", filename: "offer1.pdf", folderPath: "Resort Offers/Anantara/2027", path: "files/random.pdf", accessLevel: "partner" };
  assert.equal((await exports.POST(request(body))).status, 401);
  authorized = true;
  assert.equal((await exports.POST(request(body, "https://attacker.example"))).status, 403);
  assert.equal((await exports.POST(request({ ...body, folderPath: "Resort Offers/.." }))).status, 400);
  assert.equal((await exports.POST(request({ ...body, accessLevel: "invalid" }))).status, 400);
  assert.equal((await exports.POST(request({ ...body, accessLevel: undefined }))).status, 400);
  assert.equal((await exports.POST(request(body))).status, 400);
  fileExists = true;
  duplicate = { file_path: "files/existing.pdf", access_level: "partner" };
  assert.equal((await exports.POST(request(body))).status, 409);
  duplicate = null;
  assert.equal((await exports.POST(request(body))).status, 200);
  assert.equal(saved.length, 1);
  assert.deepEqual([saved[0].folderPath, saved[0].accessLevel, saved[0].audienceType, saved[0].status, saved[0].fileSizeBytes],
    ["Resort Offers/Anantara/2027", "partner", "all_partners", "published", 2048]);
  assert.equal((await exports.POST(request({ ...body, filename: "guide.pdf", folderPath: "Public Guides/Anantara", accessLevel: "public" }))).status, 200);
  assert.equal(saved[1].accessLevel, "public");
  duplicate = { file_path: "files/random.pdf", access_level: "partner" };
  assert.equal((await exports.POST(request({ ...body, accessLevel: "public" }))).status, 409);
});
