import "server-only";

import { env } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateSiteAssetFile } from "@/lib/storage/site-assets";
import { documentContentType, validateDocumentName } from "@/lib/resource-folder-import";

export const RESOURCE_FILE_BUCKET = "partner-resources";

export function resourceStoragePath(value: string) {
  let path = value;
  if (/^https?:/i.test(value)) {
    const url = new URL(value);
    if (url.origin !== new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin) throw new Error("Upload the document to private resource storage.");
    const prefix = `/storage/v1/object/authenticated/${RESOURCE_FILE_BUCKET}/`;
    if (!url.pathname.startsWith(prefix)) throw new Error("Upload the document to private resource storage.");
    path = decodeURIComponent(url.pathname.slice(prefix.length));
  }
  if (!/^files\/[a-zA-Z0-9._-]+$/.test(path) || path.includes("..")) throw new Error("Invalid private document path.");
  return path;
}

export function resourceFileReference(path: string) {
  return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/authenticated/${RESOURCE_FILE_BUCKET}/${resourceStoragePath(path)}`;
}

export async function ensurePrivateResourceBucket() {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage.getBucket(RESOURCE_FILE_BUCKET);
  if (error && String(error.status) !== "404" && !/not found/i.test(error.message)) throw error;
  if (!data) {
    const result = await supabase.storage.createBucket(RESOURCE_FILE_BUCKET, { public: false });
    if (result.error && !/already exists/i.test(result.error.message)) throw result.error;
  } else if (data.public) {
    const result = await supabase.storage.updateBucket(RESOURCE_FILE_BUCKET, { public: false });
    if (result.error) throw result.error;
  }
  return supabase;
}

export async function uploadResourceFile(file: File) {
  validateSiteAssetFile(file);
  const supabase = await ensurePrivateResourceBucket();
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const path = `files/${crypto.randomUUID()}.${extension}`;
  const result = await supabase.storage.from(RESOURCE_FILE_BUCKET).upload(path, file, { contentType: file.type, cacheControl: "0", upsert: false });
  if (result.error) throw result.error;
  return resourceFileReference(path);
}

export async function createSignedResourceUpload(filename: string, contentType: string) {
  // Reuse the same validation as regular document uploads before issuing an upload token.
  validateSiteAssetFile(new File(["validation"], filename, { type: contentType }));
  const supabase = await ensurePrivateResourceBucket();
  const extension = filename.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const path = `files/${crypto.randomUUID()}.${extension}`;
  const signed = await supabase.storage.from(RESOURCE_FILE_BUCKET).createSignedUploadUrl(path, { upsert: false });
  if (signed.error || !signed.data) throw signed.error || new Error("Could not prepare private document upload.");
  return { ...signed.data, bucket: RESOURCE_FILE_BUCKET, publicUrl: resourceFileReference(path), contentType, metadata: { originalName: filename } };
}

export async function createSignedFolderDocumentUpload(filename: string) {
  validateDocumentName(filename);
  const supabase = await ensurePrivateResourceBucket();
  const extension = filename.split(".").pop()!.toLowerCase();
  const path = `files/${crypto.randomUUID()}.${extension}`;
  const signed = await supabase.storage.from(RESOURCE_FILE_BUCKET).createSignedUploadUrl(path, { upsert: false });
  if (signed.error || !signed.data) throw signed.error || new Error("Could not prepare private document upload.");
  return { bucket: RESOURCE_FILE_BUCKET, path, token: signed.data.token, contentType: documentContentType(filename) };
}

export async function signedResourceFile(value: string, download?: string) {
  const path = resourceStoragePath(value);
  const supabase = createSupabaseAdminClient();
  const result = await supabase.storage.from(RESOURCE_FILE_BUCKET).createSignedUrl(path, 60, download ? { download } : undefined);
  if (result.error || !result.data?.signedUrl) throw result.error || new Error("Document unavailable.");
  return result.data.signedUrl;
}

export async function streamPrivateResourceFile(value: string, filename: string, download: boolean) {
  const path = resourceStoragePath(value);
  if (!env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Resource storage is unavailable.");
  const url = `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/authenticated/${RESOURCE_FILE_BUCKET}/${path}`;
  const upstream = await fetch(url, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
    },
    cache: "no-store"
  });
  if (!upstream.ok || !upstream.body) throw new Error("Document unavailable.");
  const safeName = filename.replace(/[\r\n]/g, "").replace(/[\\/]/g, "_");
  let contentType = "application/octet-stream";
  try { contentType = documentContentType(safeName); } catch { /* Older resource types download safely. */ }
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": contentType,
    "Content-Disposition": `${download || contentType !== "application/pdf" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(safeName)}`,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  });
  const length = upstream.headers.get("content-length");
  if (length) headers.set("Content-Length", length);
  return { body: upstream.body, headers };
}

export function legacyPublicResourcePath(value: string) {
  try {
    const url = new URL(value);
    const prefix = "/storage/v1/object/public/site-assets/";
    if (url.origin !== new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin || !url.pathname.startsWith(prefix)) return null;
    return decodeURIComponent(url.pathname.slice(prefix.length));
  } catch {
    return null;
  }
}
