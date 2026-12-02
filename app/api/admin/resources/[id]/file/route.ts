import { NextRequest, NextResponse } from "next/server";

import { requireAdminJson } from "@/lib/auth/require-admin";
import { listAdminResources, createProtectedResourceUrl } from "@/lib/services/resource-service";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminJson();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const resource = (await listAdminResources()).find((item) => item.id === id);
  if (!resource) return new NextResponse("Document unavailable.", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const mode = request.nextUrl.searchParams.get("mode") === "download" ? "download" : "view";
  return NextResponse.redirect(await createProtectedResourceUrl(resource, mode), { headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
