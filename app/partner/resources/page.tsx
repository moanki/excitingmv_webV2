import { ResourceAccessPanel } from "@/app/partner/resources/resource-access-panel";
import { hasResourceAccessSession } from "@/lib/partner-resource-access";
import { listPublicResources, listPublishedResources } from "@/lib/services/resource-service";
import { listPartnerResourceLinkButtons } from "@/lib/services/resource-link-buttons";
import { getResourceLoginContent, getCatalogueContent, getNavbarContent, getWhatsAppSettings } from "@/lib/site-content";
import "./resource-library.css";

export default async function PartnerResourcesPage() {
  const [hasAccess, { content: login }, { content: catalogue }, { content: navbar }, { content: whatsApp }] = await Promise.all([
    hasResourceAccessSession(),
    getResourceLoginContent(),
    getCatalogueContent("resorts"),
    getNavbarContent(),
    getWhatsAppSettings()
  ]);
  const [publicResources, partnerResources, partnerLinks] = await Promise.all([
    listPublicResources(),
    hasAccess ? listPublishedResources() : Promise.resolve([]),
    hasAccess ? listPartnerResourceLinkButtons() : Promise.resolve([])
  ]);
  const safeResources = (resources: typeof publicResources) => resources.map(({ id, title, description, resourceType, resortName, fileSizeBytes, updatedAt, folderPath }) => ({
    id, title, description, resourceType, resortName, fileSizeBytes, updatedAt, folderPath
  }));

  const contactUrl = login.whatsappNumber ? `https://wa.me/${login.whatsappNumber.replace(/\D/g, "")}` : whatsApp.link;
  return <ResourceAccessPanel publicResources={safeResources(publicResources)} partnerResources={safeResources(partnerResources)} partnerLinks={partnerLinks} hasAccess={hasAccess}
    content={{ ...login, imageUrl: login.imageUrl || catalogue.heroImageUrl, logoUrl: login.logoUrl || navbar.whiteLogoUrl || navbar.primaryLogoUrl }}
    contactUrl={contactUrl} />;
}
