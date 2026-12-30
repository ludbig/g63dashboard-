import { nothingOs } from "./nothing-os/index.js";
import { paper } from "./paper/index.js";
import type { SkinDefinition, SkinTokens } from "./types.js";

export type { SkinDefinition, SkinTokens };
export { nothingOs, paper };

export const skins: SkinDefinition[] = [nothingOs, paper];

export function getSkin(id: string): SkinDefinition {
  return skins.find((skin) => skin.id === id) ?? nothingOs;
}

export function skinStyle(tokens: SkinTokens): Record<string, string> {
  return {
    "--bg": tokens.bg,
    "--card": tokens.card,
    "--border": tokens.border,
    "--text": tokens.text,
    "--muted": tokens.muted,
    "--accent": tokens.accent,
    "--radius": tokens.radius,
    "--line": tokens.line,
    "--font-display": tokens.displayFont,
    "--font-sans": tokens.sansFont,
    "--font-text": tokens.textFont,
  };
}
