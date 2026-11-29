import Link from "next/link";
import { ResourcePermissionsTable } from "@/components/admin/resource-permissions-table";
import { listResourcePermissions } from "@/lib/services/resource-permission-service";

export default async function AdminResourcePermissionsPage() {
  return <div className="stack">
    <div className="admin-page-actions"><Link className="button-muted" href="/admin/resource-permissions/login-page">Resources Login Page</Link></div>
    <ResourcePermissionsTable permissions={await listResourcePermissions()} />
  </div>;
}
