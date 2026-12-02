"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  createResourceAccessToken,
  RESOURCE_ACCESS_COOKIE,
  RESOURCE_ACCESS_MAX_AGE_SECONDS
} from "@/lib/partner-resource-access";
import { validateActiveResourcePassword } from "@/lib/services/resource-permission-service";

export type ResourceUnlockState = {
  ok: boolean;
  error?: string;
};

export async function unlockResourcesAction(
  _previousState: ResourceUnlockState,
  formData: FormData
): Promise<ResourceUnlockState> {
  const password = String(formData.get("resourcePassword") ?? "").trim();

  try {
    const grant = await validateActiveResourcePassword(password);
    if (!grant) {
      return {
        ok: false,
        error: "Incorrect password. Please check the password provided by our team."
      };
    }

    const store = await cookies();
    const remember = formData.get("rememberChoice") !== "present" || formData.get("rememberAccess") === "on";
    store.set(RESOURCE_ACCESS_COOKIE, createResourceAccessToken(grant), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/partner/resources",
      ...(remember ? { maxAge: RESOURCE_ACCESS_MAX_AGE_SECONDS } : {})
    });

    revalidatePath("/partner/resources");

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Incorrect password. Please check the password provided by our team."
    };
  }
}

