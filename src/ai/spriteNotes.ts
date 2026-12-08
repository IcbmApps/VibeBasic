// What the AI is told about pixel-art sprite looks ("sprite:alien:color=red,seed=3", "pixels:..."): a part of the GameView notes,
// so it goes only with projects and plans that have a GameView, or with a request that asks for pixel-art sprites (then the GameView
// notes go along). The preset and setting lists come from sprite/presets.ts and sprite/recipe.ts, so they cannot drift from them.
import { PRESETS, PRESET_NAMES } from '../sprite/presets';
import { GRID_TEXT, PARTS_SHORT } from './spriteText';

const presets = PRESET_NAMES.map(n => `${n} (${PRESETS[n].about})`).join(', ');
const walkers = PRESET_NAMES.filter(n => 'walk' in PRESETS[n].anims && PRESETS[n].group === 'character');

export const SPRITE_NOTES = [
  'Pixel art (no picture files needed): a look "sprite:" and a preset, optionally a colon and settings separated by commas:'
    + ' "sprite:ship", "sprite:alien:color=red,seed=3", "sprite:knight:color=navy,color2=gold,size=4".',
  `- Presets: ${presets}.`,
  '- Settings: color (main colour), color2 (accent: eyes, windows), seed (another variant: give enemies different seeds), size (how big a pixel is, 1 to 8;'
    + ' the default 3 makes most sprites 30 to 50 px), outline (a colour or none), flip (x, y or xy), speed (frames per second of its animation; 0 stops it).'
    + ' Change only what you need; a different colour or seed tells sprites apart.',
  `- A sprite's own animation plays by itself (a coin spins, a bat flaps). ${walkers.join(', ')} also have s.Animate "walk" while moving and s.Animate "idle" when still`
    + ' (calling it every Tick is fine). "sprite:explosion" and "sprite:spark" play once and remove themselves: add one where something is destroyed.',
  `- For any animal or person, use "sprite:animal" or "sprite:person" and name its parts. ${PARTS_SHORT}`,
  `- ${GRID_TEXT}`,
  '- A wrong preset or setting name is run-time error 5 that names the right one.',
  '- "@name" as the look is one of the project\'s own sprites (listed under Project sprites when the project has any); use only names on that list.',
].join('\n');

/** The instruction an Ask AI request or the wizard adds when pixel-art sprites are wanted. */
export const SPRITE_INSTRUCTION = 'Give the player, the enemies and the items pixel-art looks from the sprite presets ("sprite:ship", "sprite:alien:color=red,seed=3",'
  + ' "sprite:coin", and "sprite:explosion" where something is destroyed), following the sprite notes; plain shapes only for walls, bars and the like. The project\'s own sprites ("@name", listed under Project sprites) come first where they fit.';
