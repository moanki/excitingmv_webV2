import { ResourceLibraryTable } from "@/app/admin/resources/resource-library-table";
import { listAdminResources } from "@/lib/services/resource-service";
import Link from "next/link";

export default async function AdminResourcesPage() {
  let resources;
  try {
    resources = await listAdminResources();
  } catch (error) {
    return <p className="admin-alert admin-alert--error">{error instanceof Error ? error.message : "Failed to load resources."}</p>;
  }

  return (
    <section className="stack">
      {resources.length ? (
        <><div className="admin-chip-row"><Link className="tbl-add" href="/admin/resources/links">Manage Partner Link Buttons</Link></div><ResourceLibraryTable resources={resources} /></>
      ) : (
        <div className="empty-state">
          <strong>No resources uploaded yet.</strong>
          <p><Link href="/admin/resources/import-folder">Import a document folder</Link>, <Link href="/admin/resources/new">upload one resource</Link>, or <Link href="/admin/resources/links">add a partner link button</Link>.</p>
        </div>
      )}
    </section>
  );
}
