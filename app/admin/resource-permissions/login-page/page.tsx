import Link from "next/link";
import { getResourceLoginContent } from "@/lib/site-content";
import { listSiteAssets } from "@/lib/storage/site-assets";
import { ResourceLoginForm } from "./form";

export default async function ResourcesLoginSettingsPage() {
  const [{ content }, library] = await Promise.all([getResourceLoginContent("draft"), listSiteAssets()]);
  return <section className="stack">
    <Link className="admin-back-link" href="/admin/resource-permissions">Back to Resource Permissions</Link>
    <h1 className="section-title">Resources Login Page</h1>
    <ResourceLoginForm content={content} library={library} />
  </section>;
}
