import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireAdminJson } from "@/lib/auth/require-admin";
import { createSignedFolderDocumentUpload, ensurePrivateResourceBucket, resourceStoragePath, RESOURCE_FILE_BUCKET } from "@/lib/storage/resource-files";
import { validateDocumentFolder, validateDocumentName } from "@/lib/resource-folder-import";
import { saveResource } from "@/lib/services/resource-service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }
  const auth = await requireAdminJson();
  if (!auth.ok) return auth.response;
  if (Number(request.headers.get("content-length") ?? 0) > 8192) {
    return NextResponse.json({ ok: false, error: "Request is too large." }, { status: 413 });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  try {
    const filename = String(body.filename ?? "");
    const resourceType = validateDocumentName(filename);
    const folderPath = validateDocumentFolder(String(body.folderPath ?? ""));
    if (body.mode === "sign") {
      const data = await createSignedFolderDocumentUpload(filename);
      return NextResponse.json({ ok: true, data }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (body.mode !== "attach") return NextResponse.json({ ok: false, error: "Unsupported action." }, { status: 400 });
    if (body.accessLevel !== "public" && body.accessLevel !== "partner") {
      return NextResponse.json({ ok: false, error: "Choose public or private access." }, { status: 400 });
    }
    const accessLevel = body.accessLevel;
    const path = resourceStoragePath(String(body.path ?? ""));
    if (!path.endsWith(`.${filename.split(".").pop()!.toLowerCase()}`)) throw new Error("Uploaded file extension does not match the document.");
    const supabase = await ensurePrivateResourceBucket();
    const { data: file, error: fileError } = await supabase.storage.from(RESOURCE_FILE_BUCKET).info(path);
    if (fileError || !file || !file.size) throw new Error("The uploaded document was not found in private storage.");
    const existing = await supabase.from("resources").select("id,file_path,access_level").eq("folder_path", folderPath).eq("title", filename).limit(1);
    if (existing.error) throw existing.error;
    if (existing.data?.length) {
      if (existing.data[0].file_path === path && existing.data[0].access_level === accessLevel) return NextResponse.json({ ok: true, data: { filename, folderPath } });
      return NextResponse.json({ ok: false, error: "This folder already contains a document with that name." }, { status: 409 });
    }
    await saveResource({
      title: filename, description: "", filePath: path, resourceType,
      audienceType: "all_partners", accessLevel, status: "published", sortOrder: 0,
      resortName: folderPath.includes("/") ? folderPath.split("/").at(-1) : "", folderPath, fileSizeBytes: file.size
    });
    revalidatePath("/admin/resources");
    revalidatePath("/partner/resources");
    return NextResponse.json({ ok: true, data: { filename, folderPath } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Could not import document." }, { status: 400 });
  }
}
