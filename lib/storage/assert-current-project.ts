/** Prevent saved media from depending on a different Supabase project's storage. */
export function assertCurrentProjectStorageUrls(value: unknown) {
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!projectUrl) return;
  const expectedHost = new URL(projectUrl).hostname;

  function check(item: unknown): void {
    if (typeof item === "string") {
      const matches = item.matchAll(/https?:\/\/([a-z0-9-]+)\.supabase\.co\/storage\/v1\/(?:object|render\/image)\//gi);
      for (const match of matches) {
        if (`${match[1].toLowerCase()}.supabase.co` !== expectedHost) {
          throw new Error("This image belongs to another Supabase project. Upload it to this site's Media Library before saving.");
        }
      }
    } else if (Array.isArray(item)) {
      item.forEach(check);
    } else if (item && typeof item === "object") {
      Object.values(item).forEach(check);
    }
  }

  check(value);
}
