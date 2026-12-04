import "server-only";

export type DeviceInfo = { device_category: "mobile" | "tablet" | "desktop"; browser: string; os: string };

/** Coarse device/browser classification from the User-Agent. The raw UA string is never stored. */
export function parseUserAgent(ua: string | null): DeviceInfo {
  const s = ua ?? "";
  const tablet = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(s);
  const mobile = !tablet && /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(s);
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /OPR\/|Opera/.test(s)
      ? "Opera"
      : /SamsungBrowser/.test(s)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS/.test(s)
          ? "Firefox"
          : /Chrome\/|CriOS/.test(s)
            ? "Chrome"
            : /Safari\//.test(s)
              ? "Safari"
              : "Other";
  const os = /Windows/.test(s)
    ? "Windows"
    : /Android/.test(s)
      ? "Android"
      : /iPhone|iPad|iPod/.test(s)
        ? "iOS"
        : /Mac OS X|Macintosh/.test(s)
          ? "macOS"
          : /Linux|X11/.test(s)
            ? "Linux"
            : "Other";
  return { device_category: tablet ? "tablet" : mobile ? "mobile" : "desktop", browser, os };
}

/** Traffic-source bucket from referrer host + utm_source. */
export function classifySource(referrerHost: string | null, utmSource: string | null): string {
  const hay = `${utmSource ?? ""} ${referrerHost ?? ""}`.toLowerCase();
  if (!hay.trim()) return "Direct";
  if (/whatsapp|wa\.me/.test(hay)) return "WhatsApp";
  if (/linkedin|lnkd/.test(hay)) return "LinkedIn";
  if (/facebook|fb\.|instagram/.test(hay)) return "Facebook / Instagram";
  if (/twitter|t\.co|x\.com/.test(hay)) return "X / Twitter";
  if (/google|bing|duckduckgo|yahoo/.test(hay)) return "Search";
  if (/mail|outlook|gmail/.test(hay)) return "Email";
  if (/telegram|t\.me/.test(hay)) return "Telegram";
  return utmSource ? "Other campaign" : "Other referral";
}
