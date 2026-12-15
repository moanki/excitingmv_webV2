const DOCUMENT_TYPES: Record<string, string> = {
  pdf: "PDF", doc: "Word", docx: "Word", odt: "Word", rtf: "Word",
  xls: "Excel", xlsx: "Excel", ods: "Excel", csv: "CSV",
  ppt: "Presentation", pptx: "Presentation", odp: "Presentation",
  txt: "Text", md: "Text"
};

const DOCUMENT_MIME: Record<string, string> = {
  pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text", rtf: "application/rtf",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ods: "application/vnd.oasis.opendocument.spreadsheet", csv: "text/csv",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odp: "application/vnd.oasis.opendocument.presentation", txt: "text/plain", md: "text/plain"
};

export function documentType(filename: string) {
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  return DOCUMENT_TYPES[extension] ?? null;
}

export function validateDocumentName(filename: string) {
  if (!filename || filename.length > 180 || filename === "." || filename === ".." || /[\\/<>\x00-\x1f\x7f]/.test(filename)) {
    throw new Error("Invalid document filename.");
  }
  const type = documentType(filename);
  if (!type) throw new Error("Upload PDF, Word, Excel, PowerPoint, CSV, text, Markdown, or OpenDocument files.");
  return type;
}

export function documentContentType(filename: string) {
  validateDocumentName(filename);
  return DOCUMENT_MIME[filename.split(".").pop()!.toLowerCase()];
}

export function validateDocumentFolder(folderPath: string) {
  const parts = folderPath.split("/");
  if (folderPath.length > 300 || parts.length < 1 || parts.length > 5 || parts.some((part) => !part || part.length > 100 || part === "." || part === ".." || /[\\<>\x00-\x1f\x7f]/.test(part))) {
    throw new Error("Choose a folder with valid folder names (up to five levels).");
  }
  return parts.join("/");
}

export function parseDocumentRelativePath(relativePath: string) {
  const parts = relativePath.replaceAll("\\", "/").split("/");
  if (parts.length < 2) throw new Error("Select a folder containing document files.");
  const filename = parts.pop()!;
  const folderPath = validateDocumentFolder(parts.join("/"));
  const resourceType = validateDocumentName(filename);
  return { folderPath, filename, resourceType };
}
