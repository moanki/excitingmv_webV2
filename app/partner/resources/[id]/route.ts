import { NextRequest, NextResponse } from "next/server";

import { createProtectedResourceUrl, getPublishedResource } from "@/lib/services/resource-service";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const resource = await getPublishedResource(id);
  if (!resource) {
    return NextResponse.redirect(new URL("/partner/resources?access=required", request.url), { headers: { "Cache-Control": "private, no-store" } });
  }

  const mode = request.nextUrl.searchParams.get("mode") === "download" ? "download" : "view";
  try {
    const protectedUrl = await createProtectedResourceUrl(resource, mode);
    return NextResponse.redirect(protectedUrl, { headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch {
    return new NextResponse("Document unavailable. Please contact our team.", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
}

