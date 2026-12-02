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

test("server never fetches or serializes document data for a locked visitor", async () => {
  let access = false, reads = 0;
  const page = load("../app/partner/resources/page.tsx", {
    "./resource-library.css": {},
    "@/app/partner/resources/resource-access-panel": { ResourceAccessPanel: "panel" },
    "@/lib/partner-resource-access": { hasResourceAccessSession: async () => access },
    "@/lib/services/resource-service": { listPublishedResources: async () => { reads++; return [{ id: "secret", title: "Private contract", filePath: "SECRET" }]; } },
    "@/lib/site-content": Object.fromEntries(["getResourceLoginContent", "getCatalogueContent", "getNavbarContent", "getWhatsAppSettings"].map(name => [name, async () => ({ content: {} })]))
  });
  const locked = await page.default({ searchParams: Promise.resolve({ access: "anything" }) });
  assert.equal(reads, 0);
  assert.equal(locked.props.resources.length, 0);
  assert.equal(locked.props.openOnLoad, true);
  access = true;
  const unlocked = await page.default();
  assert.equal(reads, 1);
  assert.equal(unlocked.props.resources[0].title, "Private contract");
  assert.equal(unlocked.props.resources[0].filePath, undefined);
});

test("closing with X, backdrop, or Escape returns home without revealing documents", () => {
  const effects: Array<() => any> = [], navigations: string[] = [];
  let keydown: (event: any) => void = () => {};
  const panel = load("../app/partner/resources/resource-access-panel.tsx", {
    react: { ...React, useId: () => "dialog", useRef: () => ({ current: null }), useState: (value: any) => [value, () => {}], useActionState: () => [{ ok: false }, () => {}, false], useEffect: (fn: () => any) => effects.push(fn) },
    "next/navigation": { useRouter: () => ({ replace: (path: string) => navigations.push(path), refresh() {} }) },
    "@/app/partner/resources/actions": { unlockResourcesAction() {} }
  }, { document: { activeElement: null, body: { style: { overflow: "" } }, addEventListener: (_: string, fn: any) => { keydown = fn; }, removeEventListener() {} }, HTMLElement: class {}, window: { setTimeout() {} } });
  const element = panel.ResourceAccessPanel({ resources: [{ title: "Secret" }], hasAccess: false, openOnLoad: true, content: defaultResourceLoginContent, contactUrl: "https://wa.me/9601234567" });
  const all: any[] = [];
  function visit(node: any) { if (Array.isArray(node)) node.forEach(visit); else if (node?.props) { all.push(node); visit(node.props.children); } }
  visit(element);
  assert.equal(all.some(node => node.type === "table"), false);
  all.find(node => node.props.className === "rl-close").props.onClick();
  all.find(node => node.props.className === "rl-backdrop").props.onMouseDown();
  effects.forEach(fn => fn());
  keydown({ key: "Escape", preventDefault() {} });
  assert.deepEqual(navigations, ["/", "/", "/"]);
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
  const records = [{ id: "all", status: "published", audience_type: "all_partners" }, { id: "mine", status: "published", audience_type: "selected_partners" }, { id: "other", status: "published", audience_type: "selected_partners" }, { id: "draft", status: "draft", audience_type: "all_partners" }];
  const service = load("../lib/services/resource-service.ts", {
    "@/lib/partner-resource-access": { getResourceAccessSession: async () => session },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => ({ from: () => ({ select: () => ({ order: () => ({ limit: async () => { reads++; return { data: records }; } }) }) }) }) },
    "@/lib/auth/require-admin": {}, "@/lib/storage/resource-files": {}
  });
  assert.equal((await service.listPublishedResources()).length, 0);
  assert.equal(reads, 0);
  session = { resourceIds: ["mine"] };
  assert.equal(JSON.stringify((await service.listPublishedResources()).map((r: any) => r.id)), JSON.stringify(["all", "mine"]));
  assert.equal(await service.getPublishedResource("other"), null);
  assert.equal(await service.getPublishedResource("draft"), null);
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

test("legacy documents move to private storage without changing resource IDs or permissions", async () => {
  const events: string[] = [];
  const rows = [{ id: "document", title: "Partner contract", file_path: "https://test.supabase.co/public/contract.pdf", audience_type: "selected_partners", status: "published" }];
  const supabase = {
    from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: rows }) }) }), update: (patch: any) => ({ eq: () => ({ select: async () => { events.push("update:" + Object.keys(patch)); return { data: [{ id: "document" }] }; } }) }) }),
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
