/**
 * Built-in covers for the wizard's game cards (616×353), kept in public/games so the page loads nothing from a third
 * party: the publisher's Steam store capsule, or for Valorant and League of Legends art from Riot's own sites.
 * Fortnite and Minecraft have none; the panel can upload a cover for any game.
 */
const BUILT_IN = new Set(["valorant", "lol", "cs2", "apex", "pubg", "r6", "gta5", "rdr2", "cyberpunk", "eldenring", "bg3", "forza5", "fc25", "warzone"]);

export type GameCover = { kind: "server"; id: string } | { kind: "static"; src: string };

export const builtInCover = (key: string) => (BUILT_IN.has(key) ? `/games/${key}.webp` : null);

/** The panel's upload wins; otherwise the built-in cover; otherwise null (the card shows the game's short mark). */
export const coverFor = (key: string, uploads: Record<string, string>): GameCover | null => {
  const upload = uploads[key];
  if (upload) return { kind: "server", id: upload };
  const src = builtInCover(key);
  return src ? { kind: "static", src } : null;
};
