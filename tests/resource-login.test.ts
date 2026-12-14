import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { defaultResourceLoginContent, resourceLoginSchema } from "../lib/resource-login-content";

test("resource login content validates image, legal links, colors and the optional WhatsApp override", () => {
  assert.equal(resourceLoginSchema.parse(defaultResourceLoginContent).whatsappNumber, "");
  for (const field of ["imageUrl", "logoUrl", "privacyHref", "termsHref"]) {
    assert.equal(resourceLoginSchema.safeParse({ ...defaultResourceLoginContent, [field]: "javascript:alert(1)" }).success, false);
  }
  assert.equal(resourceLoginSchema.safeParse({ ...defaultResourceLoginContent, whatsappNumber: "not a number" }).success, false);
  assert.equal(resourceLoginSchema.safeParse({ ...defaultResourceLoginContent, accentColor: "red" }).success, false);
});

test("remember me controls cookie persistence while the existing access token lifetime stays six hours", async () => {
  const setCookies: any[] = [];
  let valid = true;
  const exports: Record<string, any> = {};
  const modules: Record<string, any> = {
    "next/cache": { revalidatePath() {} },
    "next/headers": { cookies: async () => ({ set: (...args: any[]) => setCookies.push(args) }) },
    "@/lib/partner-resource-access": { createResourceAccessToken: () => "token", RESOURCE_ACCESS_COOKIE: "resource", RESOURCE_ACCESS_MAX_AGE_SECONDS: 21600 },
    "@/lib/services/resource-permission-service": { validateActiveResourcePassword: async () => valid }
  };
  const source = readFileSync(new URL("../app/partner/resources/actions.ts", import.meta.url), "utf8");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { exports, require: (name: string) => modules[name], process: { env: { NODE_ENV: "production" } } });
  const form = new FormData();
  form.set("resourcePassword", "secret");
  form.set("rememberChoice", "present");
  assert.equal((await exports.unlockResourcesAction({ ok: false }, form)).ok, true);
  assert.equal(setCookies[0][2].maxAge, undefined);
  assert.equal(setCookies[0][2].httpOnly, true);
  assert.equal(setCookies[0][2].secure, true);
  form.set("rememberAccess", "on");
  await exports.unlockResourcesAction({ ok: false }, form);
  assert.equal(setCookies[1][2].maxAge, 21600);
  form.delete("rememberChoice");
  await exports.unlockResourcesAction({ ok: false }, form);
  assert.equal(setCookies[2][2].maxAge, 21600);
  valid = false;
  assert.equal((await exports.unlockResourcesAction({ ok: false }, form)).ok, false);
  assert.equal(setCookies.length, 3);
});

test("public documents and partner login share one page; private documents stay hidden until access", () => {
  const require = createRequire(import.meta.url);
  const exports: Record<string, any> = {};
  const modules: Record<string, any> = {
    react: { ...React, useActionState: () => [{ ok: false }, "/unlock", false] },
    "next/navigation": { useRouter: () => ({ refresh() {} }) },
    "next/link": { default: ({ children, ...props }: any) => React.createElement("a", props, children) },
    "@/app/partner/resources/actions": { unlockResourcesAction() {} }
  };
  const source = readFileSync(new URL("../app/partner/resources/resource-access-panel.tsx", import.meta.url), "utf8");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports, require: (name: string) => modules[name] ?? require(name) });
  const props = {
    content: { ...defaultResourceLoginContent, imageUrl: "https://example.com/island.jpg" },
    publicResources: [{ id: "public", title: "Public guide", description: "", resourceType: "PDF", resortName: "", updatedAt: "2026-11-29T00:00:00Z", fileSizeBytes: 2097152 }],
    partnerResources: [],
    contactUrl: "https://wa.me/9601234567", hasAccess: false
  };
  const locked = renderToStaticMarkup(React.createElement(exports.ResourceAccessPanel, props));
  assert.doesNotMatch(locked, /role="dialog"/);
  assert.match(locked, /Public guide/);
  assert.match(locked, /Log in to see partner resources and documents/);
  assert.match(locked, /\/partner\/resources\/public\?mode=download/);
  assert.match(locked, /island\.jpg/);
  assert.match(locked, /href="https:\/\/wa.me\/9601234567"/);
  assert.match(locked, /name="rememberAccess"/);
  assert.doesNotMatch(locked, /Private contract/);
  const unlocked = renderToStaticMarkup(React.createElement(exports.ResourceAccessPanel, { ...props, hasAccess: true,
    partnerResources: [{ id: "document", title: "Private contract", description: "", resourceType: "PDF", resortName: "Test resort", updatedAt: "2026-11-29T00:00:00Z", fileSizeBytes: 2097152 }] }));
  assert.doesNotMatch(unlocked, /role="dialog"/);
  assert.match(unlocked, /Private contract/);
  assert.doesNotMatch(unlocked, /<th>Resort<\/th>|data-label="Resort"|Test resort/);
  assert.match(unlocked, /2.0 MB/);
  assert.match(unlocked, /29 Nov 2026/);
  assert.match(unlocked, /\/partner\/resources\/document\?mode=view/);
  assert.match(unlocked, /\/partner\/resources\/document\?mode=download/);
});

test("Team-style resource settings submit every editable value even when advanced panels are closed", () => {
  const require = createRequire(import.meta.url);
  const exports: Record<string, any> = {};
  const modules: Record<string, any> = {
    react: { ...React, useActionState: () => [undefined, "/save", false] },
    "next/link": { default: ({ children, ...props }: any) => React.createElement("a", props, children) },
    "@/components/admin/action-feedback": { ActionMessage: () => null },
    "@/components/media-field": { MediaField: ({ inputName, value }: any) => React.createElement("input", { name: inputName, value, type: "hidden" }) },
    "@/lib/image-urls": { optimizedImageUrl: (url: string) => url },
    "./actions": { saveResourceLoginAction() {} }
  };
  const source = readFileSync(new URL("../app/admin/settings/resources-login/form.tsx", import.meta.url), "utf8");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports, require: (name: string) => modules[name] ?? require(name) });
  const html = renderToStaticMarkup(React.createElement(exports.ResourceLoginForm, {
    content: defaultResourceLoginContent, library: [], defaultImage: "https://example.com/island.jpg", defaultLogo: "https://example.com/logo.png"
  }));
  for (const key of Object.keys(defaultResourceLoginContent)) assert.ok(html.includes(`name="${key}"`), key);
  assert.match(html, /class="te-save-bar"/);
  assert.match(html, /Password labels and messages/);
  assert.match(html, /Table labels and messages/);
  assert.doesNotMatch(html, /<details[^>]* open/);
  assert.match(html, /island\.jpg/);
});
