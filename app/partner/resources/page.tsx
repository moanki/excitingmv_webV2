import { ResourceAccessPanel } from "@/app/partner/resources/resource-access-panel";
import { hasResourceAccessSession } from "@/lib/partner-resource-access";
import { listPublishedResources } from "@/lib/services/resource-service";
import { getResourceLoginContent, getCatalogueContent, getNavbarContent, getWhatsAppSettings } from "@/lib/site-content";
import "./resource-library.css";

export default async function PartnerResourcesPage({
  searchParams
}: {
  searchParams: Promise<{ access?: string }>;
}) {
  const [resources, hasAccess, params, { content: login }, { content: catalogue }, { content: navbar }, { content: whatsApp }] = await Promise.all([
    listPublishedResources(),
    hasResourceAccessSession(),
    searchParams,
    getResourceLoginContent(),
    getCatalogueContent("resorts"),
    getNavbarContent(),
    getWhatsAppSettings()
  ]);

  const safeResources = resources.map(({ id, title, description, resourceType, audienceType, resortName, fileSizeBytes, updatedAt }) => ({
    id,
    title,
    description,
    resourceType,
    audienceType, resortName, fileSizeBytes, updatedAt
  }));
  const openOnLoad = !hasAccess && (!params.access || params.access === "required");

  const contactUrl = login.whatsappNumber ? `https://wa.me/${login.whatsappNumber.replace(/\D/g, "")}` : whatsApp.link;
  return <ResourceAccessPanel resources={safeResources} hasAccess={hasAccess} openOnLoad={openOnLoad}
    content={{ ...login, imageUrl: login.imageUrl || catalogue.heroImageUrl, logoUrl: login.logoUrl || navbar.whiteLogoUrl || navbar.primaryLogoUrl }}
    contactUrl={contactUrl} />;
}
