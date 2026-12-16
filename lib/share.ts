/** Turns a site path into a full link on the given origin; full links pass through unchanged. */
export function resolveShareUrl(url: string, origin: string): string {
  try {
    return new URL(url, origin).toString();
  } catch {
    return url;
  }
}
