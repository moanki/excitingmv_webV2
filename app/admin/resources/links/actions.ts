"use server";

import { revalidatePath } from "next/cache";

import { requireAdminRole } from "@/lib/auth/require-admin";
import { saveResourceLinkButton } from "@/lib/services/resource-link-buttons";

export async function saveResourceLinkButtonAction(form: FormData): Promise<{ error?: string; message?: string }> {
  try {
    await requireAdminRole(["super_admin", "admin", "content_manager"]);
    const id = String(form.get("id") ?? "").trim() || undefined;
    await saveResourceLinkButton({
      id,
      label: String(form.get("label") ?? ""),
      destination: String(form.get("destination") ?? ""),
      active: form.get("active") === "on",
      sortOrder: Number(form.get("sortOrder") ?? 0)
    });
    revalidatePath("/admin/resources/links");
    revalidatePath("/partner/resources");
    return { message: id ? "Button updated." : "Button added." };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "The button could not be saved." };
  }
}
