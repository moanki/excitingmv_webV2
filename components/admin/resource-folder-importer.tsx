"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";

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
  return <article className="panel stack">
    <div className="admin-form-section__header"><h2 className="admin-form-section__title">Folder selection</h2></div>
    <p>Example: <strong>Resort Offers / Anantara / offer1.pdf</strong>. Each document keeps its folder name and appears under that folder after partner login.</p>
    <p><strong>Visibility:</strong> Private · all partners · password required. Imported documents become active after upload.</p>
    <input ref={(node) => { picker.current = node; node?.setAttribute("webkitdirectory", ""); node?.setAttribute("directory", ""); }}
      type="file" multiple aria-label="Select document folder" onChange={chooseFolder} disabled={busy} />
    {rows.length ? <>
      <p>{rows.length} supported documents found · {rows.filter((row) => row.status === "skipped").length} duplicates skipped</p>
      <div className="admin-table-shell"><table className="table"><thead><tr><th>Include</th><th>Folder</th><th>Document</th><th>Size</th><th>Status</th></tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.relativePath}>
          <td><input type="checkbox" aria-label={`Include ${row.relativePath}`} checked={row.selected} disabled={busy || row.status === "uploaded" || row.status === "skipped"}
            onChange={(event) => updateRow(index, { selected: event.target.checked })} /></td>
          <td>{row.folderPath}</td><td>{row.filename}</td><td>{(row.file.size / 1024 / 1024).toFixed(2)} MB</td>
          <td>{row.status === "uploading" ? `Uploading ${row.progress}%` : row.status}{row.error ? <div className="field__error">{row.error}</div> : null}</td>
        </tr>)}</tbody></table></div>
      <button className="admin-btn admin-btn--primary" type="button" disabled={!ready || busy} onClick={() => void importSelected()}>
        {busy ? "Importing documents..." : `Import ${ready} selected document${ready === 1 ? "" : "s"}`}
      </button>
    </> : null}
    {rejected.length ? <div className="admin-alert admin-alert--error"><strong>{rejected.length} file(s) not included</strong><ul>{rejected.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
    {message ? <p role="status" aria-live="polite">{message}</p> : null}
  </article>;
}
