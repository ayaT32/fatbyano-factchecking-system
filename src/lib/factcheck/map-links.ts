import type { PossiblePlace } from "./types";

/** The place on the map, from above and from the street (links that need no key). */
export function mapLinks({ lat, lon, name, tools, placeId, gps }: PossiblePlace) {
  const maps = "https://www.google.com/maps";
  // the coordinates of a place from the photo's clues are an estimate, so search for its name
  const map =
    name && tools.includes("clues") && !gps
      ? `${maps}/search/?api=1&query=${encodeURIComponent(name)}${placeId ? `&query_place_id=${encodeURIComponent(placeId)}` : ""}`
      : `${maps}?q=${lat},${lon}`;
  const links: [ar: string, en: string, href: string][] = [
    ["خريطة", "Map", map],
    [
      "قمر صناعي",
      "Satellite",
      `${maps}/@?api=1&map_action=map&center=${lat},${lon}&zoom=16&basemap=satellite`,
    ],
    ["عرض الشارع", "Street View", `${maps}/@?api=1&map_action=pano&viewpoint=${lat},${lon}`],
    ["Google Earth", "Google Earth", `https://earth.google.com/web/search/${lat},${lon}`],
  ];
  return links;
}
