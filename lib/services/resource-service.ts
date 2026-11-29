import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { samplePartnerResources } from "@/lib/sample-data";
import { SITE_ASSET_BUCKET } from "@/lib/storage/site-assets";
import type { PublishStatus, ResourceAudience } from "@/lib/types";

export type ResourceRecord = {
  id: string;
  title: string;
  description: string;
  filePath: string;
  resourceType: string;
  audienceType: ResourceAudience;
  status: PublishStatus;
  sortOrder: number;
  createdAt?: string;
  resortName?: string;
  fileSizeBytes?: number | null;
  updatedAt?: string;
};

type ResourceRow = {
  id: string;
  title: string;
  description: string | null;
  file_path: string;
  resource_type: string | null;
  audience_type: ResourceAudience;
  status: PublishStatus;
  sort_order: number;
  created_at: string;
  resort_name: string;
  file_size_bytes: number | null;
  updated_at: string | null;
};

function fallbackResources(): ResourceRecord[] {
  return samplePartnerResources.map((item, index) => ({
    id: `sample-${index}`,
    title: item.title,
    description: "",
    filePath: "#",
    resourceType: item.kind,
    audienceType: item.audience,
    status: item.status,
    sortOrder: index
  }));
}

function mapResourceRow(row: ResourceRow): ResourceRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    filePath: row.file_path,
    resourceType: row.resource_type ?? "",
    audienceType: row.audience_type,
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    resortName: row.resort_name ?? "",
    fileSizeBytes: row.file_size_bytes,
    updatedAt: row.updated_at ?? undefined
  };
}

async function queryResources() {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("resources")
    .select("id,title,description,file_path,resource_type,audience_type,status,sort_order,created_at,resort_name,file_size_bytes,updated_at")
    .order("sort_order")
    .limit(200);
  if (error) throw error;
  return (data as ResourceRow[] | null)?.map(mapResourceRow) ?? [];
}

export async function listAdminResources() {
  return queryResources();
}

export async function listResources() {
  try {
    const resources = await queryResources();
    return resources.length ? resources : fallbackResources();
  } catch {
    return fallbackResources();
  }
}

export async function listPublishedResources() {
  const resources = await listResources();
  return resources.filter((resource) => resource.status === "published");
}

export async function getPublishedResource(id: string) {
  const resources = await listPublishedResources();
  return resources.find((resource) => resource.id === id) ?? null;
}

function storagePathFromResourceUrl(url: string) {
  try {
    const parsed = new URL(url);
    const publicMarker = `/object/public/${SITE_ASSET_BUCKET}/`;
    const signedMarker = `/object/sign/${SITE_ASSET_BUCKET}/`;
    const marker = parsed.pathname.includes(publicMarker) ? publicMarker : signedMarker;
    const index = parsed.pathname.indexOf(marker);

    if (index === -1) {
      return "";
    }

    return decodeURIComponent(parsed.pathname.slice(index + marker.length));
  } catch {
    return "";
  }
}

export async function createProtectedResourceUrl(resource: ResourceRecord, mode: "view" | "download") {
  if (!resource.filePath || resource.filePath === "#") {
    return "#";
  }

  const storagePath = storagePathFromResourceUrl(resource.filePath);
  if (!storagePath) {
    return resource.filePath;
  }

  const supabase = createSupabaseAdminClient();
  const signed = await supabase.storage.from(SITE_ASSET_BUCKET).createSignedUrl(
    storagePath,
    60 * 5,
    mode === "download" ? { download: resource.title } : undefined
  );

  if (signed.error || !signed.data?.signedUrl) {
    throw new Error(signed.error?.message ?? "Failed to create protected resource link.");
  }

  return signed.data.signedUrl;
}

export async function saveResource(input: {
  id?: string;
  title: string;
  description: string;
  filePath: string;
  resourceType: string;
  audienceType: ResourceAudience;
  status: PublishStatus;
  sortOrder: number;
  resortName?: string;
  fileSizeBytes?: number | null;
}) {
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase.from("resources").upsert({
    id: input.id,
    title: input.title,
    description: input.description,
    file_path: input.filePath,
    resource_type: input.resourceType,
    audience_type: input.audienceType,
    status: input.status,
    sort_order: input.sortOrder,
    ...(input.resortName !== undefined ? { resort_name: input.resortName } : {}),
    ...(input.fileSizeBytes !== undefined ? { file_size_bytes: input.fileSizeBytes } : {}),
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
