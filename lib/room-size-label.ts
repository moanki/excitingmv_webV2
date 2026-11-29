export function normalizeRoomSizeLabel(value: string | null | undefined): string {
  return (value ?? "")
    .trim()
    .replace(/(?<![a-z])m(?:²|\^2|2)(?![a-z0-9])/gi, "sqm")
    .replace(/(\d)\s*sqm\b/gi, "$1 sqm");
}
