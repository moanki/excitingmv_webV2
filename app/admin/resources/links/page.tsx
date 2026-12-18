import Link from "next/link";

import { requireAdminRole } from "@/lib/auth/require-admin";
import { listAdminResourceLinkButtons } from "@/lib/services/resource-link-buttons";
import { ResourceLinkButtonEditor } from "./resource-link-button-editor";
import "./resource-link-buttons.css";

export default async function ResourceLinkButtonsPage() {
  await requireAdminRole(["super_admin", "admin", "content_manager"]);
  const buttons = await listAdminResourceLinkButtons();
  return <section className="stack admin-list-page">
    <div className="admin-page-header"><div className="admin-page-header__content">
      <Link href="/admin/resources" className="admin-back-link">Back to Resource Library</Link>
      <h1 className="section-title">Partner link buttons</h1>
      <p>Buttons appear after a partner enters the resource password. Saved URLs remain hidden here.</p>
    </div></div>
    <ResourceLinkButtonEditor buttons={buttons} />
  </section>;
}
