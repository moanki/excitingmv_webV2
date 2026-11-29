import { getResourceLoginContent, getCatalogueContent, getNavbarContent } from "@/lib/site-content";
import { listSiteAssets } from "@/lib/storage/site-assets";
import { ResourceLoginForm } from "./form";
import "../team/team-settings.css";

export default async function ResourcesLoginSettingsPage() {
  const [{ content }, library, { content: catalogue }, { content: navbar }] = await Promise.all([
    getResourceLoginContent("draft"), listSiteAssets(), getCatalogueContent("resorts"), getNavbarContent()
  ]);
  return <ResourceLoginForm content={content} library={library} defaultImage={catalogue.heroImageUrl}
    defaultLogo={navbar.whiteLogoUrl || navbar.primaryLogoUrl} />;
}
