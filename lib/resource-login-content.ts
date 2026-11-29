import { z } from "zod";
import { safeMediaUrlError } from "@/lib/validations";

const text = z.string().trim().max(2000);
const label = z.string().trim().min(1).max(180);
const image = text.refine((value) => !safeMediaUrlError(value), "Enter a valid HTTPS image URL.");
const href = text.refine((value) => {
  if (!value || (value.startsWith("/") && !value.startsWith("//"))) return true;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password; }
  catch { return false; }
}, "Enter a site path or full HTTP or HTTPS URL.");
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a six-digit hex color.");

export const resourceLoginSchema = z.object({
  title: label, description: text, passwordLabel: label, passwordPlaceholder: label,
  submitLabel: label, pendingLabel: label, invalidPasswordMessage: label,
  contactLabel: label, whatsappNumber: text.refine((value) => !value || /^[+\d\s()-]+$/.test(value) && value.replace(/\D/g, "").length >= 5, "Enter a valid WhatsApp number."),
  rememberEnabled: z.boolean(), rememberLabel: label, closeLabel: label,
  imageUrl: image, imageAlt: text, logoUrl: image, logoAlt: label,
  copyright: text, privacyLabel: text, privacyHref: href, termsLabel: text, termsHref: href,
  backdropColor: color, panelColor: color, textColor: color, accentColor: color,
  libraryTitle: label, libraryDescription: text, searchPlaceholder: label,
  documentLabel: label, resortLabel: label, updatedLabel: label, actionsLabel: label,
  previewLabel: label, downloadLabel: label, emptyLabel: label, countLabel: label,
  libraryNote: text, supportPrompt: text, supportLabel: label
});

export type ResourceLoginContent = z.infer<typeof resourceLoginSchema>;
export const resourceLoginKey = "site.resourceLogin";
export const defaultResourceLoginContent: ResourceLoginContent = {
  title: "Partner Resource Library", description: "", passwordLabel: "Resource Password",
  passwordPlaceholder: "Enter your password", submitLabel: "Unlock resources", pendingLabel: "Validating…",
  invalidPasswordMessage: "Incorrect password. Please check the password provided by our team.",
  contactLabel: "Forgot password? Contact the partner", whatsappNumber: "",
  rememberEnabled: true, rememberLabel: "Remember me", closeLabel: "Close resource login",
  imageUrl: "", imageAlt: "An island in the Maldives", logoUrl: "", logoAlt: "Exciting Maldives",
  copyright: "© {year} Exciting Maldives", privacyLabel: "Privacy policy", privacyHref: "/privacy-policy",
  termsLabel: "Terms of service", termsHref: "",
  backdropColor: "#f4f6f5", panelColor: "#ffffff", textColor: "#153d40", accentColor: "#08777b",
  libraryTitle: "Partner Resource Library",
  libraryDescription: "Everything you need to know, share and sell our resorts — all in one place.",
  searchPlaceholder: "Search by resort or document", documentLabel: "Document name", resortLabel: "Resort",
  updatedLabel: "Last updated", actionsLabel: "Actions", previewLabel: "Preview document",
  downloadLabel: "Download document", emptyLabel: "No documents found.",
  countLabel: "Showing {count} of {total} documents", libraryNote: "Resources for travel partners",
  supportPrompt: "Can’t find what you’re looking for?", supportLabel: "Contact partner support"
};
