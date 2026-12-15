import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import ts from "typescript";
import { defaultResourceLoginContent } from "../lib/resource-login-content";

const require = createRequire(import.meta.url);
function load(path: string, modules: Record<string, any>, globals = {}) {
  const exports: Record<string, any> = {};
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports, Buffer, File, crypto: globalThis.crypto, require: (name: string) => name in modules ? modules[name] : require(name), ...globals });
  return exports;
}

test("locked page fetches only public documents and never serializes private document data", async () => {
  let access = false, privateReads = 0;
  const page = load("../app/partner/resources/page.tsx", {
    "./resource-library.css": {},
    "@/app/partner/resources/resource-access-panel": { ResourceAccessPanel: "panel" },
    "@/lib/partner-resource-access": { hasResourceAccessSession: async () => access },
    "@/lib/services/resource-service": {
      listPublicResources: async () => [{ id: "public", title: "Public guide", filePath: "PUBLIC" }],
      listPublishedResources: async () => { privateReads++; return [{ id: "secret", title: "Private contract", filePath: "SECRET" }]; }
    },
    "@/lib/site-content": Object.fromEntries(["getResourceLoginContent", "getCatalogueContent", "getNavbarContent", "getWhatsAppSettings"].map(name => [name, async () => ({ content: {} })]))
  });
  const locked = await page.default({ searchParams: Promise.resolve({ access: "anything" }) });
  assert.equal(privateReads, 0);
  assert.equal(locked.props.publicResources[0].title, "Public guide");
  assert.equal(locked.props.publicResources[0].filePath, undefined);
  assert.equal(locked.props.partnerResources.length, 0);
  access = true;
  const unlocked = await page.default();
  assert.equal(privateReads, 1);
  assert.equal(unlocked.props.partnerResources[0].title, "Private contract");
  assert.equal(unlocked.props.partnerResources[0].filePath, undefined);
});

test("public documents remain visible alongside the inline partner password form", () => {
  const panel = load("../app/partner/resources/resource-access-panel.tsx", {
    react: { ...React, useState: (value: any) => [value, () => {}], useActionState: () => [{ ok: false }, () => {}, false], useEffect() {} },
    "next/navigation": { useRouter: () => ({ refresh() {} }) },
    "@/app/partner/resources/actions": { unlockResourcesAction() {} }
  });
  const element = panel.ResourceAccessPanel({ publicResources: [{ id: "public", title: "Public guide", description: "" }], partnerResources: [], hasAccess: false, content: defaultResourceLoginContent, contactUrl: "https://wa.me/9601234567" });
  const all: any[] = [];
  function visit(node: any) { if (Array.isArray(node)) node.forEach(visit); else if (node?.props) { all.push(node); visit(node.props.children); } }
  visit(element);
  assert.equal(all.some(node => node.props.className === "rl-login"), true);
  assert.equal(all.some(node => node.props.className === "rl-backdrop"), false);
  assert.equal(all.some(node => node.props.className === "rl-search"), true);
});

test("access tokens reject tampering, old anonymous grants, missing keys, expired and revoked sessions", async () => {
  const env = { SUPABASE_SERVICE_ROLE_KEY: "private-test-key", NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co" };
  let cookie = "", active = true;
  const access = load("../lib/partner-resource-access.ts", {
    "server-only": {}, "@/lib/env": { env },
    "next/headers": { cookies: async () => ({ get: () => ({ value: cookie }) }) },
    "@/lib/services/resource-permission-service": { getActiveResourceGrant: async () => active ? { agentId: "partner", resourceIds: [] } : null }
  });
  const grant = { agentId: "12345678-1234-1234-1234-123456789abc", passwordVersion: "a".repeat(64) };
  cookie = access.createResourceAccessToken(grant);
  assert.equal(await access.hasResourceAccessSession(), true);
  assert.equal(access.verifyResourceAccessToken(cookie + ".extra"), false);
  assert.equal(access.verifyResourceAccessToken(cookie + "x"), false);
  const signed = (payload: any) => {
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return encoded + "." + require("node:crypto").createHmac("sha256", env.SUPABASE_SERVICE_ROLE_KEY).update(encoded).digest("base64url");
  };
  assert.equal(access.verifyResourceAccessToken(signed({ scope: "partner_resources", exp: Date.now() + 60000 })), false);
  assert.equal(access.verifyResourceAccessToken(signed({ ...grant, scope: "partner_resources", exp: Date.now() - 1 })), false);
  active = false;
  assert.equal(await access.hasResourceAccessSession(), false);
  env.SUPABASE_SERVICE_ROLE_KEY = "";
  assert.equal(await access.hasResourceAccessSession(), false);
  assert.throws(() => access.createResourceAccessToken(grant));
});

test("document listing and ID lookup enforce session and partner assignments", async () => {
  let session: any = null, reads = 0;
  const records = [{ id: "public", status: "published", access_level: "public", audience_type: "all_partners" },
    { id: "all", status: "published", access_level: "partner", audience_type: "all_partners" },
    { id: "mine", status: "published", access_level: "partner", audience_type: "selected_partners" },
    { id: "other", status: "published", access_level: "partner", audience_type: "selected_partners" },
    { id: "draft", status: "draft", access_level: "public", audience_type: "all_partners" }];
  const query = () => { const filters: Record<string, string> = {}; const builder: any = {
    eq: (key: string, value: string) => { filters[key] = value; return builder; },
    order: () => builder,
    range: async (from: number, to: number) => { reads++; return { data: records.filter((row: any) => Object.entries(filters).every(([key, value]) => row[key] === value)).slice(from, to + 1) }; }
  }; return builder; };
  const service = load("../lib/services/resource-service.ts", {
    "@/lib/partner-resource-access": { getResourceAccessSession: async () => session },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => ({ from: () => ({ select: query }) }) },
    "@/lib/auth/require-admin": {}, "@/lib/storage/resource-files": {}
  });
  assert.equal((await service.listPublishedResources()).length, 0);
  assert.equal(reads, 0);
  assert.equal(JSON.stringify((await service.listPublicResources()).map((r: any) => r.id)), JSON.stringify(["public"]));
  assert.equal((await service.getPublishedResource("public")).id, "public");
  assert.equal(await service.getPublishedResource("all"), null);
  session = { resourceIds: ["mine"] };
  assert.equal(JSON.stringify((await service.listPublishedResources()).map((r: any) => r.id)), JSON.stringify(["all", "mine"]));
  assert.equal((await service.getPublishedResource("public")).id, "public");
  assert.equal(await service.getPublishedResource("other"), null);
  assert.equal(await service.getPublishedResource("draft"), null);
});

