import Link from "next/link";

import { listAdminResources } from "@/lib/services/resource-service";
import { ResourceFolderImporter } from "@/components/admin/resource-folder-importer";
import "./resource-folder-import.css";

export default async function ImportResourceFolderPage() {
  const resources = await listAdminResources();
  return <section className="stack resource-import-page">
    <header className="resource-import-heading">
      <h1>Import document folder</h1>
      <Link href="/admin/resources" className="admin-back-link">Back to Resource Library</Link>
    </header>
    <ResourceFolderImporter existing={resources.map(({ title, folderPath }) => ({ title, folderPath }))} />
  </section>;
}
