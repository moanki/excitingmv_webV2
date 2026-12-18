"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { saveResourceLinkButtonAction } from "./actions";
import type { ResourceLinkButton } from "@/lib/services/resource-link-buttons";

function ButtonForm({ button, onSaved }: { button?: ResourceLinkButton; onSaved: () => void }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = event.currentTarget;
    const result = await saveResourceLinkButtonAction(new FormData(form));
    setBusy(false);
    setMessage(result.error ?? result.message ?? "");
    if (!result.error) {
      form.querySelector<HTMLInputElement>('input[name="destination"]')!.value = "";
      if (!button) form.reset();
      onSaved();
    }
  }

  return <form onSubmit={submit} className="panel resource-link-editor">
    {button && <input type="hidden" name="id" value={button.id} />}
    <div className="resource-link-editor__row">
      <label className="field"><span className="field__label">Button label</span><input className="admin-input" name="label" type="text" defaultValue={button?.label ?? ""} maxLength={120} required /></label>
      <label className="field"><span className="field__label">Display order</span><input className="admin-input" name="sortOrder" type="number" defaultValue={button?.sortOrder ?? 0} min={-10000} max={10000} required /></label>
      <label className="resource-link-editor__active"><input name="active" type="checkbox" defaultChecked={button?.active ?? true} /> Active</label>
    </div>
    <label className="field"><span className="field__label">Destination URL</span>
      <input className="admin-input" name="destination" type="password" autoComplete="new-password"
        placeholder={button ? "Leave blank to keep saved URL" : "https://example.com"} required={!button} maxLength={2048} />
    </label>
    <div className="resource-link-editor__footer">
      <button className="tbl-add" type="submit" disabled={busy}>{busy ? "Saving…" : button ? "Save button" : "Add button"}</button>
      {button?.hasUrl && <span className="admin-table-subtle">URL saved</span>}
      {message && <span role="status">{message}</span>}
    </div>
  </form>;
}

export function ResourceLinkButtonEditor({ buttons }: { buttons: ResourceLinkButton[] }) {
  const router = useRouter();
  return <div className="stack resource-link-list">
    <ButtonForm onSaved={() => router.refresh()} />
    {buttons.length > 0 && <><h2>Saved buttons</h2>{buttons.map((button) =>
      <ButtonForm key={button.id} button={button} onSaved={() => router.refresh()} />)}</>}
  </div>;
}
