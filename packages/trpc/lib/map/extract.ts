export interface LatLng {
  lat: number;
  lng: number;
}

export function parsePlaceTags(names: string[]): {
  orte: string[];
  region: string | null;
} {
  const orte: string[] = [];
  let region: string | null = null;
  for (const name of names) {
    const match = /^\s*(ort|region):(.*)$/i.exec(name);
    const value = match?.[2].trim();
    if (!match || !value) {
      continue;
    }
    if (match[1].toLowerCase() === "ort") {
      orte.push(value);
    } else {
      region ??= value;
    }
  }
  return { orte, region };
}

export function toLatLng(lat: unknown, lng: unknown): LatLng | null {
  const point = {
    lat: parseFloat(String(lat)),
    lng: parseFloat(String(lng)),
  };
  const valid =
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180 &&
    !(point.lat === 0 && point.lng === 0);
  return valid ? point : null;
}

function findGeo(node: unknown, depth = 0): LatLng | null {
  if (!node || typeof node !== "object" || depth > 20) {
    return null;
  }
  const record = node as Record<string, unknown>;
  const own = toLatLng(record.latitude, record.longitude);
  if (own) {
    return own;
  }
  for (const value of Object.values(record)) {
    const found = findGeo(value, depth + 1);
    if (found) {
      return found;
    }
  }
  return null;
}

function metaContent(html: string, key: string): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^<>]{0,2000}>/gi)) {
    const name = /\b(?:name|property)\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1];
    if (name?.toLowerCase() === key) {
      return /\bcontent\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? null;
    }
  }
  return null;
}

// Page content is untrusted: all scanning has to stay linear on 2 MB of junk.
function* jsonLdBodies(html: string): Generator<string> {
  const lower = html.toLowerCase();
  const opener = /<script\b[^<>]{0,500}>/g;
  while (opener.exec(lower)) {
    const start = opener.lastIndex;
    const end = lower.indexOf("</script>", start);
    if (end < 0) {
      return;
    }
    if (
      /type\s*=\s*["']application\/ld\+json["']/.test(
        lower.slice(lower.lastIndexOf("<script", start - 1), start),
      )
    ) {
      yield html.slice(start, end);
    }
    opener.lastIndex = end;
  }
}

export function extractCoordinates(html: string): LatLng | null {
  for (const body of jsonLdBodies(html)) {
    try {
      const found = findGeo(JSON.parse(body));
      if (found) {
        return found;
      }
    } catch {
      // Broken JSON-LD on a third-party page: try the next source.
    }
  }

  const position = metaContent(html, "geo.position")?.split(/[;,]/);
  if (position) {
    const found = toLatLng(position[0], position[1]);
    if (found) {
      return found;
    }
  }

  return (
    toLatLng(
      metaContent(html, "place:location:latitude"),
      metaContent(html, "place:location:longitude"),
    ) ?? fromPageData(html)
  );
}

/** Formats used by hiking portals that skip the standard markup. */
function fromPageData(html: string): LatLng | null {
  const geo = /"geocoordinates"\s*:\s*\{([^{}]{0,500})\}/i.exec(html)?.[1];
  if (geo) {
    const found = toLatLng(
      /"latitude"\s*:\s*"?(-?[\d.]+)/i.exec(geo)?.[1],
      /"longitude"\s*:\s*"?(-?[\d.]+)/i.exec(geo)?.[1],
    );
    if (found) {
      return found;
    }
  }

  // Route as [lng, lat] pairs: the first one is the start.
  const route = /data-coordinates="\[\[(-?[\d.]+),(-?[\d.]+)/i.exec(html);
  if (route) {
    const found = toLatLng(route[2], route[1]);
    if (found) {
      return found;
    }
  }

  const directions = /[?&;]daddr=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i.exec(html);
  return directions ? toLatLng(directions[1], directions[2]) : null;
}
