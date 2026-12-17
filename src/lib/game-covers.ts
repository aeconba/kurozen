/**
 * Built-in covers for the wizard's game cards: each publisher's own store capsule art (616×353) from its Steam page,
 * kept in public/games so the page loads nothing from a third party. Valorant, League of Legends, Fortnite and
 * Minecraft are not sold on Steam, so they have no built-in cover; the panel can upload one for any game.
 */
const BUILT_IN = new Set(["cs2", "apex", "pubg", "r6", "gta5", "rdr2", "cyberpunk", "eldenring", "bg3", "forza5", "fc25", "warzone"]);

export type GameCover = { kind: "server"; id: string } | { kind: "static"; src: string };

export const builtInCover = (key: string) => (BUILT_IN.has(key) ? `/games/${key}.webp` : null);

/** The panel's upload wins; otherwise the built-in cover; otherwise null (the card shows the game's short mark). */
export const coverFor = (key: string, uploads: Record<string, string>): GameCover | null => {
  const upload = uploads[key];
  if (upload) return { kind: "server", id: upload };
  const src = builtInCover(key);
  return src ? { kind: "static", src } : null;
};
