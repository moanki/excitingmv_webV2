"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useActionState, useEffect, useState, type CSSProperties } from "react";
import { Download, Eye, FileText, Search } from "lucide-react";

import { unlockResourcesAction, type ResourceUnlockState } from "@/app/partner/resources/actions";
import type { ResourceRecord } from "@/lib/services/resource-service";
import type { ResourceLoginContent } from "@/lib/resource-login-content";

type DisplayResource = Pick<ResourceRecord, "id" | "title" | "description" | "resourceType" | "resortName" | "fileSizeBytes" | "updatedAt" | "folderPath">;
type Props = { publicResources: DisplayResource[]; partnerResources: DisplayResource[]; partnerLinks: { id: string; label: string }[]; hasAccess: boolean; content: ResourceLoginContent; contactUrl: string };
const initialState: ResourceUnlockState = { ok: false };

function ResourceTable({ resources, total, content: c, emptyLabel }: { resources: DisplayResource[]; total: number; content: ResourceLoginContent; emptyLabel: string }) {
  const folders = new Map<string, DisplayResource[]>();
  for (const resource of resources) {
    const folder = resource.folderPath || "General documents";
    folders.set(folder, [...(folders.get(folder) ?? []), resource]);
  }
  return <div className="rl-table-shell">
    <table className="rl-table">
      <thead><tr><th>{c.documentLabel}</th><th>{c.updatedLabel}</th><th>{c.actionsLabel}</th></tr></thead>
      <tbody>{Array.from(folders.entries()).map(([folder, items]) => <Fragment key={folder}>
        {resources.some((resource) => resource.folderPath) && <tr className="rl-folder-row"><th colSpan={3} scope="colgroup">{folder.replaceAll("/", " / ")}</th></tr>}
        {items.map((resource) => <tr key={resource.id}>
        <td><div className="rl-document"><FileText size={20} aria-hidden="true" /><div><strong>{resource.title}</strong>
          <small>{resource.resourceType}{resource.fileSizeBytes != null ? ` · ${resource.fileSizeBytes >= 1024 * 1024 ? (resource.fileSizeBytes / (1024 * 1024)).toFixed(1) + " MB" : Math.round(resource.fileSizeBytes / 1024) + " KB"}` : ""}</small>
        </div></div></td>
        <td data-label={c.updatedLabel}>{resource.updatedAt && Number.isFinite(Date.parse(resource.updatedAt))
          ? <time dateTime={resource.updatedAt}>{new Date(resource.updatedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })}</time> : "—"}</td>
        <td><div className="rl-document-actions">
          <Link href={`/partner/resources/${resource.id}?mode=view`} target="_blank" rel="noopener noreferrer"><Eye size={16} aria-hidden="true" />{c.previewLabel}</Link>
          <Link className="rl-download" href={`/partner/resources/${resource.id}?mode=download`}><Download size={16} aria-hidden="true" />{c.downloadLabel}</Link>
        </div></td>
      </tr>)}
      </Fragment>)}</tbody>
    </table>
    {!resources.length && <p className="rl-empty" role="status">{emptyLabel}</p>}
    <div className="rl-table-footer"><span aria-live="polite">{c.countLabel.replaceAll("{count}", String(resources.length)).replaceAll("{total}", String(total))}</span></div>
  </div>;
}

export function ResourceAccessPanel({ publicResources, partnerResources, partnerLinks, hasAccess, content: c, contactUrl }: Props) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(unlockResourcesAction, initialState);
  const [query, setQuery] = useState("");
  useEffect(() => { if (state.ok) router.refresh(); }, [router, state.ok]);

  const needle = query.trim().toLocaleLowerCase();
  const matches = (resource: DisplayResource) => [resource.title, resource.resortName, resource.description, resource.folderPath].join(" ").toLocaleLowerCase().includes(needle);
  const filteredPublic = publicResources.filter(matches);
  const filteredPartners = partnerResources.filter(matches);
  const theme = { "--rl-backdrop": c.backdropColor, "--rl-panel": c.panelColor, "--rl-ink": c.textColor, "--rl-accent": c.accentColor } as CSSProperties;
  const copyright = c.copyright.replaceAll("{year}", String(new Date().getFullYear()));

  return <main className="resource-library-page" style={theme}>
    <header className="rl-heading"><h1>Resources &amp; Documents</h1><p>Browse and download public documents from Exciting Maldives.</p></header>
    <label className="rl-search"><Search size={18} aria-hidden="true" /><span className="rl-sr-only">{c.searchPlaceholder}</span>
      <input type="search" placeholder={c.searchPlaceholder} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <section aria-labelledby="rl-public-title">
      <h2 className="rl-section-title" id="rl-public-title">Public documents</h2>
      <ResourceTable resources={filteredPublic} total={publicResources.length} content={c} emptyLabel="No public documents available yet." />
    </section>
    <section className="rl-partner-section" aria-labelledby="rl-partner-title">
      <h2 className="rl-section-title" id="rl-partner-title">{c.libraryTitle}</h2>
      {hasAccess ? <><p className="rl-section-description">{c.libraryDescription}</p>
        {partnerLinks.length > 0 && <nav className="rl-partner-links" aria-label="Partner links">
          {partnerLinks.map((link) => <a key={link.id} href={`/partner/resources/links/${link.id}`} target="_blank" rel="noopener noreferrer">{link.label}</a>)}
        </nav>}
        <ResourceTable resources={filteredPartners} total={partnerResources.length} content={c} emptyLabel={c.emptyLabel} /></> : <>
        <p className="rl-section-description">Log in to see partner resources and documents.</p>
        <div className="rl-login">
          <div className="rl-photo">
            {c.imageUrl && <img className="rl-photo__image" src={c.imageUrl} alt={c.imageAlt} />}
            {c.logoUrl && <img className="rl-photo__logo" src={c.logoUrl} alt={c.logoAlt} />}
          </div>
          <div className="rl-login-body"><div className="rl-login-content">
            <h3>{c.title}</h3>{c.description && <p className="rl-description">{c.description}</p>}
            <form action={formAction} className="rl-login-form">
              <label className="rl-password"><span>{c.passwordLabel}</span>
                <input name="resourcePassword" type="password" autoComplete="current-password" placeholder={c.passwordPlaceholder} required aria-invalid={Boolean(state.error)} aria-describedby={state.error ? "rl-password-error" : undefined} /></label>
              <div className="rl-login-options"><a href={contactUrl} target="_blank" rel="noopener noreferrer">{c.contactLabel}</a>
                {c.rememberEnabled && <label className="rl-remember"><input type="hidden" name="rememberChoice" value="present" /><input type="checkbox" name="rememberAccess" />{c.rememberLabel}</label>}</div>
              {state.error && <p className="rl-error" role="alert" id="rl-password-error">{c.invalidPasswordMessage}</p>}
              <button className="rl-unlock" type="submit" disabled={isPending}>{isPending ? c.pendingLabel : c.submitLabel}</button>
            </form>
          </div><footer className="rl-login-footer"><span>{copyright}</span><nav aria-label="Legal">
            {c.privacyHref && c.privacyLabel && <Link href={c.privacyHref}>{c.privacyLabel}</Link>}
            {c.termsHref && c.termsLabel && <Link href={c.termsHref}>{c.termsLabel}</Link>}
          </nav></footer></div>
        </div>
      </>}
    </section>
    <footer className="rl-library-footer"><span>{c.supportPrompt} <a href={contactUrl} target="_blank" rel="noopener noreferrer">{c.supportLabel}</a></span><span>{copyright}</span></footer>
  </main>;
}
