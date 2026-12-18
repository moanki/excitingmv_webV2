import "server-only";

import { getResourceAccessSession } from "@/lib/partner-resource-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type LinkRow = {
  id: string;
  label: string;
  destination_url: string;
  active: boolean;
  sort_order: number;
};

export type ResourceLinkButton = Pick<LinkRow, "id" | "label" | "active"> & {
  sortOrder: number;
  hasUrl: boolean;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateDestination(value: string) {
  if (value.length > 2048) throw new Error("The link URL is too long.");
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("Enter a full HTTPS URL."); }
  if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username || url.password ||
      url.hostname === "localhost" || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(url.hostname))
    throw new Error("Enter a public HTTPS URL without embedded credentials.");
  return url.toString();
}

export async function listAdminResourceLinkButtons(): Promise<ResourceLinkButton[]> {
  const { data, error } = await createSupabaseAdminClient().from("resource_link_buttons")
    .select("id,label,destination_url,active,sort_order").order("sort_order").order("created_at");
  if (error) throw new Error("Partner link buttons could not be loaded.");
  return ((data ?? []) as LinkRow[]).map((row) => ({
    id: row.id, label: row.label, active: row.active, sortOrder: row.sort_order, hasUrl: Boolean(row.destination_url)
  }));
}

export async function listPartnerResourceLinkButtons() {
  if (!await getResourceAccessSession()) return [];
  const { data, error } = await createSupabaseAdminClient().from("resource_link_buttons")
    .select("id,label").eq("active", true).order("sort_order").order("created_at");
  if (error) throw new Error("Partner link buttons could not be loaded.");
  return data ?? [];
}

export async function getPartnerResourceLinkDestination(id: string) {
  if (!uuid.test(id) || !await getResourceAccessSession()) return null;
  const { data, error } = await createSupabaseAdminClient().from("resource_link_buttons")
    .select("destination_url").eq("id", id).eq("active", true).maybeSingle();
  if (error || !data) return null;
  try { return validateDestination(data.destination_url); } catch { return null; }
}

export async function saveResourceLinkButton(input: {
  id?: string; label: string; destination?: string; active: boolean; sortOrder: number;
}) {
  const label = input.label.trim();
  if (!label || label.length > 120) throw new Error("Enter a button label of up to 120 characters.");
  if (!Number.isSafeInteger(input.sortOrder) || input.sortOrder < -10000 || input.sortOrder > 10000)
    throw new Error("Choose an order between -10000 and 10000.");
  const destination = input.destination?.trim();
  const supabase = createSupabaseAdminClient();
  if (input.id) {
    if (!uuid.test(input.id)) throw new Error("Invalid button ID.");
    const patch = { label, active: input.active, sort_order: input.sortOrder,
      ...(destination ? { destination_url: validateDestination(destination) } : {}), updated_at: new Date().toISOString() };
    const { data, error } = await supabase.from("resource_link_buttons").update(patch).eq("id", input.id).select("id");
    if (error || !data?.length) throw new Error("The button could not be updated.");
  } else {
    if (!destination) throw new Error("Enter a link URL for the new button.");
    const { error } = await supabase.from("resource_link_buttons").insert({
      label, destination_url: validateDestination(destination), active: input.active, sort_order: input.sortOrder
    });
    if (error) throw new Error("The button could not be added.");
  }
}
