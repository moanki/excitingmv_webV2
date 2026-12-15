"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, FileText, FolderOpen, LockKeyhole, UploadCloud } from "lucide-react";

import { publicEnv } from "@/lib/public-env";
import { parseDocumentRelativePath } from "@/lib/resource-folder-import";

type ImportRow = {
  file: File;
  relativePath: string;
  folderPath: string;
  filename: string;
  resourceType: string;
  selected: boolean;
  status: "ready" | "uploading" | "uploaded" | "skipped" | "error";
  progress: number;
  error?: string;
  pendingPath?: string;
};

async function requestImport(body: Record<string, unknown>) {
  const response = await fetch("/api/admin/resources/folder-import", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) throw new Error(payload?.error || "Folder import failed.");
  return payload.data as { bucket?: string; path?: string; token?: string; contentType?: string };
}

async function uploadDocument(file: File, signed: { bucket: string; path: string; token: string; contentType: string }, onProgress: (value: number) => void) {
  const { Upload } = await import("tus-js-client");
  const storageUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL.replace(".supabase.co", ".storage.supabase.co");
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: `${storageUrl}/storage/v1/upload/resumable/sign`,
      headers: { apikey: publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, "x-signature": signed.token },
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: { bucketName: signed.bucket, objectName: signed.path, contentType: signed.contentType },
      onProgress: (sent, total) => onProgress(total ? Math.round(sent / total * 100) : 0),
      onError: reject,
      onSuccess: () => resolve()
    });
    upload.start();
  });
}

