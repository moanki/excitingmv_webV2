"use client";

import { useActionState, useState } from "react";
import { ActionMessage } from "@/components/admin/action-feedback";
import { MediaField, type MediaLibraryItem } from "@/components/media-field";
import type { ResourceLoginContent } from "@/lib/resource-login-content";
import { saveResourceLoginAction } from "./actions";

export function ResourceLoginForm({ content, library }: { content: ResourceLoginContent; library: MediaLibraryItem[] }) {
  const [values, setValues] = useState(content);
  const [state, action, pending] = useActionState(saveResourceLoginAction, undefined);
  function field(key: keyof ResourceLoginContent, title: string) {
    return <label className="field" key={key}>{title}
      <input name={key} value={String(values[key])} onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} maxLength={2000} />
    </label>;
  }
  return <form action={action} onReset={(event) => event.preventDefault()} className="stack">
    <fieldset className="panel stack" disabled={pending}>
      <legend>Login window</legend>
      <div className="form-grid">
        {field("title", "Heading")}{field("description", "Supporting text")}
        {field("passwordLabel", "Password field label")}{field("passwordPlaceholder", "Password placeholder")}
        {field("submitLabel", "Unlock button")}{field("pendingLabel", "Button while validating")}
        {field("invalidPasswordMessage", "Incorrect password message")}{field("closeLabel", "Close button label")}
        {field("contactLabel", "WhatsApp contact link text")}{field("whatsappNumber", "WhatsApp number override")}
        {field("rememberLabel", "Remember me label")}
      </div>
      <p className="field__help">Leave the WhatsApp number blank to use the website’s existing WhatsApp link. Remember me keeps access for up to six hours.</p>
      <label className="admin-checkbox-inline"><input type="checkbox" name="rememberEnabled" checked={values.rememberEnabled} onChange={(event) => setValues((current) => ({ ...current, rememberEnabled: event.target.checked }))} /> Show Remember me</label>
      <MediaField label="Island photo" inputName="imageUrl" fileName="resourceLoginPhoto" accept="image/png,image/jpeg,image/webp"
        value={values.imageUrl} onChange={(imageUrl) => setValues((current) => ({ ...current, imageUrl }))} library={library}
        helper="Choose a portrait-friendly island photo. Leave blank to use the current catalogue photo." folder="resources/login" />
      {field("imageAlt", "Photo description")}
      <MediaField label="Logo on photo" inputName="logoUrl" fileName="resourceLoginLogo" accept="image/png,image/jpeg,image/webp,image/svg+xml"
        value={values.logoUrl} onChange={(logoUrl) => setValues((current) => ({ ...current, logoUrl }))} library={library}
        helper="Leave blank to use the website’s white logo." folder="resources/login" />
      {field("logoAlt", "Logo description")}
    </fieldset>
    <fieldset className="panel stack" disabled={pending}>
      <legend>Unlocked resource library</legend>
      <div className="form-grid">
        {field("libraryTitle", "Library heading")}{field("libraryDescription", "Library introduction")}
        {field("searchPlaceholder", "Search placeholder")}{field("documentLabel", "Document column")}
        {field("resortLabel", "Resort column")}{field("updatedLabel", "Updated column")}
        {field("actionsLabel", "Actions column")}{field("previewLabel", "Preview button")}
        {field("downloadLabel", "Download button")}{field("emptyLabel", "Empty search message")}
        {field("countLabel", "Document count text")}{field("libraryNote", "Table footer note")}
        {field("supportPrompt", "Support prompt")}{field("supportLabel", "Support link text")}
      </div>
      <p className="field__help">Use {"{count}"} and {"{total}"} in the document count text.</p>
    </fieldset>
    <fieldset className="panel stack" disabled={pending}>
      <legend>Footer and colors</legend>
      <div className="form-grid">
        {field("copyright", "Copyright text — supports {year}")}{field("privacyLabel", "Privacy link label")}
        {field("privacyHref", "Privacy link destination")}{field("termsLabel", "Terms link label")}{field("termsHref", "Terms link destination")}
        {([["backdropColor", "Page background"], ["panelColor", "Panel background"], ["textColor", "Text color"], ["accentColor", "Accent and buttons"]] as const).map(([key, label]) =>
          <label className="field" key={key}>{label}<input type="color" name={key} value={values[key]} onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} /></label>)}
      </div>
    </fieldset>
    <div className="admin-form-actions">
      <button className="button-muted" type="submit" name="intent" value="draft" disabled={pending}>{pending ? "Saving…" : "Save Draft"}</button>
      <button className="button" type="submit" name="intent" value="publish" disabled={pending}>{pending ? "Saving…" : "Save & Publish"}</button>
    </div>
    <ActionMessage state={state} />
  </form>;
}
