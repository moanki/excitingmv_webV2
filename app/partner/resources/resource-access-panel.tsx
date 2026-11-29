"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Download, Eye, FileText, Search, X } from "lucide-react";

import { unlockResourcesAction, type ResourceUnlockState } from "@/app/partner/resources/actions";
import type { ResourceRecord } from "@/lib/services/resource-service";
import type { ResourceLoginContent } from "@/lib/resource-login-content";

type PublicResource = Pick<ResourceRecord, "id" | "title" | "description" | "resourceType" | "audienceType" | "resortName" | "fileSizeBytes" | "updatedAt">;

type Props = {
  resources: PublicResource[];
  hasAccess: boolean;
  openOnLoad: boolean;
  content: ResourceLoginContent;
  contactUrl: string;
};

const initialState: ResourceUnlockState = { ok: false };

export function ResourceAccessPanel({ resources, hasAccess, openOnLoad, content: c, contactUrl }: Props) {
  const router = useRouter();
  const titleId = useId();
  const descriptionId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(openOnLoad && !hasAccess);
  const [state, formAction, isPending] = useActionState(unlockResourcesAction, initialState);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (state.ok) {
      setIsModalOpen(false);
      router.refresh();
    }
  }, [router, state.ok]);

  useEffect(() => {
    if (!isModalOpen) {
      return;
    }

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => inputRef.current?.focus(), 0);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsModalOpen(false);
        return;
      }

      if (event.key !== "Tab" || !modalRef.current) {
        return;
      }

      const focusable = modalRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input:not([disabled]), select, [tabindex]:not([tabindex="-1"])'
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!first || !last) {
        return;
      }

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isModalOpen]);

  function requestAccess() {
    if (!hasAccess) {
      setIsModalOpen(true);
    }
  }

  const needle = query.trim().toLocaleLowerCase();
  const filtered = resources.filter((resource) => [resource.title, resource.resortName, resource.description].join(" ").toLocaleLowerCase().includes(needle));
  const theme = {
    "--rl-backdrop": c.backdropColor, "--rl-panel": c.panelColor,
    "--rl-ink": c.textColor, "--rl-accent": c.accentColor
  } as CSSProperties;
  const copyright = c.copyright.replaceAll("{year}", String(new Date().getFullYear()));

  return <main className="resource-library-page" style={theme}>
    <header className="rl-heading"><h1>{c.libraryTitle}</h1><p>{c.libraryDescription}</p></header>
    <label className="rl-search">
      <Search size={18} aria-hidden="true" />
      <span className="rl-sr-only">{c.searchPlaceholder}</span>
      <input type="search" placeholder={c.searchPlaceholder} value={query} onChange={(event) => setQuery(event.target.value)} />
    </label>
    <div className="rl-table-shell">
      <table className="rl-table">
        <thead><tr><th>{c.documentLabel}</th><th>{c.resortLabel}</th><th>{c.updatedLabel}</th><th>{c.actionsLabel}</th></tr></thead>
        <tbody>{filtered.map((resource) => <tr key={resource.id}>
          <td><div className="rl-document"><FileText size={20} aria-hidden="true" /><div><strong>{resource.title}</strong>
            <small>{resource.resourceType}{resource.fileSizeBytes != null ? ` · ${resource.fileSizeBytes >= 1024 * 1024 ? (resource.fileSizeBytes / (1024 * 1024)).toFixed(1) + " MB" : Math.round(resource.fileSizeBytes / 1024) + " KB"}` : ""}</small>
          </div></div></td>
          <td data-label={c.resortLabel}>{resource.resortName || "—"}</td>
          <td data-label={c.updatedLabel}>{resource.updatedAt && Number.isFinite(Date.parse(resource.updatedAt))
            ? <time dateTime={resource.updatedAt}>{new Date(resource.updatedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })}</time> : "—"}</td>
          <td><div className="rl-document-actions">{hasAccess ? <>
            <Link href={`/partner/resources/${resource.id}?mode=view`} target="_blank" rel="noopener noreferrer"><Eye size={16} aria-hidden="true" />{c.previewLabel}</Link>
            <Link className="rl-download" href={`/partner/resources/${resource.id}?mode=download`}><Download size={16} aria-hidden="true" />{c.downloadLabel}</Link>
          </> : <>
            <button type="button" onClick={requestAccess}><Eye size={16} aria-hidden="true" />{c.previewLabel}</button>
            <button className="rl-download" type="button" onClick={requestAccess}><Download size={16} aria-hidden="true" />{c.downloadLabel}</button>
          </>}</div></td>
        </tr>)}</tbody>
      </table>
      {!filtered.length && <p className="rl-empty" role="status">{c.emptyLabel}</p>}
      <div className="rl-table-footer"><span aria-live="polite">{c.countLabel.replaceAll("{count}", String(filtered.length)).replaceAll("{total}", String(resources.length))}</span><span>{c.libraryNote}</span></div>
    </div>
    <footer className="rl-library-footer"><span>{c.supportPrompt} <a href={contactUrl} target="_blank" rel="noopener noreferrer">{c.supportLabel}</a></span><span>{copyright}</span></footer>
    {isModalOpen && <div className="rl-backdrop" role="presentation" onMouseDown={() => setIsModalOpen(false)}>
      <div className="rl-login" role="dialog" aria-modal="true" aria-labelledby={titleId}
        aria-describedby={c.description ? descriptionId : undefined} ref={modalRef} onMouseDown={(event) => event.stopPropagation()}>
        <button className="rl-close" type="button" aria-label={c.closeLabel} onClick={() => setIsModalOpen(false)}><X size={20} aria-hidden="true" /></button>
        <div className="rl-photo">
          {c.imageUrl && <img className="rl-photo__image" src={c.imageUrl} alt={c.imageAlt} />}
          {c.logoUrl && <img className="rl-photo__logo" src={c.logoUrl} alt={c.logoAlt} />}
        </div>
        <div className="rl-login-body">
          <div className="rl-login-content">
            <h2 id={titleId}>{c.title}</h2>
            {c.description && <p id={descriptionId} className="rl-description">{c.description}</p>}
            <form action={formAction} className="rl-login-form">
              <label className="rl-password"><span>{c.passwordLabel}</span>
                <input name="resourcePassword" type="password" autoComplete="current-password" placeholder={c.passwordPlaceholder} ref={inputRef} required aria-invalid={Boolean(state.error)} aria-describedby={state.error ? "rl-password-error" : undefined} />
              </label>
              <div className="rl-login-options">
                <a href={contactUrl} target="_blank" rel="noopener noreferrer">{c.contactLabel}</a>
                {c.rememberEnabled && <label className="rl-remember"><input type="hidden" name="rememberChoice" value="present" /><input type="checkbox" name="rememberAccess" />{c.rememberLabel}</label>}
              </div>
              {state.error && <p className="rl-error" role="alert" id="rl-password-error">{c.invalidPasswordMessage}</p>}
              <button className="rl-unlock" type="submit" disabled={isPending}>{isPending ? c.pendingLabel : c.submitLabel}</button>
            </form>
          </div>
          <footer className="rl-login-footer"><span>{copyright}</span><nav aria-label="Legal">
            {c.privacyHref && c.privacyLabel && <Link href={c.privacyHref}>{c.privacyLabel}</Link>}
            {c.termsHref && c.termsLabel && <Link href={c.termsHref}>{c.termsLabel}</Link>}
          </nav></footer>
        </div>
      </div>
    </div>}
  </main>;
}
