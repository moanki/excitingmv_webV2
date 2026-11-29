"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/admin/action-feedback";
import { defaultResourceLoginContent, resourceLoginKey, resourceLoginSchema } from "@/lib/resource-login-content";
import { saveSiteSettingDraft } from "@/lib/site-content";

export async function saveResourceLoginAction(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const input = Object.fromEntries(Object.keys(defaultResourceLoginContent).map((key) => [key, formData.get(key) ?? ""]));
    const content = resourceLoginSchema.parse({ ...input, rememberEnabled: formData.get("rememberEnabled") === "on" });
    const publish = formData.get("intent") === "publish";
    await saveSiteSettingDraft(resourceLoginKey, defaultResourceLoginContent, content, publish);
    revalidatePath("/admin/resource-permissions/login-page");
    if (publish) revalidatePath("/partner/resources");
    return { message: publish ? "Resources login page published." : "Resources login page draft saved." };
  } catch (error) {
    if (error instanceof z.ZodError) return { error: `${error.issues[0].path.join(" ")} — ${error.issues[0].message}` };
    return { error: error instanceof Error ? error.message : "Could not save the resources login page." };
  }
}
