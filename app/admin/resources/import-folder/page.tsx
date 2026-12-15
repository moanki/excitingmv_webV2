import Link from "next/link";

import { listAdminResources } from "@/lib/services/resource-service";
import { ResourceFolderImporter } from "@/components/admin/resource-folder-importer";
import "./resource-folder-import.css";

export default async function ImportResourceFolderPage() {
  const resources = await listAdminResources();
  return <section className="stack">
    <div className="admin-page-header"><div className="admin-page-header__content">
      <Link href="/admin/resources" className="admin-back-link">Back to Resource Library</Link>
      <h1 className="section-title">Import document folder</h1>
      <p>Upload a complete folder of partner documents in three steps.</p>
    </div></div>
    <ResourceFolderImporter existing={resources.map(({ title, folderPath }) => ({ title, folderPath }))} />
  </section>;
}