test("public file routes download without a password while private IDs stay locked", async () => {
  let signed = 0, streamed = 0, allowPrivate = false;
  class ResponseResult {
    body: any;
    headers: any;
    constructor(body: any, options: any) { this.body = body; this.headers = options.headers; }
    static redirect(url: URL, options: any) { return { url: String(url), headers: options?.headers }; }
  }
  const route = load("../app/partner/resources/[id]/route.ts", {
    "next/server": { NextResponse: ResponseResult },
    "@/lib/services/resource-service": {
      getPublishedResource: async (id: string) => id === "public" ? { id, title: "Public guide", filePath: "files/public.pdf", accessLevel: "public" }
        : id === "private" && allowPrivate ? { id, title: "Private guide", filePath: "files/private.pdf", accessLevel: "partner" } : null,
      createProtectedResourceUrl: async () => { signed++; return "https://signed.example/public.pdf"; }
    },
    "@/lib/storage/resource-files": { streamPrivateResourceFile: async () => { streamed++; return { body: "secret bytes", headers: new Headers({ "Cache-Control": "private, no-store" }) }; } }
  }, { URL });
  const request = { url: "https://testing.example/partner/resources/public", nextUrl: new URL("https://testing.example/partner/resources/public?mode=download") };
  const publicResult = await route.GET(request, { params: Promise.resolve({ id: "public" }) });
  assert.equal(publicResult.url, "https://signed.example/public.pdf");
  assert.equal(signed, 1);
  const privateResult = await route.GET(request, { params: Promise.resolve({ id: "private" }) });
  assert.match(privateResult.url, /access=required/);
  assert.equal(signed, 1);
  assert.equal(streamed, 0);
  allowPrivate = true;
  const unlocked = await route.GET(request, { params: Promise.resolve({ id: "private" }) });
  assert.equal(unlocked.body, "secret bytes");
  assert.equal(unlocked.headers.get("Cache-Control"), "private, no-store");
  assert.equal(streamed, 1);
  assert.equal(signed, 1);
});

test("resource uploads accept public or partner visibility only", async () => {
  const saved: any[] = [];
  const actions = load("../app/admin/resources/actions.ts", {
    "next/cache": { revalidatePath() {} },
    "@/lib/auth/require-admin": { requireAdmin: async () => {} },
    "@/lib/services/resource-service": { saveResource: async (input: any) => saved.push(input) }
  });
  const form = new FormData();
  form.set("title", "Public guide");
  form.set("filePath", "files/public.pdf");
  form.set("status", "published");
  form.set("accessLevel", "public");
  assert.match((await actions.saveResourceAction(undefined, form)).message, /successfully/);
  assert.equal(saved[0].accessLevel, "public");
  form.set("accessLevel", "partner");
  await actions.saveResourceAction(undefined, form);
  assert.equal(saved[1].accessLevel, "partner");
  form.set("accessLevel", "invalid");
  assert.match((await actions.saveResourceAction(undefined, form)).error, /Choose public or partner/);
  assert.equal(saved.length, 2);
});

