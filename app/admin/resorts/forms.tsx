"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  Eye,
  ImageIcon,
  MapPin,
  Pencil,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Star,
  Trash2,
  X
} from "lucide-react";

import {
  deleteResortAction,
  generateResortSeoAction,
  publishSelectedDraftsAction,
  removeCustomResortRatingAction,
  saveResortAction,
  seedResortsAction
} from "@/app/admin/resorts/actions";
import { MediaField, type MediaLibraryItem } from "@/components/media-field";
import { useAdminActionFeedback } from "@/components/admin/admin-action-feedback";
import { BrochureUploadControl } from "@/components/brochure-upload";
import { ResortLocationMap } from "@/components/resort-location-map";
import { ActionForm, ActionMessage, InlineSpinner, SubmitButton } from "@/components/admin/action-feedback";
import { optimizedImageUrl } from "@/lib/image-urls";
import { normalizeGoogleMapsEmbedUrl, parseOptionalCoordinates } from "@/lib/resort-map";
import type { PublishStatus, ResortCuratedMoment } from "@/lib/types";
import type { CustomResortRating, PropertyType, ResortRecord } from "@/lib/services/resort-service";

type ResortEditorMode = "create" | "edit";
const emptyCustomRatingOptions: CustomResortRating[] = [];
type ResortFilter = "all" | "published" | "draft" | "featured" | "archived";

type PropertyLabels = {
  singular: string;
  plural: string;
  publicBasePath: string;
  adminBasePath: string;
};

const resortLabels: PropertyLabels = {
  singular: "Resort",
  plural: "Resorts",
  publicBasePath: "/resorts",
  adminBasePath: "/admin/resorts"
};

type EditableRoom = {
  name: string;
  description: string;
  seoDescription: string;
  photoUrl: string;
  sizeLabel: string;
  maxOccupancy: string;
  bedType: string;
  viewLabel: string;
  amenities: string;
};

type EditableCuratedMoment = ResortCuratedMoment;

function StatusMessage({ message, error }: { message?: string; error?: string }) {
  if (error) {
    return <p className="admin-alert admin-alert--error">{error}</p>;
  }

  if (message) {
    return <p className="admin-alert admin-alert--success">{message}</p>;
  }

  return null;
}

function statusLabel(resort: Partial<ResortRecord>) {
  if (resort.status === "published" && resort.isFeaturedHomepage) {
    return "Published Featured";
  }

  if (resort.status === "published") {
    return "Published";
  }

  if (resort.status === "archived") {
    return "Archived";
  }

  return "Draft";
}

function statusTone(resort: Partial<ResortRecord>) {
  if (resort.status === "published" && resort.isFeaturedHomepage) {
    return "is-featured";
  }

  if (resort.status === "published") {
    return "is-success";
  }

  if (resort.status === "archived") {
    return "is-muted";
  }

  return "is-draft";
}

function listStatusLabel(status: PublishStatus) {
  if (status === "published") {
    return "Published";
  }

  if (status === "archived") {
    return "Archived";
  }

  return "Draft";
}

function listStatusClass(status: PublishStatus) {
  if (status === "published") {
    return "s-published";
  }

  if (status === "archived") {
    return "s-archived";
  }

  return "s-draft";
}

function propertyCategoryFallback() {
  return "Luxury Resort";
}

function propertyTransferFallback() {
  return "Transfer TBC";
}

function propertyUnitLabel(count: number) {
  return `${count} room type${count === 1 ? "" : "s"}`;
}

function propertyListTags(resort: ResortRecord) {
  return [...resort.highlights, ...resort.mealPlans].filter(Boolean).slice(0, 2);
}