export function ResourceFolderImporter({ existing }: { existing: { title: string; folderPath: string }[] }) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const existingKeys = new Set(existing.map((item) => `${item.folderPath}/${item.title}`.toLocaleLowerCase()));

  function chooseFolder(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    const seen = new Set<string>();
    const next: ImportRow[] = [];
    const skipped: string[] = [];
    for (const file of files) {
      const path = file.webkitRelativePath || file.name;
      try {
        const { folderPath, filename, resourceType } = parseDocumentRelativePath(path);
        const key = `${folderPath}/${filename}`.toLocaleLowerCase();
        if (file.size === 0) { skipped.push(`${path}: empty file`); continue; }
        const duplicate = existingKeys.has(key) || seen.has(key);
        seen.add(key);
        next.push({ file, relativePath: path, folderPath, filename, resourceType,
          selected: !duplicate, status: duplicate ? "skipped" : "ready", progress: 0,
          error: duplicate ? "Already in the library or selected twice." : undefined });
      } catch (error) {
        skipped.push(`${path}: ${error instanceof Error ? error.message : "Unsupported file."}`);
      }
    }
    next.sort((a, b) => a.folderPath.localeCompare(b.folderPath) || a.filename.localeCompare(b.filename));
    setRows(next);
    setRejected(skipped);
    setMessage("");
  }

  function updateRow(index: number, changes: Partial<ImportRow>) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...changes } : row));
  }

  async function importSelected() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    let success = 0;
    let failed = 0;
    for (const [index, row] of rows.entries()) {
      if (!row.selected || row.status === "uploaded" || row.status === "skipped") continue;
      let uploadedPath = row.pendingPath;
      updateRow(index, { status: "uploading", error: undefined });
      try {
        if (!uploadedPath) {
          const signed = await requestImport({ mode: "sign", filename: row.filename, folderPath: row.folderPath, contentType: row.file.type });
          if (!signed.bucket || !signed.path || !signed.token || !signed.contentType) throw new Error("Upload token was not returned.");
          await uploadDocument(row.file, { bucket: signed.bucket, path: signed.path, token: signed.token, contentType: signed.contentType },
            (progress) => updateRow(index, { progress }));
          uploadedPath = signed.path;
          updateRow(index, { pendingPath: uploadedPath, progress: 100 });
        }
        await requestImport({ mode: "attach", filename: row.filename, folderPath: row.folderPath, path: uploadedPath });
        updateRow(index, { status: "uploaded", pendingPath: undefined, progress: 100, selected: false });
        success++;
      } catch (error) {
        updateRow(index, { status: "error", pendingPath: uploadedPath, error: error instanceof Error ? error.message : "Upload failed." });
        failed++;
      }
    }
    setBusy(false);
    setMessage(`${success} document${success === 1 ? "" : "s"} published privately.${failed ? ` ${failed} failed; retry those rows.` : ""}`);
    if (success) router.refresh();
  }

  const ready = rows.filter((row) => row.selected && (row.status === "ready" || row.status === "error")).length;
  const completed = rows.filter((row) => row.status === "uploaded").length;
  const skipped = rows.filter((row) => row.status === "skipped").length;
  const folders = new Map<string, { row: ImportRow; index: number }[]>();
  rows.forEach((row, index) => folders.set(row.folderPath, [...(folders.get(row.folderPath) ?? []), { row, index }]));
  const selected = rows.filter((row) => row.selected && row.status !== "skipped").length;
  const progressTotal = completed + selected;
  const active = rows.find((row) => row.status === "uploading");
  const progress = progressTotal ? Math.round((completed + (active?.progress ?? 0) / 100) / progressTotal * 100) : 0;

  return <article className="panel resource-folder-import">
    <div className="rfi-section">
      <div className="rfi-section-title"><span className="rfi-step">1</span><div><h2>Choose a folder</h2><p>Select the parent folder on your computer. We’ll find documents in every subfolder.</p></div></div>
      <div className="rfi-picker">
        <FolderOpen aria-hidden="true" size={24} />
        <div><strong>{rows.length ? rows[0].folderPath.split("/")[0] : "No folder selected"}</strong>
          <span>{rows.length ? `${rows.length} supported documents found` : "Example: Resort Offers / Anantara / offer1.pdf"}</span></div>
        <button className="admin-btn admin-btn--secondary" type="button" disabled={busy} onClick={() => picker.current?.click()}>
          {rows.length ? "Change folder" : "Select folder"}
        </button>
      </div>
      <input className="rfi-file-input" ref={(node) => { picker.current = node; node?.setAttribute("webkitdirectory", ""); node?.setAttribute("directory", ""); }}
        type="file" multiple aria-label="Select document folder" onChange={chooseFolder} disabled={busy} />
    </div>

    {rows.length > 0 && <div className="rfi-section">
      <div className="rfi-section-title"><span className="rfi-step">2</span><div><h2>Review documents</h2><p>Uncheck anything you don’t want to upload.</p></div></div>
      <div className="rfi-toolbar">
        <span>{selected} selected · {skipped} already in library{rejected.length ? ` · ${rejected.length} unsupported` : ""}</span>
        <div><button type="button" disabled={busy} onClick={() => setRows((current) => current.map((row) => row.status === "ready" || row.status === "error" ? { ...row, selected: true } : row))}>Select all</button>
          <button type="button" disabled={busy} onClick={() => setRows((current) => current.map((row) => ({ ...row, selected: false })))}>Clear selection</button></div>
      </div>
      <div className="rfi-folders">{Array.from(folders.entries()).map(([folder, items]) => <section className="rfi-folder" key={folder} aria-label={folder}>
        <div className="rfi-folder-heading"><FolderOpen size={16} aria-hidden="true" /><strong>{folder.replaceAll("/", " / ")}</strong><span>{items.length} file{items.length === 1 ? "" : "s"}</span></div>
        {items.map(({ row, index }) => <label className={`rfi-file ${row.status === "skipped" ? "is-skipped" : ""}`} key={row.relativePath}>
          <input type="checkbox" checked={row.selected} disabled={busy || row.status === "uploaded" || row.status === "skipped"}
            onChange={(event) => updateRow(index, { selected: event.target.checked })} aria-label={`Include ${row.relativePath}`} />
          <FileText size={18} aria-hidden="true" /><span className="rfi-file-name">{row.filename}</span>
          <span className="rfi-file-size">{(row.file.size / 1024 / 1024).toFixed(2)} MB</span>
          <span className={`rfi-status rfi-status--${row.status}`}>{row.status === "uploaded" ? "Uploaded" : row.status === "uploading" ? `${row.progress}%` : row.status === "skipped" ? "Already uploaded" : row.status === "error" ? "Needs retry" : "Ready"}</span>
          {row.error && row.status === "error" && <span className="rfi-file-error">{row.error}</span>}
        </label>)}
      </section>)}</div>
      {rejected.length > 0 && <details className="rfi-unsupported"><summary>{rejected.length} unsupported or empty file{rejected.length === 1 ? "" : "s"} excluded</summary>
        <ul>{rejected.map((item) => <li key={item}>{item}</li>)}</ul></details>}
    </div>}

    {rows.length > 0 && <div className="rfi-section rfi-finish">
      <div className="rfi-section-title"><span className="rfi-step">3</span><div><h2>Publish to partners</h2><p>Documents appear in the same folders after a partner enters the resource password.</p></div></div>
      <div className="rfi-privacy"><LockKeyhole size={19} aria-hidden="true" /><div><strong>Private · password required</strong><span>Available to all partners. Public visitors cannot view these offers.</span></div></div>
      <div className="rfi-actions"><button className="admin-btn admin-btn--primary" type="button" disabled={!ready || busy} onClick={() => void importSelected()}>
        {busy ? "Uploading documents…" : <><UploadCloud size={17} aria-hidden="true" /> Upload {ready} document{ready === 1 ? "" : "s"}</>}
      </button>{completed > 0 && <Link className="admin-btn admin-btn--secondary" href="/admin/resources">View Resource Library</Link>}</div>
      {(busy || completed > 0) && <div className="rfi-progress" role="status" aria-live="polite"><span>{completed} of {progressTotal} uploaded</span>
        <div className="rfi-progress-track"><div style={{ width: `${progress}%` }} /></div></div>}
      {message && <p className="rfi-message" role="status"><Check size={18} aria-hidden="true" />{message}</p>}
    </div>}
  </article>;
}
