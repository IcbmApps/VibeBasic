// The project's named sounds and music (Project.sounds): made in Tools > Sound Designer, shown in the Project Explorer under Sounds
// and Music, and played in code as "@name" (Sfx1.Play "@boom", Sfx1.PlayNotes "@theme", 40, True). Changing one in the designer
// changes it everywhere the name is used, without touching the code; the AI is told the names (ai/context.ts). Sounds share their
// name space with the project's sprites, so "@name" always means one thing.
import type { Project } from '../model/types';
import { spriteKey, SPRITE_NAME_RE } from '../sprite/library';
import { closest } from './recipe';
import { isMusic } from './sound';

/** A sound text that names a project sound: "@boom". */
const NAMED_RE = /^\s*@([A-Za-z][A-Za-z0-9_]*)\s*$/;

/** The name in a sound text that names a project sound ("@boom" -> "boom"), or null. */
export function soundRef(text: string): string | null {
  return NAMED_RE.exec(String(text ?? ''))?.[1] ?? null;
}

/** The project's key for `name` (not case-sensitive), or undefined. */
export const soundKey = (sounds: Readonly<Record<string, string>> | undefined, name: string): string | undefined => spriteKey(sounds, name);

/** The text of a project sound, by name; undefined when the project has none by that name. */
export function namedSound(sounds: Readonly<Record<string, string>> | undefined, name: string): string | undefined {
  const k = soundKey(sounds, name);
  return k === undefined ? undefined : sounds![k];
}

/** The project's sounds and music in name order, as [name, text]. */
export function projectSounds(p: Pick<Project, 'sounds'>): [string, string][] {
  return Object.entries(p.sounds ?? {}).sort(([a], [b]) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}
/** The project's sound effects (not music), in name order. */
export const projectEffects = (p: Pick<Project, 'sounds'>): [string, string][] => projectSounds(p).filter(([, t]) => !isMusic(t));
/** The project's music, in name order. */
export const projectMusic = (p: Pick<Project, 'sounds'>): [string, string][] => projectSounds(p).filter(([, t]) => isMusic(t));

/** What is wrong with a name for a project sound (null: it can be used). `except`: the sound being renamed. Sprites count too. */
export function soundNameProblem(p: Pick<Project, 'sounds' | 'sprites'>, name: string, except?: string): string | null {
  if (!name.trim()) return 'Give the sound a name.';
  if (!SPRITE_NAME_RE.test(name)) return `"${name}": a sound name starts with a letter and has only letters, digits and _ (such as boom or theme_1).`;
  const k = soundKey(p.sounds, name);
  if (k !== undefined && k.toLowerCase() !== except?.toLowerCase()) return `The project already has a sound named ${k}.`;
  const s = spriteKey(p.sprites, name);
  if (s !== undefined) return `The project has a sprite named @${s}: a sound needs another name.`;
  return null;
}

/** Whether a value read from a project file is a well-formed sound list (names and non-empty texts). */
export function validSounds(v: unknown): Record<string, string> | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const out: Record<string, string> = {};
  for (const [k, text] of Object.entries(v as Record<string, unknown>)) {
    if (SPRITE_NAME_RE.test(k) && typeof text === 'string' && text.trim() && soundKey(out, k) === undefined) out[k] = text.trim();
  }
  return out;
}

/** The text for an unknown "@name": the nearest project sound and the list. */
export function unknownSoundText(sounds: Readonly<Record<string, string>> | undefined, name: string): string {
  const names = Object.keys(sounds ?? {});
  const near = closest(name.toLowerCase(), names.map(n => n.toLowerCase()));
  const nearName = near ? names.find(n => n.toLowerCase() === near) : undefined;
  return `There is no sound named @${name} in the project${nearName ? `. Did you mean "@${nearName}"?` : ''}`
    + ` (the project's sounds: ${names.map(n => `@${n}`).join(', ') || 'none'}; Tools > Sound Designer makes them).`;
}
