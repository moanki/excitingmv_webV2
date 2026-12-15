import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getResourceAccessSession } from "@/lib/partner-resource-access";
import { ensurePrivateResourceBucket, legacyPublicResourcePath, resourceStoragePath, signedResourceFile, RESOURCE_FILE_BUCKET } from "@/lib/storage/resource-files";
import type { PublishStatus, ResourceAudience } from "@/lib/types";

export type ResourceRecord = {
  id: string;
  title: string;
  description: string;
  filePath: string;
  resourceType: string;
  audienceType: ResourceAudience;
  accessLevel: "public" | "partner";
  status: PublishStatus;
  sortOrder: number;
  createdAt?: string;
  resortName?: string;
  fileSizeBytes?: number | null;
  updatedAt?: string;
  folderPath: string;
};

type ResourceRow = {
  id: string;
  title: string;
  description: string | null;
  file_path: string;
  resource_type: string | null;
  audience_type: ResourceAudience;
  access_level: "public" | "partner";
  status: PublishStatus;
  sort_order: number;
  created_at: string;
  resort_name: string;
  file_size_bytes: number | null;
  updated_at: string | null;
  folder_path: string;
};

function mapResourceRow(row: ResourceRow): ResourceRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    filePath: row.file_path,
    resourceType: row.resource_type ?? "",
    audienceType: row.audience_type,
    accessLevel: row.access_level,
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    resortName: row.resort_name ?? "",
    fileSizeBytes: row.file_size_bytes,
    updatedAt: row.updated_at ?? undefined,
    folderPath: row.folder_path ?? ""
  };
}

async function queryResources(accessLevel?: "public" | "partner") {
  const supabase = createSupabaseAdminClient();
  let query = supabase
    .from("resources")
    .select("id,title,description,file_path,resource_type,audience_type,access_level,status,sort_order,created_at,resort_name,file_size_bytes,updated_at,folder_path");
  if (accessLevel) query = query.eq("status", "published").eq("access_level", accessLevel);
  const rows: ResourceRow[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await query.order("sort_order").order("created_at").order("id").range(from, from + 499);
    if (error) throw error;
    rows.push(...((data ?? []) as ResourceRow[]));
    if (!data || data.length < 500) break;
  }
  return rows.map(mapResourceRow);
}

export async function listAdminResources() {
  await requireAdmin();
  const resources = await queryResources();
  // Existing uploads used the public media bucket. Keep their IDs and permissions while moving the files.
  for (const resource of resources) {
    const oldPath = legacyPublicResourcePath(resource.filePath);
    if (!oldPath) continue;
    const supabase = await ensurePrivateResourceBucket();
    const path = `files/${resource.id}.${oldPath.split(".").pop()}`;
    const copy = await supabase.storage.from("site-assets").copy(oldPath, path, { destinationBucket: RESOURCE_FILE_BUCKET });
    if (copy.error && !/already exists|duplicate/i.test(copy.error.message)) throw copy.error;
    const updated = await supabase.from("resources").update({ file_path: path }).eq("file_path", resource.filePath).select("id");
    if (updated.error || !updated.data?.length) throw updated.error || new Error("Document changed during protection. Please retry.");
    const removed = await supabase.storage.from("site-assets").remove([oldPath]);
    if (removed.error) {
      await supabase.from("resources").update({ file_path: resource.filePath }).in("id", updated.data.map((row) => row.id));
      throw new Error("Could not remove the public document copy. Please retry.");
    }
    for (const row of resources) if (row.filePath === resource.filePath && row !== resource) row.filePath = path;
    resource.filePath = path;
  }
  return resources;
}

export async function listResources() {
  return listPublishedResources();
}

export async function listPublicResources() {
  return queryResources("public");
}

export async function listPublishedResources() {
  const session = await getResourceAccessSession();
  if (!session) return [];
  const resources = await queryResources("partner");
  return resources.filter((resource) => resource.audienceType === "all_partners" || session.resourceIds.includes(resource.id));
}

export async function getPublishedResource(id: string) {
  const publicResource = (await listPublicResources()).find((resource) => resource.id === id);
  if (publicResource) return publicResource;
  return (await listPublishedResources()).find((resource) => resource.id === id) ?? null;
}

export async function createProtectedResourceUrl(resource: ResourceRecord, mode: "view" | "download") {
  return signedResourceFile(resource.filePath, mode === "download" ? resource.title : undefined);
}

export async function saveResource(input: {
  id?: string;
  title: string;
  description: string;
  filePath: string;
  resourceType: string;
  audienceType: ResourceAudience;
  accessLevel: "public" | "partner";
  status: PublishStatus;
  sortOrder: number;
  resortName?: string;
  fileSizeBytes?: number | null;
  folderPath?: string;
}) {
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase.from("resources").upsert({
    id: input.id,
    title: input.title,
    description: input.description,
    file_path: resourceStoragePath(input.filePath),
    resource_type: input.resourceType,
    audience_type: input.audienceType,
    access_level: input.accessLevel,
    status: input.status,
    sort_order: input.sortOrder,
    ...(input.resortName !== undefined ? { resort_name: input.resortName } : {}),
    ...(input.fileSizeBytes !== undefined ? { file_size_bytes: input.fileSizeBytes } : {}),
    ...(input.folderPath !== undefined ? { folder_path: input.folderPath } : {}),
    updated_at: new Date().toISOString()
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteResource(id: string) {
  if (!id || id.startsWith("sample-")) {
    return;
  }

  const supabase = createSupabaseAdminClient();
  const { error } = await supabase.from("resources").delete().eq("id", id);

  if (error) {
    throw new Error(error.message);
  }
}
