export function getCardImageUrl(image: string | null, apiBaseUrl: string): string | null {
  if (!image) return null;

  try {
    const url = new URL(image);
    if (url.protocol !== "https:" || url.hostname !== "assets.tcgdex.net" || url.username || url.password) {
      return image;
    }

    const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (segments.at(-1) === "high.webp" || segments.at(-1) === "low.webp") segments.pop();
    if (segments.length < 4 || segments.some((segment) => !/^[a-zA-Z0-9._-]+$/.test(segment) || segment === "." || segment === "..")) {
      return image;
    }

    const baseUrl = apiBaseUrl.replace(/\/+$/, "");
    const path = segments.map(encodeURIComponent).join("/");
    return `${baseUrl}/api/images/tcgdex/${path}/high.webp`;
  } catch {
    return image;
  }
}
