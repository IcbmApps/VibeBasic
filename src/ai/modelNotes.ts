// What the AI is told about 3D models of a program's own (Game3DView.DefineModel, models3d.ts): a line of the Game3DView notes,
// and the instruction the wizard's "3D models" option and Ask AI's box add to a request.
import { TERRAIN_KINDS } from '../model/terrain3d';
import { GEN_KINDS } from '../model/generate3d';
import { MAX_MODEL_PARTS, MODEL_PART_HELP } from '../model/models3d';
import { LIBRARY, LIBRARY_NAMES } from '../model/library3d';

/** The Game3DView notes' line on the model library (library3d.ts): every name, by group. */
export const LIBRARY_NOTE = `- A library of ${LIBRARY_NAMES.length} more models, one object each like the ready-made ones: "model:turret" is always the same one,`
  + ' "gen:turret" a new variant each time (color=, color2=, size=, seed=, vary= as above). Use them before designing your own. '
  + [...new Set(LIBRARY_NAMES.map(n => LIBRARY[n].category))]
    .map(c => `${c}: ${LIBRARY_NAMES.filter(n => LIBRARY[n].category === c).join(', ')}`).join('; ') + '.';

/** The Game3DView notes' line on generated models (generate3d.ts). */
export const GEN_NOTE = '- Generated models, different each time (a forest, a village, a herd): '
  + Object.entries(GEN_KINDS).map(([n, g]) => `"gen:${n}" (${g.settings.map(x => (x === 'kind' && g.kinds ? `kind=${g.kinds.join('/')}` : `${x}=`)).join(', ')})`).join(', ')
  + '. Example: For i = 1 To 30: Game3D1.AddObject "tree" & i, "gen:tree:kind=pine", Rnd * 80 - 40, , Rnd * 80 - 40: Next.'
  + ' seed=7 makes the same one every time; without seed= each object differs. vary=0.3 on any "model:" or "gen:" look varies its size and colours'
  + ' (twenty soldiers that are not identical). color=, color2= and size= work as for models.';

/** The Game3DView notes' line on terrain. */
export const TERRAIN_NOTE = '- Terrain instead of a flat plane for outdoor games: Game3D1.AddObject "land", "terrain:120x120:kind=hills,height=12" (W x D; kind='
  + `${TERRAIN_KINDS.join('/')}; height= the highest point; water=3 a water level; seed= for the same land). Its Y is its lowest level (0).`
  + ' Objects in it rise onto it and stand on it (OnGround; gravity AY = -15 works on slopes), so a forest needs no Y: AddObject "tree" & i, "gen:tree", x, , z.'
  + ' Game3D1.GroundAt(x, z) is the height of the ground there: walk with player.Y = Game3D1.GroundAt(player.X, player.Z) + player.Height / 2.';

/** The Game3DView notes' line on models of the program's own. */
export const MODEL_NOTE = '- Models of your own, for what the ready-made and library ones lack (a shop, a bakery, a forklift, a space marine): in Form_Load, before'
  + ' AddObject, Game3D1.DefineModel "shop", "main=#c08040; second=#704020", "box 6 3 5 0 0 0 main", "pyramid 6.6 1.6 5.6 0 3 0 second",'
  + ' "box 1.2 2 0.1 0 0 2.55 #3a2a1a", then Set o = Game3D1.AddObject("shop1", "model:shop", 10, , 20) (settings as above: "model:shop:color=blue,size=2").'
  + ` ${MODEL_PART_HELP} The front faces +Z. Up to ${MAX_MODEL_PARTS} parts; 5 to 25 give a clear low-poly look. A model is one object with one box`
  + ' for collisions: a building the player walks into is separate Solid wall objects, not one model.';

/** The instruction for a request that wants 3D models (the Game3DView notes go with it: asks3dGame matches "Game3DView"). */
export const MODEL_INSTRUCTION = 'Give the Game3DView\'s people, buildings, vehicles, weapons and items real looks: use generated models for nature,'
  + ' buildings, creatures and vehicles ("gen:tree", "gen:house", "gen:creature", ...), the ready-made models ("model:soldier", ...) with vary= for crowds,'
  + ' the library models ("model:turret", "gen:dragon", "model:sofa", ...), and, for each kind of thing they all lack, design a model of its own with Game3D1.DefineModel in Form_Load'
  + ' (5 to 25 parts in a main and a second colour, its front toward +Z), then add it as "model:name". Not plain cubes.';
