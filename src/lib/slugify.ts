/**
 * Slug helpers for course URLs.
 * Pure functions — safe to use on both server (API handlers) and client (admin UI).
 */

/** Convert any string into a URL-friendly slug: lowercase, accent-free, dashes. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip combining accents (à -> a, è -> e, ...)
    .replace(/[^a-z0-9]+/g, "-") // runs of non-alphanumerics -> single dash
    .replace(/^-+|-+$/g, "") // trim leading/trailing dashes
    .slice(0, 100);
}

/** Make a slug unique against other courses (appends -2, -3, ...). */
export function uniqueSlug(
  slug: string,
  taken: (slug: string) => Promise<boolean>,
): Promise<string> {
  return (async () => {
    let candidate = slug || "corso";
    let n = 2;
    while (await taken(candidate)) {
      candidate = `${slug || "corso"}-${n}`;
      n += 1;
    }
    return candidate;
  })();
}
