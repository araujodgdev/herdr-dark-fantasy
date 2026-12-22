// The characters. Each one is a whole look: its layout brings colours, font, backgrounds and icons.
// The same file sits in dark-fantasy, elf-settings and elf-toast.
import { shared } from "herdr";
import { PAINTINGS } from "./paintings.js";

const KEEP = "mods/dark-fantasy";
export const SCENES = [
  { id: "archer", slug: "watcher", name: "The Watcher", place: "Elven forest at sunset", mood: "Moss, gold and leather", font: "Almendra",
    clip: `${KEEP}/scene.webp`, still: `${KEEP}/scene.png`, dark: "#23150d", metal: "#c08a2c" },
  { id: "mage", slug: "archmage", name: "The Archmage", place: "Flooded library under the moon", mood: "Moonlight, silver and sapphire", font: "Caudex", dark: "#141f33", metal: "#8fb4e6" },
  { id: "knight", slug: "knight", name: "The Sworn Knight", place: "Bridge over the abyss, in a blizzard", mood: "Snow, steel and crimson", font: "Grenze Gotisch", dark: "#1c2227", metal: "#c98079" },
  { id: "druid", slug: "druid", name: "The Antlered Druid", place: "Glowing swamp, in the mist", mood: "Teal, jade and lilac", font: "Uncial Antiqua", dark: "#0c2624", metal: "#bd9be0" },
  { id: "smith", slug: "runesmith", name: "The Runesmith", place: "Forge in the heart of the mountain", mood: "Soot, copper and ember", font: "Metamorphous", dark: "#26201d", metal: "#dd8a55" },
  { id: "shadow", slug: "shadow", name: "The Shadow", place: "Gothic rooftops, in the storm", mood: "Slate, violet and amber", font: "Texturina", dark: "#211b2b", metal: "#dba24a" },
].map((s) => ({ layout: `dark-fantasy-${s.slug}`, focus: 51, ...s, icons: s.slug,
  painting: `${KEEP}/scenes/${s.id}/painting.jpg`, blood: `${KEEP}/scenes/${s.id}/blood.png`, face: `${KEEP}/scenes/${s.id}/face.png`,
  frame: s.id === "archer" ? `${KEEP}/frame.svg` : `${KEEP}/frame-${s.id}.svg` }));

export const current = () => SCENES.find((s) => s.layout === shared("layout")) ?? SCENES[0];
// Its painting: { painted, ratio (width / height), focus (centre of the panel's slice, % of the width), home,
// clip (the animated scene, framed at home) }.
export const memory = (s) => {
  const p = PAINTINGS[s.id], home = p?.focus ?? s.focus;
  return { painted: Boolean(p), clip: p?.clip ? (s.clip ?? `${KEEP}/scenes/${s.id}/scene.webp`) : null, ratio: p?.ratio ?? 16 / 9, home, focus: shared(`elf.scene.${s.id}`)?.focus ?? home };
};
// The focus that keeps a slice of `share` (0..1) of the width inside the painting.
export const inside = (focus, share) => Math.max(share * 50, Math.min(100 - share * 50, focus));
// The window that shows a whole painting, border included.
export const wholeSize = (ratio) => { const height = Math.min(691, Math.round(1200 / ratio) + 16); return { width: Math.round((height - 16) * ratio) + 16, height }; };
