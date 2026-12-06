/**
 * Navigation helpers for Admin layouts.
 */

export function shouldHideBorderFrame(pathname: string | null): boolean {
  if (!pathname) return false;
  // /cubicon-preview: Robert wants the graphic at the top margin with no BuyFacts chrome above it.
  return pathname.startsWith("/admin") || pathname.startsWith("/cubicon-preview");
}
