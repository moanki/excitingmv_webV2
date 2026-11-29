"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useActionState, useState } from "react";
import { ActionMessage } from "@/components/admin/action-feedback";
import { MediaField, type MediaLibraryItem } from "@/components/media-field";
import { optimizedImageUrl } from "@/lib/image-urls";
import type { ResourceLoginContent } from "@/lib/resource-login-content";
import { saveResourceLoginAction } from "./actions";

export function ResourceLoginForm({ content, library, defaultImage, defaultLogo }: {
  content: ResourceLoginContent;
  library: MediaLibraryItem[];
  defaultImage: string;
  defaultLogo: string;
}) {
  const [values, setValues] = useState(content);
  const [state, action, pending] = useActionState(saveResourceLoginAction, undefined);
  function field(key: keyof ResourceLoginContent, title: string, multiline = false) {
    const props = {
      name: key, value: String(values[key]), maxLength: 2000,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setValues((current) => ({ ...current, [key]: event.target.value }))
    };
    return <label className="field" key={key}>{title}
      {multiline ? <textarea {...props} rows={3} /> : <input {...props} />}
    </label>;
  }

  return <div className="team-editor">
    <header className="te-header">
      <h1>Resources Login Page</h1>
      <Link className="button-muted" href="/partner/resources" target="_blank" rel="noreferrer">View resources page</Link>
    </header>
    <form action={action} className="te-form" onReset={(event) => event.preventDefault()}>
      <fieldset className="te-fieldset" disabled={pending}>
        <div className="te-settings">
          <section className="te-section" aria-labelledby="rls-login">
            <div className="te-section-heading"><h2 id="rls-login">Login window</h2></div>
            <div className="te-section-body">
              {field("title", "Heading")}
              {field("description", "Supporting text", true)}
              {field("submitLabel", "Unlock button text")}
              <div className="te-page-preview" aria-label="Login heading preview">
                <strong>{values.title}</strong>
                {values.description && <p>{values.description}</p>}
              </div>
              <label className="te-checkbox"><input type="checkbox" name="rememberEnabled" checked={values.rememberEnabled}
                onChange={(event) => setValues((current) => ({ ...current, rememberEnabled: event.target.checked }))} /> Show Remember me</label>
              <details className="te-cta">
                <summary>Password labels and messages <ChevronDown size={14} aria-hidden="true" /></summary>
                <div className="te-fields">
                  {field("passwordLabel", "Password label")}{field("passwordPlaceholder", "Password placeholder")}
                  {field("pendingLabel", "Button while validating")}{field("rememberLabel", "Remember me label")}
                  {field("invalidPasswordMessage", "Incorrect password message")}{field("closeLabel", "Close button label")}
                </div>
              </details>
            </div>
          </section>
          <section className="te-section" aria-labelledby="rls-images">
            <div className="te-section-heading"><h2 id="rls-images">Photo and logo</h2></div>
            <div className="te-section-body">
              {(values.imageUrl || defaultImage) && <img className="te-banner-preview"
                src={optimizedImageUrl(values.imageUrl || defaultImage, { width: 800, height: 400, quality: 82 })}
                alt={values.imageAlt || "Resource login photo preview"} />}
              <MediaField label="Island photo" inputName="imageUrl" fileName="resourceLoginPhoto" accept="image/png,image/jpeg,image/webp"
                value={values.imageUrl} onChange={(imageUrl) => setValues((current) => ({ ...current, imageUrl }))} library={library}
                helper="Upload or choose a photo. Leave blank to use the resorts catalogue photo." folder="resources/login" />
              {(values.logoUrl || defaultLogo) && <div className="te-page-preview" style={{ background: values.accentColor }}>
                <img src={values.logoUrl || defaultLogo} alt={values.logoAlt} width={160} height={72} style={{ objectFit: "contain", maxWidth: "100%" }} />
              </div>}
              <MediaField label="Logo on photo" inputName="logoUrl" fileName="resourceLoginLogo" accept="image/png,image/jpeg,image/webp,image/svg+xml"
                value={values.logoUrl} onChange={(logoUrl) => setValues((current) => ({ ...current, logoUrl }))} library={library}
                helper="Leave blank to use the website’s white logo." folder="resources/login" />
              <details className="te-cta">
                <summary>Image descriptions <ChevronDown size={14} aria-hidden="true" /></summary>
                <div className="te-fields">{field("imageAlt", "Photo description")}{field("logoAlt", "Logo description")}</div>
              </details>
            </div>
          </section>
          <section className="te-section" aria-labelledby="rls-library">
            <div className="te-section-heading"><h2 id="rls-library">Resource library</h2></div>
            <div className="te-section-body">
              {field("libraryTitle", "Library heading")}
              {field("libraryDescription", "Introduction", true)}
              {field("searchPlaceholder", "Search placeholder")}
              <div className="te-fields">{field("previewLabel", "Preview button text")}{field("downloadLabel", "Download button text")}</div>
              <details className="te-cta">
                <summary>Table labels and messages <ChevronDown size={14} aria-hidden="true" /></summary>
                <div className="te-fields">
                  {field("documentLabel", "Document column")}{field("resortLabel", "Resort column")}
                  {field("updatedLabel", "Updated column")}{field("actionsLabel", "Actions column")}
                  {field("emptyLabel", "Empty search message")}{field("countLabel", "Document count text")}
                  {field("libraryNote", "Table footer note")}
                </div>
                <p className="field__help">Use {"{count}"} and {"{total}"} in the document count text.</p>
              </details>
            </div>
          </section>
          <section className="te-section" aria-labelledby="rls-support">
            <div className="te-section-heading"><h2 id="rls-support">WhatsApp and footer</h2></div>
            <div className="te-section-body">
              {field("contactLabel", "Login contact link text")}
              {field("whatsappNumber", "Custom WhatsApp number (optional)")}
              <p className="field__help">Leave blank to use the number in <Link href="/admin/settings/whatsapp">WhatsApp settings</Link>.</p>
              {field("supportPrompt", "Library support prompt")}{field("supportLabel", "Library support link text")}
              <details className="te-cta">
                <summary>Copyright and legal links <ChevronDown size={14} aria-hidden="true" /></summary>
                <div className="te-fields">
                  {field("copyright", "Copyright text")}
                  {field("privacyLabel", "Privacy link label")}{field("privacyHref", "Privacy link destination")}
                  {field("termsLabel", "Terms link label")}{field("termsHref", "Terms link destination")}
                </div>
                <p className="field__help">Use {"{year}"} for the current year. Leave a link destination blank to hide it.</p>
              </details>
            </div>
          </section>
        </div>
        <details className="te-section te-cta">
          <summary className="te-section-heading">Colors <ChevronDown size={14} aria-hidden="true" /></summary>
          <div className="te-section-body te-fields">
            {([["backdropColor", "Page background"], ["panelColor", "Panel background"], ["textColor", "Text color"], ["accentColor", "Buttons and accents"]] as const).map(([key, label]) =>
              <label className="field" key={key}>{label}<input type="color" name={key} value={values[key]}
                onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} /></label>)}
          </div>
        </details>
      </fieldset>
      <footer className="te-save-bar">
        <div className="te-save-feedback"><ActionMessage state={state} /></div>
        <div className="te-save-actions">
          <button className="admin-btn admin-btn--secondary" type="submit" name="intent" value="draft" disabled={pending}>{pending ? "Saving…" : "Save draft"}</button>
          <button className="admin-btn admin-btn--primary" type="submit" name="intent" value="publish" disabled={pending}>{pending ? "Saving…" : "Save & publish"}</button>
        </div>
      </footer>
    </form>
  </div>;
}