test("private file signing rejects public, external, signed and traversal URLs", async () => {
  const calls: any[] = [];
  const files = load("../lib/storage/resource-files.ts", {
    "server-only": {}, "@/lib/env": { env: { NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co" } },
    "@/lib/storage/site-assets": { validateSiteAssetFile() {} },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => ({ storage: { from: (bucket: string) => ({ createSignedUrl: async (...args: any[]) => { calls.push([bucket, ...args]); return { data: { signedUrl: "https://signed.example/file" } }; } }) } }) }
  });
  for (const value of ["https://elsewhere.test/a.pdf", "https://test.supabase.co/storage/v1/object/public/site-assets/a.pdf", "https://test.supabase.co/storage/v1/object/sign/partner-resources/files/a.pdf", "../files/a.pdf", "files/../a.pdf", "files/a.pdf?token=123"]) {
    await assert.rejects(files.signedResourceFile(value));
  }
  assert.equal(calls.length, 0);
  assert.equal(await files.signedResourceFile("files/a.pdf", "Private guide"), "https://signed.example/file");
  assert.equal(calls[0][0], "partner-resources");
  assert.equal(calls[0][2], 60);
  assert.equal(calls[0][3].download, "Private guide");
});

test("private file stream keeps the storage credential and URL on the server", async () => {
  const requests: any[] = [];
  const files = load("../lib/storage/resource-files.ts", {
    "server-only": {},
    "@/lib/env": { env: { NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "server-secret" } },
    "@/lib/storage/site-assets": {},
    "@/lib/resource-folder-import": { documentContentType: () => "application/pdf" },
    "@/lib/supabase/admin": {}
  }, {
    Headers,
    fetch: async (url: string, options: any) => {
      requests.push({ url, options });
      return { ok: true, body: "pdf stream", headers: new Headers({ "content-length": "100" }) };
    }
  });
  const file = await files.streamPrivateResourceFile("files/secret.pdf", "Secret offer.pdf", false);
  assert.equal(file.body, "pdf stream");
  assert.equal(requests[0].options.headers.Authorization, "Bearer server-secret");
  assert.match(requests[0].url, /\/object\/authenticated\/partner-resources\/files\/secret\.pdf$/);
  assert.equal(file.headers.get("Cache-Control"), "private, no-store");
  assert.equal(file.headers.get("Content-Disposition"), "inline; filename*=UTF-8''Secret%20offer.pdf");
  assert.equal(file.headers.get("Content-Length"), "100");
  await assert.rejects(files.streamPrivateResourceFile("../secret.pdf", "Secret offer.pdf", false));
  assert.equal(requests.length, 1);
});

test("legacy documents move to private storage without changing resource IDs or permissions", async () => {
  const events: string[] = [];
  const rows = [{ id: "document", title: "Partner contract", file_path: "https://test.supabase.co/public/contract.pdf", audience_type: "selected_partners", status: "published" }];
  const supabase = {
    from: () => ({ select: () => { const builder: any = { order: () => builder, range: async () => ({ data: rows }) }; return builder; }, update: (patch: any) => ({ eq: () => ({ select: async () => { events.push("update:" + Object.keys(patch)); return { data: [{ id: "document" }] }; } }) }) }),
    storage: { from: (bucket: string) => ({ copy: async (_: string, path: string, options: any) => { events.push("copy:" + bucket + ":" + options.destinationBucket); assert.equal(path, "files/document.pdf"); return {}; }, remove: async () => { events.push("remove:" + bucket); return {}; } }) }
  };
  const service = load("../lib/services/resource-service.ts", {
    "@/lib/auth/require-admin": { requireAdmin: async () => events.push("admin") },
    "@/lib/partner-resource-access": {}, "@/lib/supabase/admin": { createSupabaseAdminClient: () => supabase },
    "@/lib/storage/resource-files": { RESOURCE_FILE_BUCKET: "partner-resources", legacyPublicResourcePath: () => "contract.pdf", ensurePrivateResourceBucket: async () => supabase }
  });
  const resources = await service.listAdminResources();
  assert.deepEqual(events, ["admin", "copy:site-assets:partner-resources", "update:file_path", "remove:site-assets"]);
  assert.equal(resources[0].id, "document");
  assert.equal(resources[0].audienceType, "selected_partners");
  assert.equal(resources[0].filePath, "files/document.pdf");
});

test("delete feedback completes before the removed row can unmount, including failures", async () => {
  const finished: any[] = [];
  let wrapped: any;
  const form = load("../components/admin/action-feedback.tsx", {
    react: { ...React, useActionState: (action: any) => { wrapped = action; return [undefined, action]; } },
    "next/navigation": {}, "@/components/admin/submit-button": {},
    "@/components/admin/admin-action-feedback": { useAdminActionFeedback: () => ({ startAction: () => "action-id", finishAction: (id: string, result: any) => { assert.equal(id, "action-id"); finished.push(result); }, dismissAction() {} }) }
  });
  for (const result of [{ message: "Resource deleted successfully." }, { error: "Could not delete resource." }]) {
    form.ActionForm({ action: async () => result, idleLabel: "Delete", pendingLabel: "Deleting" });
    await wrapped(undefined, new FormData());
    assert.equal(finished.at(-1).title, result.message || result.error);
    assert.equal(finished.at(-1).status, result.error ? "error" : "success");
  }
});
