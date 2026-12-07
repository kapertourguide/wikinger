import { spriteInfo } from "../render/spriteInfo";

/**
 * Icons für die Oberfläche: Die Werkstatt rendert zu Waren und Gebäuden ein bildfüllendes Icon
 * (public/sprites/<name>_icon.png). Gibt es keins, bleibt die Oberfläche beim Text.
 */
export const wareIcon = (type: string) => `ware_${type}_icon`;
export const buildingIcon = (type: string) => `building_${type}_icon`;

export function iconUrl(key: string): string | null {
  return spriteInfo.has(key) ? `${import.meta.env.BASE_URL}sprites/${key}.png` : null;
}

export function iconImg(key: string, size: number, alt = ""): HTMLImageElement | null {
  const url = iconUrl(key);
  if (!url) return null;
  const img = document.createElement("img");
  img.src = url;
  img.width = size;
  img.height = size;
  img.alt = alt;
  img.className = "icon";
  img.draggable = false;
  return img;
}
