export function resolveTcgDexCardImage(
  originalImage: string | null | undefined,
  localizedImage: string | null | undefined
): string | null {
  return originalImage ?? localizedImage ?? null;
}

export function tcgDexImageUrl(pathname: string): string | null {
  const prefix = "/api/images/tcgdex/";
  if (!pathname.startsWith(prefix)) return null;

  let segments: string[];
  try {
    segments = pathname.slice(prefix.length).split("/").map(decodeURIComponent);
  } catch {
    return null;
  }
  if (
    segments.length !== 5 ||
    segments[4] !== "high.webp" ||
    segments.some((segment) => !/^[a-zA-Z0-9._-]+$/.test(segment) || segment === "." || segment === "..")
  ) {
    return null;
  }

  return `https://assets.tcgdex.net/${segments.map(encodeURIComponent).join("/")}`;
}
