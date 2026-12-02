import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";

import { env } from "@/lib/env";
import { getActiveResourceGrant } from "@/lib/services/resource-permission-service";

export const RESOURCE_ACCESS_COOKIE = "emv_resource_access";
export const RESOURCE_ACCESS_MAX_AGE_SECONDS = 60 * 60 * 6;

type ResourceAccessPayload = {
  scope: "partner_resources";
  exp: number;
  agentId: string;
  passwordVersion: string;
};

function secret() {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Resource access signing key is unavailable.");
  return env.SUPABASE_SERVICE_ROLE_KEY;
}

function base64Url(value: string) {
  return Buffer.from(value).toString("base64url");
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);

  return left.length === right.length && timingSafeEqual(left, right);
}

export function createResourceAccessToken(grant: { agentId: string; passwordVersion: string }) {
  const payload: ResourceAccessPayload = {
    scope: "partner_resources",
    exp: Date.now() + RESOURCE_ACCESS_MAX_AGE_SECONDS * 1000,
    ...grant
  };
  const encoded = base64Url(JSON.stringify(payload));

  return `${encoded}.${sign(encoded)}`;
}

export function verifyResourceAccessToken(token?: string) {
  if (!token) {
    return false;
  }

  try {
    const [encoded, signature, extra] = token.split(".");
    if (!encoded || !signature || extra || !safeEqual(sign(encoded), signature)) return false;
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as ResourceAccessPayload;
    return payload.scope === "partner_resources" && Number.isFinite(payload.exp) && payload.exp > Date.now()
      && typeof payload.agentId === "string" && /^[0-9a-f-]{36}$/i.test(payload.agentId)
      && typeof payload.passwordVersion === "string" && /^[0-9a-f]{64}$/.test(payload.passwordVersion) ? payload : false;
  } catch {
    return false;
  }
}

export async function getResourceAccessSession() {
  try {
    const store = await cookies();
    const token = verifyResourceAccessToken(store.get(RESOURCE_ACCESS_COOKIE)?.value);
    return token ? await getActiveResourceGrant(token.agentId, token.passwordVersion) : null;
  } catch {
    return null;
  }
}

export async function hasResourceAccessSession() {
  return Boolean(await getResourceAccessSession());
}