function formatUpdatedLabel(value?: string) {
  if (!value) {
    return "Recently";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Recently";
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function splitLines(value: string) {
  return value
    .split(/\r?\n|[•·;]|,(?=\s*[A-Z0-9])/u)
    .map((item) => item.replace(/^[-*+•·]\s*/u, "").trim())
    .filter(Boolean);
}

function emptyRoom(): EditableRoom {
  return {
    name: "",
    description: "",
    seoDescription: "",
    photoUrl: "",
    sizeLabel: "",
    maxOccupancy: "",
    bedType: "",
    viewLabel: "",
    amenities: ""
  };
}

function emptyCuratedMoment(): EditableCuratedMoment {
  return {
    title: "",
    description: "",
    iconUrl: ""
  };
}

function AmenityListEditor({
  value,
  onChange
}: {
  value: string;
  onChange: (nextValue: string) => void;
}) {
  const [bulkDraft, setBulkDraft] = useState("");
  const amenities = useMemo(() => splitLines(value), [value]);

  function updateAmenities(nextAmenities: string[]) {
    onChange(nextAmenities.map((item) => item.trim()).filter(Boolean).join("\n"));
  }

  return (
    <div className="admin-amenity-editor">
      {amenities.length ? (
        <div className="admin-amenity-list">
          {amenities.map((amenity, index) => (
            <div className="admin-amenity-item" key={`${amenity}-${index}`}>
              <input
                className="admin-input"
                value={amenity}
                onChange={(event) => {
                  const next = [...amenities];
                  next[index] = event.target.value;
                  updateAmenities(next);
                }}
                placeholder="Amenity name"
              />
              <button
                type="button"
                className="admin-btn admin-btn--ghost admin-icon-only"
                onClick={() => updateAmenities(amenities.filter((_, amenityIndex) => amenityIndex !== index))}
                aria-label={`Remove amenity ${amenity}`}
              >
                <Trash2 className="admin-icon" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="admin-empty-inline">
          <p>No amenities added yet.</p>
        </div>
      )}

      <div className="admin-amenity-actions">
        <button
          type="button"
          className="admin-btn admin-btn--secondary"
          onClick={() => updateAmenities([...amenities, ""])}
        >
          <Plus className="admin-icon" />
          Add Amenity
        </button>
      </div>

      <div className="field">
        <span className="field__label">Paste Multiple Amenities</span>
        <textarea
          className="admin-textarea admin-textarea--compact"
          value={bulkDraft}
          onChange={(event) => setBulkDraft(event.target.value)}
          placeholder="Paste one amenity per line"
        />
        <div className="admin-inline-actions">
          <button
            type="button"
            className="admin-btn admin-btn--ghost"
            onClick={() => {
              if (!bulkDraft.trim()) return;
              updateAmenities([...amenities, ...splitLines(bulkDraft)]);
              setBulkDraft("");
            }}
          >
            Add Lines To List
          </button>
        </div>
      </div>
    </div>
  );
}

function RoomTypeEditor({
  rooms,
  setRooms,
  mediaLibrary,
  propertyLabel,
  mediaFolder
}: {
  rooms: EditableRoom[];
  setRooms: React.Dispatch<React.SetStateAction<EditableRoom[]>>;
  mediaLibrary: MediaLibraryItem[];
  propertyLabel: string;
  mediaFolder: string;
}) {
  const [expandedRoomIndex, setExpandedRoomIndex] = useState<number | null>(rooms.length ? 0 : null);

  function updateRoom(index: number, updates: Partial<EditableRoom>) {
    setRooms((current) =>
      current.map((room, currentIndex) => (currentIndex === index ? { ...room, ...updates } : room))
    );
  }

  function addRoom() {
    setRooms((current) => [...current, emptyRoom()]);
    setExpandedRoomIndex(rooms.length);
  }

  function duplicateRoom(index: number) {
    setRooms((current) => {
      const next = [...current];
      next.splice(index + 1, 0, { ...current[index] });
      return next;
    });
    setExpandedRoomIndex(index + 1);
  }

  function removeRoom(index: number) {
    setRooms((current) => current.filter((_, currentIndex) => currentIndex !== index));
    setExpandedRoomIndex((current) => {
      if (current === null) return null;
      if (current === index) return null;
      if (current > index) return current - 1;
      return current;
    });
  }

  return (
    <section className="admin-form-section" id="rooms">
      <div className="admin-form-section__header">
        <h3 className="admin-form-section__title">Rooms & Amenities</h3>
        <p className="admin-form-section__help">
          Manage each room type like a premium {propertyLabel.toLowerCase()} profile with its own image, copy, facts, and amenities.
        </p>
      </div>

      {rooms.length ? (
        <div className="admin-room-stack">
          {rooms.map((room, index) => {
            const isExpanded = expandedRoomIndex === index;
            const amenityCount = splitLines(room.amenities).length;

            return (
              <article className={`admin-room-card${isExpanded ? " is-expanded" : ""}`} key={`room-${index}`}>
                <button
                  type="button"
                  className="admin-room-card__summary"
                  onClick={() => setExpandedRoomIndex((current) => (current === index ? null : index))}
                >
                  <div className="admin-room-card__thumb">
                    {room.photoUrl ? (
                      <img
                        src={optimizedImageUrl(room.photoUrl, { width: 280, height: 216, quality: 70 })}
                        alt={room.name || `Room type ${index + 1}`}
                        width={140}
                        height={108}
                        loading="lazy"
                      />
                    ) : (
                      <div className="admin-room-card__thumb-placeholder">Room Photo</div>
                    )}
                  </div>
                  <div className="admin-room-card__copy">
                    <div className="admin-room-card__eyebrow">Room Type {index + 1}</div>
                    <h4>{room.name || "Untitled room type"}</h4>
                    <p>
                      {[room.sizeLabel, room.maxOccupancy ? `${room.maxOccupancy} guests` : "", room.bedType, room.viewLabel]
                        .filter(Boolean)
                        .join(" · ") || "Add size, occupancy, bed type, and view details."}
                    </p>
                  </div>
                  <div className="admin-room-card__metrics">
                    <span>{amenityCount} amenities</span>
                    <span>{isExpanded ? "Collapse" : "Expand"}</span>
                  </div>
                </button>

                {isExpanded ? (
                  <div className="admin-room-card__body">
                    <div className="admin-room-card__actions">
                      <button
                        type="button"
                        className="admin-btn admin-btn--ghost"
                        onClick={() => duplicateRoom(index)}
                      >
                        Duplicate Room
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn--danger"
                        onClick={() => removeRoom(index)}
                      >
                        Delete Room
                      </button>
                    </div>

                    <div className="form-grid">
                      <label className="field">
                        <span className="field__label">Room Name</span>
                        <input
                          className="admin-input"
                          name={`room_${index}_name`}
                          value={room.name}
                          onChange={(event) => updateRoom(index, { name: event.target.value })}
                        />
                      </label>
                      <label className="field">
                        <span className="field__label">Size Label</span>
                        <input
                          className="admin-input"
                          name={`room_${index}_sizeLabel`}
                          value={room.sizeLabel}
                          onChange={(event) => updateRoom(index, { sizeLabel: event.target.value })}
                          placeholder="e.g. 180 sqm"
                        />
                      </label>
                      <label className="field">
                        <span className="field__label">Max Occupancy</span>
                        <input
                          className="admin-input"
                          name={`room_${index}_maxOccupancy`}
                          type="number"
                          min="1"
                          value={room.maxOccupancy}
                          onChange={(event) => updateRoom(index, { maxOccupancy: event.target.value })}
                          placeholder="e.g. 3"
                        />
                      </label>
                      <label className="field">
                        <span className="field__label">Bed Type</span>
                        <input
                          className="admin-input"
                          name={`room_${index}_bedType`}
                          value={room.bedType}
                          onChange={(event) => updateRoom(index, { bedType: event.target.value })}
                          placeholder="e.g. King bed"
                        />
                      </label>
                      <label className="field">
                        <span className="field__label">View Label</span>
                        <input
                          className="admin-input"
                          name={`room_${index}_viewLabel`}
                          value={room.viewLabel}
                          onChange={(event) => updateRoom(index, { viewLabel: event.target.value })}
                          placeholder="e.g. Lagoon view"
                        />
                      </label>
                      <label className="field field--full">
                        <span className="field__label">Description</span>
                        <textarea
                          className="admin-textarea"
                          name={`room_${index}_description`}
                          value={room.description}
                          onChange={(event) => updateRoom(index, { description: event.target.value })}
                        />
                      </label>
                      <label className="field field--full">
                        <span className="field__label">SEO Description</span>
                        <textarea
                          className="admin-textarea"
                          name={`room_${index}_seoDescription`}
                          value={room.seoDescription}
                          onChange={(event) => updateRoom(index, { seoDescription: event.target.value })}
                        />
                      </label>
                    </div>

                    <MediaField
                      label={`Room photo ${index + 1}`}
                      inputName={`room_${index}_photoUrl`}
                      fileName={`room_${index}_photoFile`}
                      accept="image/png,image/jpeg,image/webp"
                      value={room.photoUrl}
                      library={mediaLibrary}
                      folder={mediaFolder}
                      helper="This room photo appears on the public room card."
                      onChange={(url) => updateRoom(index, { photoUrl: url })}
                    />

                    <div className="field field--full">
                      <span className="field__label">Amenities</span>
                      <p className="field__help">Add, edit, remove, or bulk-paste amenity lines for this room.</p>
                      <AmenityListEditor
                        value={room.amenities}
                        onChange={(nextValue) => updateRoom(index, { amenities: nextValue })}
                      />
                      <input type="hidden" name={`room_${index}_amenities`} value={room.amenities} />
                    </div>
                  </div>
                ) : (
                  <>
                    <input type="hidden" name={`room_${index}_name`} value={room.name} />
                    <input type="hidden" name={`room_${index}_description`} value={room.description} />
                    <input type="hidden" name={`room_${index}_seoDescription`} value={room.seoDescription} />
                    <input type="hidden" name={`room_${index}_photoUrl`} value={room.photoUrl} />
                    <input type="hidden" name={`room_${index}_sizeLabel`} value={room.sizeLabel} />
                    <input type="hidden" name={`room_${index}_maxOccupancy`} value={room.maxOccupancy} />
                    <input type="hidden" name={`room_${index}_bedType`} value={room.bedType} />
                    <input type="hidden" name={`room_${index}_viewLabel`} value={room.viewLabel} />
                    <input type="hidden" name={`room_${index}_amenities`} value={room.amenities} />
                  </>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="admin-empty-panel">
          <h4>No room types yet</h4>
          <p>Start with one room card, then add amenities, room facts, and a photo.</p>
        </div>
      )}

      <button type="button" className="admin-btn admin-btn--secondary" onClick={addRoom}>
        <Plus className="admin-icon" />
        Add Room Type
      </button>
    </section>
  );
}

function CuratedMomentsEditor({
  moments,
  setMoments,
  mediaLibrary,
  mediaFolder
}: {
  moments: EditableCuratedMoment[];
  setMoments: React.Dispatch<React.SetStateAction<EditableCuratedMoment[]>>;
  mediaLibrary: MediaLibraryItem[];
  mediaFolder: string;
}) {
  function updateMoment(index: number, updates: Partial<EditableCuratedMoment>) {
    setMoments((current) => current.map((moment, currentIndex) => (currentIndex === index ? { ...moment, ...updates } : moment)));
  }

  function addMoment() {
    setMoments((current) => [...current, emptyCuratedMoment()]);
  }

  function removeMoment(index: number) {
    setMoments((current) => current.filter((_, currentIndex) => currentIndex !== index));
  }

  return (
    <div className="admin-curated-moment-editor">
      {moments.length ? (
        <div className="admin-curated-moment-stack">
          {moments.map((moment, index) => (
            <article className="admin-curated-moment-card" key={`curated-moment-${index}`}>
              <div className="admin-curated-moment-card__header">
                <strong>Curated Moment {index + 1}</strong>
                <button type="button" className="admin-btn admin-btn--danger" onClick={() => removeMoment(index)}>
                  Delete
                </button>
              </div>
              <div className="form-grid">
                <label className="field">
                  <span className="field__label">Title</span>
                  <input
                    className="admin-input"
                    name={`curatedMoment_${index}_title`}
                    value={moment.title}
                    onChange={(event) => updateMoment(index, { title: event.target.value })}
                    placeholder="e.g. Private pool villas"
                  />
                </label>
                <label className="field field--full">
                  <span className="field__label">Description</span>
                  <textarea
                    className="admin-textarea admin-textarea--compact"
                    name={`curatedMoment_${index}_description`}
                    value={moment.description}
                    onChange={(event) => updateMoment(index, { description: event.target.value })}
                    placeholder="Describe this moment for the public resort page"
                  />
                </label>
              </div>
              <MediaField
                label={`Moment icon ${index + 1}`}
                inputName={`curatedMoment_${index}_iconUrl`}
                fileName={`curatedMoment_${index}_iconFile`}
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                value={moment.iconUrl ?? ""}
                library={mediaLibrary}
                folder={mediaFolder}
                helper="Uploaded icons are normalized by the system and displayed at the public page icon size and color."
                onChange={(url) => updateMoment(index, { iconUrl: url })}
              />
            </article>
          ))}
        </div>
      ) : (
        <div className="admin-empty-panel">
          <h4>No curated moments yet</h4>
          <p>Add resort-specific moments for the public detail page.</p>
        </div>
      )}

      <button type="button" className="admin-btn admin-btn--secondary" onClick={addMoment}>
        <Plus className="admin-icon" />
        Add Curated Moment
      </button>
    </div>
  );
}

export function ResortEditor({
  resort,
  title,
  description,
  mediaLibrary,
  customRatingOptions = emptyCustomRatingOptions,
  mode,
  propertyType = "resort",
  labels = resortLabels,
  isHomepageFeatured
}: {
  resort: Partial<ResortRecord> & { id?: string; name?: string };
  title: string;
  description: string;
  mediaLibrary: MediaLibraryItem[];
  customRatingOptions?: CustomResortRating[];
  mode: ResortEditorMode;
  propertyType?: PropertyType;
  labels?: PropertyLabels;
  isHomepageFeatured?: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveResortAction, undefined);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteResortAction, undefined);
  const [isGeneratingSeo, startSeoGeneration] = useTransition();
  const [isRemovingRating, startRemovingRating] = useTransition();
  const [ratingOptions, setRatingOptions] = useState(customRatingOptions);
  const [ratingStatus, setRatingStatus] = useState<{ message?: string; error?: string } | null>(null);
  const [ratingMenuOpen, setRatingMenuOpen] = useState(false);
  const ratingMenuRef = useRef<HTMLDivElement>(null);
  const ratingTriggerRef = useRef<HTMLButtonElement>(null);
  const [rooms, setRooms] = useState<EditableRoom[]>(
    (resort.roomTypes ?? []).map((room) => ({
      name: room.name,
      description: room.description,
      seoDescription: room.seoDescription,
      photoUrl: room.photoUrl,
      sizeLabel: room.sizeLabel ?? "",
      maxOccupancy: room.maxOccupancy ? String(room.maxOccupancy) : "",
      bedType: room.bedType ?? "",
      viewLabel: room.viewLabel ?? "",
      amenities: (room.amenities ?? []).join("\n")
    }))
  );
  const [name, setName] = useState(resort.name ?? "");
  const [slug, setSlug] = useState(resort.slug ?? "");
  const [location, setLocation] = useState(resort.location ?? "");
  const [mapEmbedValue, setMapEmbedValue] = useState(resort.mapEmbedUrl ?? "");
  const [latitudeValue, setLatitudeValue] = useState(resort.latitude?.toString() ?? "");
  const [longitudeValue, setLongitudeValue] = useState(resort.longitude?.toString() ?? "");
  const [category, setCategory] = useState(resort.category ?? "");
  const [customRating, setCustomRating] = useState(
    Boolean(resort.category && !/^[1-5]-Star$/.test(resort.category) && !customRatingOptions.some((option) => option.label === resort.category))
  );
  const [transferType, setTransferType] = useState(resort.transferType ?? "");
  const status: PublishStatus = resort.status ?? "draft";
  const [heroImageUrl, setHeroImageUrl] = useState(resort.heroImageUrl ?? "");
  const [descriptionValue, setDescriptionValue] = useState(resort.description ?? resort.summary ?? "");
  const [highlightsValue, setHighlightsValue] = useState((resort.highlights ?? []).join("\n"));
  const [mealPlansValue, setMealPlansValue] = useState((resort.mealPlans ?? []).join("\n"));
  const [butlerService, setButlerService] = useState(() => {
    if (resort.butlerService?.available === false) return "No";
    const name = resort.butlerService?.displayName?.trim() ?? "";
    if (name === "Yes (T&C Apply)") return name;
    return /^(yes|available)$/i.test(name) ? "Yes" : "";
  });
  const [curatedMoments, setCuratedMoments] = useState<EditableCuratedMoment[]>(resort.curatedMoments ?? []);
  const [seoTitle, setSeoTitle] = useState(resort.seoTitle ?? resort.name ?? "");
  const [seoDescription, setSeoDescription] = useState(resort.seoDescription ?? resort.summary ?? "");
  const [seoSummary, setSeoSummary] = useState(resort.seoSummary ?? resort.summary ?? "");
  const [seoStatus, setSeoStatus] = useState<{ message?: string; error?: string } | null>(null);
  const [activeEditorTab, setActiveEditorTab] = useState<"basics" | "details" | "rooms" | "media" | "seo">("basics");
  const [pendingIntent, setPendingIntent] = useState("");

  const formId = resort.id ? `resort-editor-form-${resort.id}` : "resort-editor-form-new";
  const previewHref = resort.slug ? `${labels.publicBasePath}/${resort.slug}` : null;
  const homepageFeatured = Boolean(isHomepageFeatured ?? resort.isFeaturedHomepage);
  let mapPreviewUrl = "";
  let mapPreviewError = "";
  try {
    mapPreviewUrl = normalizeGoogleMapsEmbedUrl(mapEmbedValue);
  } catch (error) {
    mapPreviewError = error instanceof Error ? error.message : "Invalid Google Maps link.";
  }
  let coordinatePreview: { latitude: number | null; longitude: number | null } = { latitude: null, longitude: null };
  try {
    coordinatePreview = parseOptionalCoordinates(latitudeValue, longitudeValue);
  } catch {
    // The save action reports incomplete coordinates when submitted.
  }

  useEffect(() => {
    if (state?.message) {
      router.refresh();
    }
  }, [router, state?.message]);

  useEffect(() => {
    setRatingOptions(customRatingOptions);
  }, [customRatingOptions]);

  useEffect(() => {
    if (customRatingOptions.some((option) => option.label === category)) setCustomRating(false);
  }, [category, customRatingOptions]);

  useEffect(() => {
    if (!ratingMenuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!ratingMenuRef.current?.contains(event.target as Node)) setRatingMenuOpen(false);
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setRatingMenuOpen(false);
        ratingTriggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, [ratingMenuOpen]);

  useEffect(() => {
    if (!pending) setPendingIntent("");
  }, [pending]);

  function trackSubmitIntent(event: FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    setPendingIntent(submitter?.value || "saveDraft");
  }

  function handleRemoveRating(label: string, count: number) {
    if (!window.confirm(`Delete "${label}"? This will clear the badge from ${count} ${labels.singular.toLowerCase()}${count === 1 ? "" : "s"} using it.`)) return;

    setRatingStatus(null);
    startRemovingRating(async () => {
      try {
        const removedCount = await removeCustomResortRatingAction(label, propertyType);
        setRatingOptions((current) => current.filter((option) => option.label !== label));
        if (category === label) {
          setCategory("");
          setCustomRating(false);
        }
        setRatingMenuOpen(false);
        ratingTriggerRef.current?.focus();
        setRatingStatus({ message: `Removed "${label}" from ${removedCount} ${labels.singular.toLowerCase()}${removedCount === 1 ? "" : "s"}.` });
        router.refresh();
      } catch (error) {
        setRatingStatus({ error: error instanceof Error ? error.message : "Could not remove the rating." });
      }
    });
  }

  function handleGenerateSeo() {
    startSeoGeneration(async () => {
      setSeoStatus(null);
      const result = await generateResortSeoAction({
        name,
        location,
        category,
        transferType,
        description: descriptionValue,
        highlights: splitLines(highlightsValue),
        mealPlans: splitLines(mealPlansValue)
      });

      if (!result.ok) {
        setSeoStatus({ error: result.error });
        return;
      }

      setSeoTitle(result.data.seoTitle);
      setSeoDescription(result.data.seoDescription);
      setSeoSummary(result.data.seoSummary);
      setSeoStatus({ message: `Generated via ${result.data.provider} / ${result.data.model}.` });
    });
  }

  return (
    <section className="resort-workspace stack">
      <div className="resort-workspace__topbar">
        <Link href={labels.adminBasePath} className="admin-back-link">
          <ArrowLeft className="admin-icon" />
          Back to {labels.singular} Manager
        </Link>
        <div className="resort-workspace__topbar-actions">
          {previewHref ? (
            <Link className="admin-btn admin-btn--secondary" href={previewHref} target="_blank">
              <Eye className="admin-icon" />
              Preview {labels.singular}
            </Link>
          ) : null}
          <button
            className="admin-btn admin-btn--primary"
            type="submit"
            form={formId}
            name="submitIntent"
            value={status === "published" ? "updatePublished" : "saveDraft"}
            disabled={pending || status === "archived"}
            data-admin-feedback-title={mode === "create" ? `Adding ${labels.singular.toLowerCase()}...` : `Saving ${labels.singular.toLowerCase()}...`}
          >
            {pending && pendingIntent === (status === "published" ? "updatePublished" : "saveDraft") ? <InlineSpinner /> : null}
            {pending ? "Saving..." : status === "published" ? `Update Published ${labels.singular}` : "Save Draft"}
          </button>
        </div>
      </div>

      <header className="resort-workspace__header">
        <div className="resort-workspace__header-copy">
          <p className="eyebrow">{title}</p>
          <h1 className="section-title">{resort.name || `New ${labels.singular.toLowerCase()} workspace`}</h1>
          <p className="admin-page-lede">{description}</p>
        </div>
        <div className="resort-workspace__meta">
          <span className={`badge ${statusTone({ status, isFeaturedHomepage: homepageFeatured })}`}>{statusLabel({ status, isFeaturedHomepage: homepageFeatured })}</span>
          {resort.updatedAt ? <span>Updated {formatUpdatedLabel(resort.updatedAt)}</span> : null}
          {resort.roomTypes?.length ? <span>{resort.roomTypes.length} room types</span> : null}
        </div>
      </header>

      <nav className="admin-section-tabs" aria-label={`${labels.singular} editor sections`}>
        {[
          ["basics", "Basics"],
          ["details", "Details"],
          ["rooms", "Rooms & Villas"],
          ["media", "Media"],
          ["seo", "SEO & Publish"]
        ].map(([id, label]) => (
          <button key={id} type="button" className={activeEditorTab === id ? "is-active" : ""} onClick={() => setActiveEditorTab(id as typeof activeEditorTab)}>
            {label}
          </button>
        ))}
      </nav>

      <div className="resort-editor-layout">
      <form id={formId} action={action} onSubmit={trackSubmitIntent} encType="multipart/form-data" className="stack admin-form-card resort-workspace__form">
        {resort.id ? <input type="hidden" name="id" value={resort.id} /> : null}
        <input type="hidden" name="propertyType" value={propertyType} />
        <input type="hidden" name="roomCount" value={rooms.length} />
        <input type="hidden" name="curatedMomentCount" value={curatedMoments.length} />
        {resort.isFeaturedHomepage ? <input type="hidden" name="isFeaturedHomepage" value="on" /> : null}

        <section className={`admin-form-section${activeEditorTab !== "basics" ? " is-editor-tab-hidden" : ""}`} id="basics">
          <div className="admin-form-section__header">
            <h3 className="admin-form-section__title">Basics</h3>
            <p className="admin-form-section__help">
              Core identity, location, category, and transfer profile.
            </p>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field__label">{labels.singular} Name</span>
              <input className="admin-input" name="name" value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">Slug</span>
              <input className="admin-input" name="slug" value={slug} onChange={(event) => setSlug(event.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">Location / Atoll</span>
              <input
                className="admin-input"
                name="location"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              />
            </label>
            {propertyType === "resort" ? (
              <label className="field">
                <span className="field__label">Villas (room type count)</span>
                <input className="admin-input" name="villaTypeCount" type="number" min="0" step="1" defaultValue={resort.villaTypeCount ?? ""} />
                <span className="field__help">Shown beside Location. Leave blank to use the number of saved room types.</span>
              </label>
            ) : null}
            {propertyType !== "liveaboards" ? (
              <div className="field field--full resort-map-editor">
                <span className="field__label">{labels.singular} Map</span>
                <a
                  className="admin-btn admin-btn--secondary resort-map-editor__search"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name || labels.singular.toLowerCase()} Maldives`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MapPin className="admin-icon" />
                  Find {name || labels.singular.toLowerCase()} on Google Maps
                </a>
                <p className="field__help">Select the {labels.singular.toLowerCase()} in Google Maps, then use Share &gt; Embed a map &gt; Copy HTML. Paste it below. If Google Maps cannot find it, enter coordinates instead.</p>
                <label className="field">
                  <span className="field__label">Google Maps Embed Link or HTML</span>
                  <textarea
                    className="admin-textarea admin-textarea--compact"
                    name="mapEmbedUrl"
                    value={mapEmbedValue}
                    onChange={(event) => setMapEmbedValue(event.target.value)}
                    placeholder="Paste Google Maps embed link or copied iframe code"
                  />
                </label>
                {mapPreviewError ? <p className="field__help" role="alert">{mapPreviewError}</p> : null}
                <details className="resort-map-editor__coordinates">
                  <summary>Use latitude and longitude instead</summary>
                  <div className="form-grid">
                    <label className="field">
                      <span className="field__label">Latitude</span>
                      <input className="admin-input" name="latitude" inputMode="decimal" value={latitudeValue} onChange={(event) => setLatitudeValue(event.target.value)} placeholder="3.2028" />
                    </label>
                    <label className="field">
                      <span className="field__label">Longitude</span>
                      <input className="admin-input" name="longitude" inputMode="decimal" value={longitudeValue} onChange={(event) => setLongitudeValue(event.target.value)} placeholder="73.2207" />
                    </label>
                  </div>
                </details>
                {mapPreviewUrl || (coordinatePreview.latitude !== null && coordinatePreview.longitude !== null) ? (
                  <ResortLocationMap name={name || labels.singular} mapEmbedUrl={mapPreviewUrl} {...coordinatePreview} />
                ) : null}
              </div>
            ) : null}
            <div className="field">
                <span className="field__label" id={`${formId}-rating-label`}>Star Rating</span>
                <input type="hidden" name="category" value={category} />
                <div className="resort-rating-select" ref={ratingMenuRef}>
                  <button
                    ref={ratingTriggerRef}
                    type="button"
                    className="admin-input resort-rating-select__trigger"
                    aria-labelledby={`${formId}-rating-label ${formId}-rating-value`}
                    aria-expanded={ratingMenuOpen}
                    aria-controls={`${formId}-rating-menu`}
                    onClick={() => setRatingMenuOpen((open) => !open)}
                  >
                    <span id={`${formId}-rating-value`}>{customRating ? "Custom" : category || "Not set"}</span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                  {ratingMenuOpen ? (
                    <div className="resort-rating-select__menu" id={`${formId}-rating-menu`} role="group" aria-label="Star rating choices">
                      {["", "1-Star", "2-Star", "3-Star", "4-Star", "5-Star"].map((rating) => (
                        <button
                          type="button"
                          className="resort-rating-select__choice"
                          key={rating}
                          aria-current={!customRating && category === rating ? "true" : undefined}
                          onClick={() => {
                            setCategory(rating);
                            setCustomRating(false);
                            setRatingMenuOpen(false);
                            ratingTriggerRef.current?.focus();
                          }}
                        >{rating || "Not set"}</button>
                      ))}
                      {ratingOptions.map((option) => (
                        <div className="resort-rating-select__row" key={option.label}>
                          <button
                            type="button"
                            className="resort-rating-select__choice"
                            aria-current={!customRating && category === option.label ? "true" : undefined}
                            onClick={() => {
                              setCategory(option.label);
                              setCustomRating(false);
                              setRatingMenuOpen(false);
                              ratingTriggerRef.current?.focus();
                            }}
                          >{option.label} <small>({option.count})</small></button>
                          <button
                            type="button"
                            className="resort-rating-select__delete"
                            aria-label={`Delete ${option.label} from ${option.count} ${labels.plural.toLowerCase()}`}
                            title={`Delete rating and clear affected ${labels.singular.toLowerCase()} badges`}
                            disabled={isRemovingRating}
                            onClick={() => handleRemoveRating(option.label, option.count)}
                          ><X size={14} aria-hidden="true" /></button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="resort-rating-select__choice"
                        aria-current={customRating ? "true" : undefined}
                        onClick={() => {
                          setCategory("");
                          setCustomRating(true);
                          setRatingMenuOpen(false);
                        }}
                      >Custom</button>
                    </div>
                  ) : null}
                </div>
                {customRating ? (
                  <input
                    className="admin-input"
                    aria-label="Custom star rating"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    placeholder="5 Star - Luxury Premium"
                    maxLength={80}
                  />
                ) : null}
                {ratingStatus?.message ? <p className="admin-alert admin-alert--success" role="status">{ratingStatus.message}</p> : null}
                {ratingStatus?.error ? <p className="admin-alert admin-alert--error" role="alert">{ratingStatus.error}</p> : null}
            </div>
            <label className="field">
              <span className="field__label">Transfer Type</span>
              <input
                className="admin-input"
                name="transferType"
                value={transferType}
                onChange={(event) => setTransferType(event.target.value)}
              />
            </label>
            <div className="field field--full admin-toggle-field">
              <span className="field__label">Homepage Feature Status</span>
              <div className="admin-toggle-card">
                <div>
                  <strong>Homepage feature status: {homepageFeatured ? "Featured" : "Not featured"}</strong>
                  <p>
                    Manage homepage placement, order, and featured list membership from{" "}
                    <Link href="/admin/settings/homepage/features">Homepage Featured Retreats</Link>.
                  </p>
                </div>
                <span className={`badge ${homepageFeatured ? "is-featured" : "is-muted"}`}>
                  {homepageFeatured ? "Featured" : "Not featured"}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className={`admin-form-section${activeEditorTab !== "details" ? " is-editor-tab-hidden" : ""}`} id="details">
          <div className="admin-form-section__header">
            <h3 className="admin-form-section__title">Details</h3>
            <p className="admin-form-section__help">
              Public-facing {labels.singular.toLowerCase()} copy, highlights, and meal plan tags.
            </p>
          </div>

          <div className="form-grid">
            <label className="field field--full">
              <span className="field__label">Public Story Title</span>
              <input
                className="admin-input"
                name="seoTitle"
                value={seoTitle}
                onChange={(event) => setSeoTitle(event.target.value)}
                placeholder="e.g. Where art, nature, and joy come together"
              />
            </label>
            <label className="field field--full">
              <span className="field__label">Main Description</span>
              <textarea
                className="admin-textarea"
                name="description"
                value={descriptionValue}
                onChange={(event) => setDescriptionValue(event.target.value)}
              />
            </label>
            <label className="field field--full">
              <span className="field__label">Highlights</span>
              <textarea
                className="admin-textarea"
                name="highlights"
                value={highlightsValue}
                onChange={(event) => setHighlightsValue(event.target.value)}
                placeholder="One highlight per line"
              />
            </label>
            <label className="field field--full">
              <span className="field__label">Meal Plans</span>
              <textarea
                className="admin-textarea"
                name="mealPlans"
                value={mealPlansValue}
                onChange={(event) => setMealPlansValue(event.target.value)}
                placeholder="One meal plan per line"
              />
            </label>
            <label className="field">
              <span className="field__label">Butler Service</span>
              <select className="admin-select" name="butlerService" value={butlerService} onChange={(event) => setButlerService(event.target.value)}>
                <option value="">{resort.butlerService?.displayName || resort.butlerService?.description
                  ? `Keep current: ${resort.butlerService.displayName || resort.butlerService.description}`
                  : "Not set — select an option"}</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
                <option value="Yes (T&C Apply)">Yes (T&amp;C Apply)</option>
              </select>
              <span className="field__help">Shown in the summary facts on the property page.</span>
            </label>
            <div className="field field--full">
              <span className="field__label">Curated Moments</span>
              <p className="field__help">These cards appear on the public resort page. Add only moments that are true for this resort.</p>
              <CuratedMomentsEditor
                moments={curatedMoments}
                setMoments={setCuratedMoments}
                mediaLibrary={mediaLibrary}
                mediaFolder={`media-library/${propertyType === "resort" ? "resorts" : propertyType}/icons`}
              />
            </div>
          </div>
        </section>

        <div className={activeEditorTab !== "rooms" ? "is-editor-tab-hidden" : ""}>
          <RoomTypeEditor
            rooms={rooms}
            setRooms={setRooms}
            mediaLibrary={mediaLibrary}
            propertyLabel={labels.singular}
            mediaFolder={`media-library/${propertyType === "resort" ? "resorts" : propertyType}`}
          />
        </div>

        <section className={`admin-form-section${activeEditorTab !== "media" ? " is-editor-tab-hidden" : ""}`} id="media">
          <div className="admin-form-section__header">
            <h3 className="admin-form-section__title">Media</h3>
            <p className="admin-form-section__help">
              Focus the public workflow on the {labels.singular.toLowerCase()} banner image and room photos. Gallery fields are still available
              but kept secondary.
            </p>
          </div>

          <MediaField
            label={`${labels.singular} banner image`}
            inputName="heroImageUrl"
            fileName="heroImageFile"
            accept="image/png,image/jpeg,image/webp"
            value={heroImageUrl}
            library={mediaLibrary}
            folder={`media-library/${propertyType === "resort" ? "resorts" : propertyType}`}
            helper={`Primary hero image for the ${labels.singular.toLowerCase()} listing, homepage feature, and property page.`}
            onChange={setHeroImageUrl}
          />

          {resort.id ? (
            <BrochureUploadControl resortId={resort.id} resortName={resort.name ?? labels.singular} initialPath={resort.brochurePath ?? ""} propertyType={propertyType} />
          ) : null}

          <div className="field field--full">
            <span className="field__label">Optional Gallery URLs</span>
            <textarea
              className="admin-textarea admin-textarea--compact"
              name="galleryMediaUrls"
              defaultValue={(resort.galleryMediaUrls ?? []).join("\n")}
              placeholder="One image URL per line"
            />
            <p className="field__help">Kept for backend compatibility, but not the main public workflow.</p>
          </div>
        </section>

        <section className={`admin-form-section${activeEditorTab !== "seo" ? " is-editor-tab-hidden" : ""}`} id="seo-publish">
          <div className="admin-form-section__header">
            <h3 className="admin-form-section__title">SEO & Publish</h3>
            <p className="admin-form-section__help">
              Review metadata, generate copy, and publish with a clear final checklist.
            </p>
          </div>

          <div className="admin-form-actions admin-form-actions--start">
            <button
              className="admin-btn admin-btn--secondary"
              type="button"
              onClick={handleGenerateSeo}
              disabled={isGeneratingSeo}
            >
              <Sparkles className="admin-icon" />
              {isGeneratingSeo ? "Generating SEO..." : "Generate SEO"}
            </button>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field__label">Story Title / SEO Title</span>
              <input className="admin-input" value={seoTitle} onChange={(event) => setSeoTitle(event.target.value)} />
            </label>
            <label className="field field--full">
              <span className="field__label">SEO Description</span>
              <textarea
                className="admin-textarea"
                name="seoDescription"
                value={seoDescription}
                onChange={(event) => setSeoDescription(event.target.value)}
              />
            </label>
            <label className="field field--full">
              <span className="field__label">SEO Summary</span>
              <textarea
                className="admin-textarea"
                name="seoSummary"
                value={seoSummary}
                onChange={(event) => setSeoSummary(event.target.value)}
              />
            </label>
          </div>

          <div className="admin-checklist-card">
            <h4>Content Checklist</h4>
            <ul>
              <li>{name.trim() ? "✓" : "•"} {labels.singular} name added</li>
              <li>{heroImageUrl.trim() ? "✓" : "•"} Banner image added</li>
              <li>{descriptionValue.trim() ? "✓" : "•"} Description added</li>
              <li>{rooms.length ? "✓" : "•"} Room types added</li>
              <li>{rooms.some((room) => splitLines(room.amenities).length) ? "✓" : "•"} Room amenities added</li>
              <li>{seoDescription.trim() ? "✓" : "•"} SEO description added</li>
            </ul>
          </div>

          {seoStatus?.message ? <p className="admin-alert admin-alert--success">{seoStatus.message}</p> : null}
          {seoStatus?.error ? <p className="admin-alert admin-alert--error">{seoStatus.error}</p> : null}
        </section>

        <div className="admin-form-actions resort-workspace__footer-actions">
          <Link href={labels.adminBasePath} className="admin-btn admin-btn--ghost">
            Cancel
          </Link>
          {status === "archived" ? (
            <>
              {resort.id ? (
                <button className="admin-btn admin-btn--danger" type="submit" form={`delete-resort-${resort.id}`} disabled={deletePending}>
                  {deletePending ? <InlineSpinner /> : null}
                  {deletePending ? `Deleting ${labels.singular}...` : `Delete ${labels.singular}`}
                </button>
              ) : null}
              <button className="admin-btn admin-btn--primary" type="submit" name="submitIntent" value="restoreDraft" disabled={pending}>
                {pending && pendingIntent === "restoreDraft" ? <InlineSpinner /> : null}Restore to Draft
              </button>
            </>
          ) : status === "published" ? (
            <>
              <button className="admin-btn admin-btn--secondary" type="submit" name="submitIntent" value="unpublish" disabled={pending}>
                {pending && pendingIntent === "unpublish" ? <InlineSpinner /> : null}Unpublish to Draft
              </button>
              <button className="admin-btn admin-btn--danger" type="submit" name="submitIntent" value="archive" disabled={pending}>
                {pending && pendingIntent === "archive" ? <InlineSpinner /> : null}Archive
              </button>
              <button className="admin-btn admin-btn--primary" type="submit" name="submitIntent" value="updatePublished" disabled={pending}>
                {pending && pendingIntent === "updatePublished" ? <InlineSpinner /> : null}
                {pending ? "Saving..." : `Update Published ${labels.singular}`}
              </button>
            </>
          ) : (
            <>
              {mode === "edit" ? (
                <button className="admin-btn admin-btn--danger" type="submit" name="submitIntent" value="archive" disabled={pending}>
                  {pending && pendingIntent === "archive" ? <InlineSpinner /> : null}Archive
                </button>
              ) : null}
              <button className="admin-btn admin-btn--secondary" type="submit" name="submitIntent" value="saveDraft" disabled={pending}>
                {pending && pendingIntent === "saveDraft" ? <InlineSpinner /> : null}Save Draft
              </button>
              <button className="admin-btn admin-btn--primary" type="submit" name="submitIntent" value="publish" disabled={pending} data-admin-feedback-title={`Publishing ${labels.singular.toLowerCase()}...`}>
                {pending && pendingIntent === "publish" ? <InlineSpinner /> : null}
                {pending ? "Publishing..." : `Publish ${labels.singular}`}
              </button>
            </>
          )}
        </div>

        <StatusMessage message={state?.message} error={state?.error} />
      </form>

      <aside className="resort-editor-sidebar">
        <section className="resort-editor-sidecard">
          <div className="resort-editor-sidecard__head">
            <span>Status</span>
            <span className={`badge ${statusTone({ status, isFeaturedHomepage: homepageFeatured })}`}>{statusLabel({ status, isFeaturedHomepage: homepageFeatured })}</span>
          </div>
          <button
            className="admin-btn admin-btn--primary"
            type="submit"
            form={formId}
            name="submitIntent"
            value={status === "published" ? "updatePublished" : "publish"}
            disabled={pending || status === "archived"}
            data-admin-feedback-title={status === "published" ? `Saving ${labels.singular.toLowerCase()}...` : `Publishing ${labels.singular.toLowerCase()}...`}
          >
            {pending && pendingIntent === (status === "published" ? "updatePublished" : "publish") ? <InlineSpinner /> : null}
            {pending ? "Saving..." : status === "published" ? "Save Changes" : `Publish ${labels.singular}`}
          </button>
          {status === "published" ? (
            <button className="admin-btn admin-btn--secondary" type="submit" form={formId} name="submitIntent" value="unpublish" disabled={pending}>
              {pending && pendingIntent === "unpublish" ? <InlineSpinner /> : null}Unpublish to Draft
            </button>
          ) : status !== "archived" ? (
            <button className="admin-btn admin-btn--secondary" type="submit" form={formId} name="submitIntent" value="saveDraft" disabled={pending}>
              {pending && pendingIntent === "saveDraft" ? <InlineSpinner /> : null}Save Draft
            </button>
          ) : null}
          <dl className="resort-editor-summary resort-editor-visibility">
            <div><dt>Show on website</dt><dd>{status === "published" ? "On" : "Off"}</dd></div>
            <div><dt>Include in search</dt><dd>{status === "published" ? "On" : "Off"}</dd></div>
          </dl>
        </section>

        <section className="resort-editor-sidecard">
          <h3>Summary</h3>
          <dl className="resort-editor-summary">
            <div><dt>Star Rating</dt><dd>{category || "Not set"}</dd></div>
            <div><dt>Atoll</dt><dd>{location || "Not set"}</dd></div>
            <div><dt>Transfer</dt><dd>{transferType || "Not set"}</dd></div>
            <div><dt>Villas</dt><dd>{rooms.length} types</dd></div>
          </dl>
        </section>

        <section className="resort-editor-sidecard">
          <h3>Quick Actions</h3>
          {previewHref ? <Link className="admin-btn admin-btn--secondary" href={previewHref} target="_blank">Preview on website</Link> : null}
          <button className="admin-btn admin-btn--secondary" type="button" onClick={handleGenerateSeo} disabled={isGeneratingSeo}>Generate SEO with AI</button>
          {mode === "edit" && status !== "archived" ? (
            <button className="admin-btn admin-btn--danger" type="submit" form={formId} name="submitIntent" value="archive" disabled={pending}>{pending && pendingIntent === "archive" ? <InlineSpinner /> : null}Archive {labels.singular}</button>
          ) : null}
        </section>
      </aside>
      </div>

      {resort.id ? (
        <form
          id={`delete-resort-${resort.id}`}
          action={deleteAction}
          onSubmit={(event) => {
            if (!window.confirm(`Delete ${resort.name || labels.singular}? This permanently removes the property. Archiving is usually safer.`)) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="id" value={resort.id} />
          <input type="hidden" name="propertyType" value={propertyType} />
        </form>
      ) : null}
      <ActionMessage state={deleteState} />
    </section>
  );
}

export function ResortManagerListView({
  resorts,
  propertyType = "resort",
  labels = resortLabels
}: {
  resorts: ResortRecord[];
  propertyType?: PropertyType;
  labels?: PropertyLabels;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ResortFilter>("all");
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);
  const [bulkPublishState, bulkPublishAction] = useActionState(publishSelectedDraftsAction, undefined);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteResortAction, undefined);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { startAction } = useAdminActionFeedback();
  const deleteFormId = `delete-${propertyType}-form`;

  useEffect(() => {
    if (!deletePending) setDeletingId(null);
  }, [deletePending]);

  const filteredResorts = useMemo(() => {
    return resorts.filter((resort) => {
      const matchesQuery =
        !query.trim() ||
        [resort.name, resort.location, resort.category, resort.slug]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(query.trim().toLowerCase()));

      if (!matchesQuery) {
        return false;
      }

      if (filter === "published") {
        return resort.status === "published";
      }

      if (filter === "draft") {
        return resort.status === "draft";
      }

      if (filter === "featured") {
        return resort.status === "published" && resort.isFeaturedHomepage;
      }

      if (filter === "archived") {
        return resort.status === "archived";
      }

      return true;
    });
  }, [filter, query, resorts]);
  const filteredDrafts = useMemo(() => filteredResorts.filter((resort) => resort.status === "draft"), [filteredResorts]);
  const selectedDraftSet = useMemo(() => new Set(selectedDraftIds), [selectedDraftIds]);
  const allFilteredDraftsSelected = filteredDrafts.length > 0 && filteredDrafts.every((resort) => selectedDraftSet.has(resort.id));

  useEffect(() => {
    const draftIds = new Set(resorts.filter((resort) => resort.status === "draft").map((resort) => resort.id));
    setSelectedDraftIds((current) => current.filter((id) => draftIds.has(id)));
  }, [resorts]);

  function toggleDraftSelection(id: string) {
    setSelectedDraftIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function toggleFilteredDrafts() {
    if (allFilteredDraftsSelected) {
      const visibleDraftIds = new Set(filteredDrafts.map((resort) => resort.id));
      setSelectedDraftIds((current) => current.filter((id) => !visibleDraftIds.has(id)));
      return;
    }

    setSelectedDraftIds((current) => Array.from(new Set([...current, ...filteredDrafts.map((resort) => resort.id)])));
  }

  const filterOptions: Array<{ id: ResortFilter; label: string }> = [
    { id: "all", label: "All" },
    { id: "published", label: "Published" },
    { id: "draft", label: "Draft" },
    { id: "featured", label: "Featured" }
  ];

  return (
    <div className="stack admin-list-page property-list-page">
      <div className="table-toolbar resort-manager-toolbar">
        <div className="table-toolbar-left">
          <label className="tbl-search resort-search-field" htmlFor="property-search">
            <Search className="admin-icon" />
            <input
              id="property-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${labels.plural.toLowerCase()}...`}
            />
          </label>

          <div className="resort-filter-pills" role="tablist" aria-label={`${labels.singular} filters`}>
            {filterOptions.map((option) => (
              <button key={option.id} type="button" className={filter === option.id ? "is-active" : ""} onClick={() => setFilter(option.id)}>
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="table-toolbar-right">
          <span className="tbl-count">
            {filteredResorts.length} {labels.plural.toLowerCase()}
          </span>
          <Link href={`${labels.adminBasePath}/new`} className="tbl-add">
            + Add {labels.singular}
          </Link>
        </div>
      </div>

      <form
        action={bulkPublishAction}
        className="admin-bulk-publish-panel"
        onSubmit={(event) => {
          if (!selectedDraftIds.length) {
            event.preventDefault();
          }
        }}
      >
        <input type="hidden" name="propertyType" value={propertyType} />
        {selectedDraftIds.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
        <div className="admin-bulk-publish-panel__copy">
          <strong>Publish drafts to live website</strong>
          <span>
            Select draft {labels.plural.toLowerCase()} below, or select all visible drafts from the current filter.
          </span>
        </div>
        <div className="admin-bulk-publish-panel__actions">
          <button
            className="admin-btn admin-btn--secondary"
            type="button"
            onClick={toggleFilteredDrafts}
            disabled={!filteredDrafts.length}
          >
            {allFilteredDraftsSelected ? "Clear visible drafts" : `Select all visible drafts (${filteredDrafts.length})`}
          </button>
          <SubmitButton
            idleLabel={`Publish selected (${selectedDraftIds.length})`}
            pendingLabel="Publishing..."
            icon={<Rocket className="admin-icon" />}
            disabled={!selectedDraftIds.length}
            feedbackTitle="Publishing selected drafts"
            feedbackMessage={`Publishing selected ${labels.plural.toLowerCase()} to the live website.`}
          />
        </div>
        <ActionMessage state={bulkPublishState} />
      </form>

      {filteredResorts.length ? (
        <div className="data-list property-data-list">
          <div className="list-head property-list-head" aria-hidden="true">
            <span>Select</span>
            <span>Property</span>
            <span>Status</span>
            <span>Updated</span>
            <span>Actions</span>
          </div>

          {filteredResorts.map((resort) => {
            const tags = propertyListTags(resort);
            const canBulkPublish = resort.status === "draft";
            const checkboxId = `select-${propertyType}-${resort.id}`;

            return (
              <article className="list-row property-list-row" key={resort.id}>
                <div className="lr-select">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={selectedDraftSet.has(resort.id)}
                    onChange={() => toggleDraftSelection(resort.id)}
                    disabled={!canBulkPublish}
                    aria-label={`Select ${resort.name} for publishing`}
                  />
                </div>
                <div className="lr-thumb-wrap">
                  {resort.heroImageUrl ? (
                    <img
                      className="lr-thumb"
                      src={optimizedImageUrl(resort.heroImageUrl, { width: 520, height: 320, quality: 72 })}
                      alt={resort.name}
                      width={96}
                      height={72}
                      loading="lazy"
                    />
                  ) : (
                    <div className="lr-thumb-ph">
                      <ImageIcon className="admin-icon" />
                      <span>{labels.singular} image</span>
                    </div>
                  )}
                </div>

                <div className="lr-info">
                  <div className="lr-name">{resort.name}</div>
                  <div className="lr-cat">{resort.category || propertyCategoryFallback()}</div>
                  <div className="lr-meta">
                    <span className="lr-meta-item">
                      <MapPin className="admin-icon" />
                      {resort.location || "Maldives"}
                    </span>
                    <span className="lr-meta-item">{resort.transferType || propertyTransferFallback()}</span>
                    <span className="lr-meta-item">{propertyUnitLabel(resort.roomCount ?? resort.roomTypes.length)}</span>
                  </div>

                  {tags.length ? (
                    <div className="lr-tags">
                      {tags.map((tag) => (
                        <span className="lr-tag" key={tag}>{tag}</span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="lr-status">
                  <span className={`status-pill ${listStatusClass(resort.status)}`}>{listStatusLabel(resort.status)}</span>
                  {resort.isFeaturedHomepage ? (
                    <span className="lr-tag lr-tag-featured">
                      <Star className="admin-icon" />
                      Featured
                    </span>
                  ) : null}
                </div>

                <div className="lr-updated">Updated {formatUpdatedLabel(resort.updatedAt)}</div>

                <div className="lr-actions">
                  <Link className="act-btn" href={`${labels.adminBasePath}/${resort.id}/edit`} aria-label={`Edit ${resort.name}`} title={`Edit ${resort.name}`}>
                    <Pencil className="admin-icon" />
                  </Link>
                  {resort.slug ? (
                    <Link className="act-btn" href={`${labels.publicBasePath}/${resort.slug}`} target="_blank" aria-label={`Preview ${resort.name}`} title={`Preview ${resort.name}`}>
                      <Eye className="admin-icon" />
                    </Link>
                  ) : null}
                  <button
                    className="act-btn act-btn-danger"
                    type="submit"
                    form={deleteFormId}
                    name="id"
                    value={resort.id}
                    aria-label={`Delete ${resort.name}`}
                    title={`Delete ${resort.name}`}
                    data-admin-feedback-managed="true"
                    disabled={deletePending}
                  >
                    {deletePending && deletingId === resort.id ? <InlineSpinner /> : <Trash2 className="admin-icon" />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="admin-empty-panel">
          <h3>No {labels.plural.toLowerCase()} found</h3>
          <p>Try a different filter or add your first {labels.singular.toLowerCase()} to start building this collection.</p>
        </div>
      )}
      <form
        id={deleteFormId}
        action={deleteAction}
        onSubmit={(event) => {
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          const id = submitter instanceof HTMLButtonElement ? submitter.value : "";
          const resort = resorts.find((item) => item.id === id);
          if (!resort || !window.confirm(`Delete ${resort.name}? This permanently removes the property. Archiving is usually safer.`)) {
            event.preventDefault();
            return;
          }
          setDeletingId(id);
          startAction({ title: `Deleting ${resort.name}...` });
        }}
      >
        <input type="hidden" name="propertyType" value={propertyType} />
      </form>
      <ActionMessage state={deleteState} />
    </div>
  );
}
export function SeedResortsButton() {
  const [state, action] = useActionState(seedResortsAction, undefined);
  return (
    <form action={action}>
      <SubmitButton idleLabel="Seed Starter Properties" pendingLabel="Seeding..." variant="secondary" />
      <ActionMessage state={state} />
    </form>
  );
}
