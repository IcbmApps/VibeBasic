// The words both sprite prompts use (Describe with AI and the GameView notes) for the presets built from parts and for drawing a
// grid, made from the presets themselves so they cannot drift from them.
import { PRESETS } from '../sprite/presets';
import { partsText } from '../sprite/parts';
import { BUILTIN_LETTERS } from '../sprite/pixels';

const PARTS_LIST = `animal parts (seen from the side): ${partsText(PRESETS.animal.parts!)}.`
  + ` person parts (seen from the front): ${partsText(PRESETS.person.parts!)}; color is the clothes, color2 the hat.`;
const PIG = 'a pig "sprite:animal:ears=pointy,snout=yes,tail=curly,color=pink,markings=none"';
const WIZARD = 'a wizard "sprite:person:hat=pointy,beard=yes,clothes=robe,item=staff,color=purple"';

/** The parts with five examples (Describe with AI). */
export const PARTS_TEXT = `${PARTS_LIST} Examples: ${PIG}, a dragon "sprite:animal:body=long,head=long,tail=long,wings=yes,horns=yes,spikes=yes,`
  + `ears=none,color=green", a rabbit "sprite:animal:body=small,ears=long,tail=fluffy,color=white", ${WIZARD},`
  + ' a princess "sprite:person:hat=crown,hair=long,clothes=dress,color=pink".';

/** The parts with two examples (the GameView notes, which share the prompt with the whole program). */
export const PARTS_SHORT = `${PARTS_LIST} Examples: ${PIG}, ${WIZARD}.`;

/** How to draw a grid: half rows mirrored, so there is half as much to count. */
export const GRID_TEXT = 'Only when no preset fits, draw a grid: "pixels:", then 10 to 16 rows split by |, every row exactly 8 letters: the LEFT HALF of the'
  + ' sprite (mirror=x adds the right half), one letter a pixel, . for empty; then a colon, a colour for each letter and mirror=x,shade=0.5,outline=black.'
  + ' A mushroom: "pixels:.....rrr|...rrrrr|..rrwwrr|.rrrwwrr|.rrrrrrr|rrwrrrrr|rwwrrrrr|rrrrrrrr|.....www|....wkww|.....www|....wwww'
  + ':r=red,w=white,k=black,mirror=x,shade=0.5,outline=black".'
  + ` Leave out mirror=x only for a sprite that differs left and right, and then write whole rows. Built-in letters: ${BUILTIN_LETTERS}.`;
