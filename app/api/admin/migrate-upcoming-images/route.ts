import { createHash } from "node:crypto";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { requireAdminRole } from "@/lib/auth/require-admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { UPCOMING_SETTING_KEY } from "@/lib/upcoming-resorts";

export const runtime = "nodejs";
export const maxDuration = 300;

const projectUrl = "https://rlbdzvblntcnyxhzlvll.supabase.co";
const bucket = "site-assets";
const folder = "media-library/resorts/upcoming";

const images = [
  ["aman", "aman-maldives-render.webp", "https://pvzqhnjxzwwbqohkqeeb.supabase.co/storage/v1/object/public/site-assets/upcoming/aman-maldives-render.webp", "1b045eac87fa7eca8a4a09d829ad2d1294299dbbef5e8f56c58ef3defd372574", "image/webp"],
  ["aura", "aura-maldives.png", "https://cdn.prod.website-files.com/699d9ac34dd84c28c2a332b8/69a5cdf7417b31f724f6f8ea_AURA-MALDIVES.png", "86bd46ccba626a303d667a71411f0e366797f93f0ad133eb4cfcdcae9930f0a8", "image/png"],
  ["baccarat", "baccarat-maldives-mansion.jpg", "https://pvzqhnjxzwwbqohkqeeb.supabase.co/storage/v1/object/public/site-assets/upcoming/baccarat-maldives-mansion.jpg", "72a62fd041844fdf6e7a3d41edffc2f6ba3c1771f40fd88f3e387ddb131faa86", "image/jpeg"],
  ["bvlgari", "bvlgari-resort-ranfushi-2.jpg", "https://resortlife.travel/bvlgari-resort-ranfushi-2.jpg", "7a3dc345ad04ee1a7e21f49055dc105bf88269a4dbdbdba9d47aeb75f01f0c60", "image/jpeg"],
  ["capella", "capella-maldives-render.jpg", "https://pvzqhnjxzwwbqohkqeeb.supabase.co/storage/v1/object/public/site-assets/upcoming/capella-maldives-render.jpg", "f05ec6ca0ec4d52f21b59214855f20f5ee401d386ad66d0a9d04cc293574e069", "image/jpeg"],
  ["hyatt", "hyatt-aerial.jpg", "https://newsroom.hyatt.com/download/Aerial%2Bview%2Bof%2BHyatt%2BRegency%2BSamarafushi%2BMaldives.jpg", "7dfedbbc127b3cfa49f74f43f77b63677c34a2853211a301210dc5a94df34f04", "image/jpeg"],
  ["mandarin", "mandarin-oriental-bolidhuffaru-render.jpg", "https://pvzqhnjxzwwbqohkqeeb.supabase.co/storage/v1/object/public/site-assets/upcoming/mandarin-oriental-bolidhuffaru-render.jpg", "38a61eb0bb94dc09681f2503c41bd8fbe9f57fa82432579882f13c9046bae2ce", "image/jpeg"],
  ["mondrian", "mondrian-hero.jpg", "https://mondrianhotels.com/wp-content/uploads/sites/34/2025/02/mondrian-maldives-hero-aerial-villas.jpg", "6c852fdcd6923ebdfec074d6c03fcf152f13587a3fa1c1402d850b3968b92bd3", "image/jpeg"],
  ["nammos", "nammos-aerial.jpg", "https://images.prismic.io/nammmoshotels/PuHGDhcNtbK3sZNs_Nammos-resort-Maldives-island-birds-eye-view.png?fm=jpg&q=80", "887a2a4c30e215e401052c57aa90e618990312618bbfd158ce0117aac15474d3", "image/jpeg"],
  ["nobu", "nobu-maldives.jpg", "https://excitingmv.com/upcoming-import/nobu-maldives.jpg", "41378b7c5343fd72a4fd6ab7c21318a899fb1f70bd11ff3e6f701e4621ec1968", "image/jpeg"],
  ["rosewood", "rosewood-ranfaru.jpg", "https://excitingmv.com/upcoming-import/rosewood-ranfaru.jpg", "a3113166674cb168bea8308ccde5b90452868e134f74c1047db59b832f0b2cba", "image/jpeg"],
  ["ulifushi", "ulifushi-hero.jpg", "https://excitingmv.com/upcoming-import/ulifushi-hero.jpg", "c7ae48dd6c22a5a32cc7bb826c5dc5a707eec4590e3a10287b387d0490a65d73", "image/jpeg"],
] as const;

async function authorize() {
  await requireAdminRole(["super_admin"]);
  if (new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://invalid.example").hostname !== new URL(projectUrl).hostname)
    throw new Error("This import is restricted to the production Supabase project.");
}

export async function GET() {
  try { await authorize(); }
  catch (cause) { return new Response(cause instanceof Error ? cause.message : "Not found", { status: 403 }); }
  return new Response(`<html><body><h1>Import 12 upcoming resort images</h1><p>Uploads property-matched images to production storage and attaches them to the published and draft calendar.</p><form method="post"><button type="submit">Import images</button></form></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function POST() {
  try {
    await authorize();
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase.from("site_settings").select("value").eq("key", UPCOMING_SETTING_KEY).single();
    if (error || !data?.value?.draft?.resorts || !data.value.published?.resorts) throw new Error("Calendar setting is missing.");
    const value = data.value;
    const ids = new Set<string>(images.map(([id]) => id));
    for (const mode of ["draft", "published"] as const) {
      const entries = value[mode].resorts.filter((entry: { id: string }) => ids.has(entry.id));
      if (entries.length !== images.length || entries.some((entry: { imageUrl?: string }) => entry.imageUrl))
        throw new Error(`${mode} calendar changed or already has images. No setting was changed.`);
    }
    const uploaded = new Map<string, string>();
    for (const [id, name, source, expectedHash, contentType] of images) {
      const response = await fetch(source, { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store", signal: AbortSignal.timeout(120000) });
      if (!response.ok) throw new Error(`${id} source returned HTTP ${response.status}.`);
      const bytes = Buffer.from(await response.arrayBuffer());
      const hash = createHash("sha256").update(bytes).digest("hex");
      if (hash !== expectedHash) throw new Error(`${id} source changed. No setting was changed.`);
      const path = `${folder}/${name}`;
      const payload = id === "hyatt" ? await sharp(bytes).resize({ width: 1800, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer() : bytes;
      const upload = await supabase.storage.from(bucket).upload(path, payload, { contentType, upsert: true, cacheControl: "31536000" });
      if (upload.error) throw new Error(`${id} upload failed: ${upload.error.message}`);
      uploaded.set(id, `${projectUrl}/storage/v1/object/public/${bucket}/${path}`);
    }
    const next = structuredClone(value);
    for (const mode of ["draft", "published"] as const)
      for (const entry of next[mode].resorts) if (uploaded.has(entry.id)) entry.imageUrl = uploaded.get(entry.id);
    next.updatedAt = new Date().toISOString();
    const result = await supabase.from("site_settings").update({ value: next }).eq("key", UPCOMING_SETTING_KEY)
      .eq("value->>updatedAt", String(value.updatedAt ?? "")).select("key");
    if (result.error || result.data?.length !== 1) throw new Error("Calendar changed during import. Images uploaded but calendar was not modified.");
    revalidatePath("/");
    revalidatePath("/upcoming-resorts");
    revalidatePath("/admin/upcoming-resorts");
    return new Response(`Imported and published ${uploaded.size} production images.`, { headers: { "Content-Type": "text/plain" } });
  } catch (cause) {
    return new Response(cause instanceof Error ? cause.message : "Import failed", { status: 500, headers: { "Content-Type": "text/plain" } });
  }
}
