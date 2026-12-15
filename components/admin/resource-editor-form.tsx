"use client";

import { useActionState, useState } from "react";
import type { ResourceRecord } from "@/lib/services/resource-service";

import { saveResourceAction } from "@/app/admin/resources/actions";
import { MediaField, type MediaLibraryItem } from "@/components/media-field";
import { ActionMessage, SubmitButton } from "@/components/admin/action-feedback";

type Props = {
  resource?: ResourceRecord | null;
  mediaLibrary?: MediaLibraryItem[];
};

export function ResourceEditorForm({ resource, mediaLibrary = [] }: Props) {
  const isEditing = Boolean(resource);
  const [state, action] = useActionState(saveResourceAction, undefined);
  const [accessLevel, setAccessLevel] = useState(resource?.accessLevel ?? "partner");

  return (
    <form action={action} className="stack admin-form-card">
      {resource ? <input type="hidden" name="id" value={resource.id} /> : null}

      <section className="admin-form-section">
        <div className="admin-form-section__header">
          <h3 className="admin-form-section__title">Resource Details</h3>
        </div>
        <div className="form-grid">
          <label className="field">
            <span className="field__label">Resource Name</span>
            <input className="admin-input" name="title" defaultValue={resource?.title ?? ""} />
          </label>
          <label className="field">
            <span className="field__label">Resource Type</span>
            <select className="admin-select" name="resourceType" defaultValue={resource?.resourceType ?? "PDF"}>
              <option value="PDF">PDF</option>
              <option value="Word">Word</option>
              <option value="Excel">Excel</option>
              <option value="Presentation">Presentation</option>
              <option value="CSV">CSV</option>
              <option value="Text">Text</option>
              <option value="Brochure">Brochure</option>
              <option value="Rate Sheet">Rate Sheet</option>
              <option value="Contract">Contract</option>
              <option value="Image">Image</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <label className="field">
            <span className="field__label">Visibility</span>
            <select className="admin-select" name="accessLevel" value={accessLevel} onChange={(event) => setAccessLevel(event.target.value as "public" | "partner")}>
              <option value="partner">Private — password required</option>
              <option value="public">Public — no password</option>
            </select>
          </label>
          {accessLevel === "partner" && <label className="field">
            <span className="field__label">Partner audience</span>
            <select className="admin-select" name="audienceType" defaultValue={resource?.audienceType ?? "all_partners"}>
              <option value="all_partners">All Partners</option>
              <option value="selected_partners">Selected Partners</option>
            </select>
          </label>}
          <label className="field">
            <span className="field__label">Status</span>
            <select className="admin-select" name="status" defaultValue={resource?.status ?? "draft"}>
              <option value="draft">Draft</option>
              <option value="published">Active</option>
              <option value="archived">Disabled</option>
            </select>
          </label>
          <label className="field">
            <span className="field__label">Sort Order</span>
            <input className="admin-input" name="sortOrder" type="number" defaultValue={String(resource?.sortOrder ?? 0)} />
          </label>
          <label className="field field--full">
            <span className="field__label">Description</span>
            <textarea className="admin-textarea" name="description" defaultValue={resource?.description ?? ""} />
          </label>
          <label className="field"><span className="field__label">Resort</span>
            <input className="admin-input" name="resortName" defaultValue={resource?.resortName ?? ""} placeholder="Resort name or All resorts" maxLength={180} />
          </label>
          <label className="field"><span className="field__label">Document folder (optional)</span>
            <input className="admin-input" name="folderPath" defaultValue={resource?.folderPath ?? ""} placeholder="Resort Offers/Anantara" maxLength={300} />
          </label>
          <label className="field"><span className="field__label">File size in MB (optional)</span>
            <input className="admin-input" name="fileSizeMb" type="number" min="0" step="any" defaultValue={resource?.fileSizeBytes == null ? "" : resource.fileSizeBytes / (1024 * 1024)} />
          </label>
        </div>
        <MediaField
          label="Upload document"
          folder="partner-resources"
          uploadOnly
          inputName="filePath"
          fileName="resourceFile"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/csv,video/mp4,video/webm,video/quicktime"
          value={resource?.filePath ?? ""}
          library={mediaLibrary}
          helper="Files are stored privately. Public documents can be previewed and downloaded without a password; partner documents require access."
        />
      </section>

      <div className="admin-form-actions">
        <SubmitButton
          idleLabel={isEditing ? "Save Resource" : "Add Resource"}
          pendingLabel={isEditing ? "Saving..." : "Adding..."}
          feedbackTitle={isEditing ? "Saving resource..." : "Adding resource..."}
        />
      </div>
      <ActionMessage state={state} />
    </form>
  );
}
