import { NextRequest, NextResponse } from "next/server";

import { getPartnerResourceLinkDestination } from "@/lib/services/resource-link-buttons";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };
  const destination = await getPartnerResourceLinkDestination(id);
  if (!destination) return new NextResponse("Link unavailable. Enter the partner password to access it.", { status: 404, headers });
  return NextResponse.redirect(destination, { status: 302, headers });
}
