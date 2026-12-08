// The project's named sprites (Project.sprites): looks saved from the Sprite Designer under a name, shown in the Project
// Explorer under Sprites, and used in code as "@name" (Game1.AddSprite("player", "@player", 400, 300)). Changing the sprite in
// the designer changes it everywhere the name is used, without touching the code. Ask AI is told the names (ai/context.ts).
import type { Project } from '../model/types';
import { isSpriteLook } from './recipe';

/** A sprite name: a letter, then letters, digits and underscores (as a VB name), at most 40 characters. */
export const SPRITE_NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
/** A look that names a project sprite: "@player". */
const NAMED_RE = /^@([A-Za-z][A-Za-z0-9_]*)$/;

/** The name in a look that names a sprite ("@player" -> "player"), or null. */
export function lookName(spec: string): string | null {
  return NAMED_RE.exec(spec.trim())?.[1] ?? null;
}

/** The project's key for `name` (names are not case-sensitive, as in VB), or undefined. */
export function spriteKey(sprites: Readonly<Record<string, string>> | undefined, name: string): string | undefined {
  const n = name.toLowerCase();
  return sprites ? Object.keys(sprites).find(k => k.toLowerCase() === n) : undefined;
}

/** The look a project sprite has, by name; undefined when the project has none by that name. */
export function namedLook(sprites: Readonly<Record<string, string>> | undefined, name: string): string | undefined {
  const k = spriteKey(sprites, name);
  return k === undefined ? undefined : sprites![k];
}

/** What is wrong with a name for a new sprite (null: it can be used). `except`: the sprite being renamed. */
export function spriteNameProblem(sprites: Readonly<Record<string, string>> | undefined, name: string, except?: string, sounds?: Readonly<Record<string, string>>): string | null {
  if (!name.trim()) return 'Give the sprite a name.';
  if (!SPRITE_NAME_RE.test(name)) return 'A sprite name starts with a letter and has only letters, digits and _ (such as player or enemy_1).';
  const k = spriteKey(sprites, name);
  if (k !== undefined && k.toLowerCase() !== except?.toLowerCase()) return `The project already has a sprite named ${k}.`;
  const s = spriteKey(sounds, name);
  if (s !== undefined) return `The project has a sound named @${s}: a sprite needs another name.`;
  return null;
}

/** The project's sprites in name order, as [name, look]. */
export function projectSprites(p: Pick<Project, 'sprites'>): [string, string][] {
  return Object.entries(p.sprites ?? {}).sort(([a], [b]) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

/** Whether a value read from a project file is a well-formed sprite list (names and pixel-art looks). */
export function validSprites(v: unknown): Record<string, string> | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const out: Record<string, string> = {};
  for (const [k, look] of Object.entries(v as Record<string, unknown>)) {
    if (SPRITE_NAME_RE.test(k) && typeof look === 'string' && isSpriteLook(look) && spriteKey(out, k) === undefined) out[k] = look;
  }
  return out;
}

/** The text for an unknown "@name". */
export const unknownSpriteText = (name: string): string =>
  `There is no sprite named @${name} in the project (Project Explorer, Sprites; Tools > Sprite Designer saves one).`;
