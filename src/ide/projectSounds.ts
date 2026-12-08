// The project's sounds and music (audio/library.ts) in the IDE: Tools > Sound Designer and a double-click in the Project Explorer
// edit them in the sound designer, and the designer of a SoundFX's Sounds copies a sound to them ("Copy to project").
import type { Backend } from '../backend/backend';
import { projectSounds, soundNameProblem } from '../audio/library';
import { addControlsCmd, compositeCmd, setSoundCmd, setSoundsCmd, type Command } from '../model/commands';
import { newControl } from '../model/controls';
import type { Project } from '../model/types';
import type { IdeState } from './ideState';
import { editSounds, itemsOf, type Item, type SoundsDesignerOptions } from './soundDesigner';

/** A name for a copied sound that the project can take: `name` made a valid name, with a number when it is taken. */
function freeProjectName(p: Pick<Project, 'sounds' | 'sprites'>, name: string): string {
  let base = name.replace(/[^A-Za-z0-9_]/g, '_').replace(/^[^A-Za-z]+/, '').slice(0, 36) || 'sound';
  if (!/^[A-Za-z]/.test(base)) base = `s${base}`;
  if (!soundNameProblem(p, base)) return base;
  for (let k = 2; ; k++) if (!soundNameProblem(p, `${base}${k}`)) return `${base}${k}`;
}

/** Copy to project for the designer of a SoundFX's Sounds: the copies are added with its OK, in the same undo step. */
export function projectCopier(project: Project): Pick<SoundsDesignerOptions, 'copyToProject' | 'extra'> {
  const copies = new Map<string, string>();
  const now = () => ({ sprites: project.sprites, sounds: { ...project.sounds, ...Object.fromEntries(copies) } });
  return {
    copyToProject: (it: Item) => {
      const text = it.recipe.trim();
      const same = Object.entries(now().sounds).find(([, t]) => t === text);
      if (same) return `The project has this sound already, as @${same[0]}.`;
      const name = freeProjectName(now(), it.name);
      copies.set(name, text);
      return `Copied as @${name}: it goes to the project's sounds when you press OK.`;
    },
    extra: (): Command[] => [...copies].map(([n, t]) => setSoundCmd(n, t, undefined, `Copy sound ${n} to the project`)),
  };
}

/** Tools > Sound Designer (and a double-click on a sound in the Project Explorer): the project's sounds and music, opened on
 *  `select`. When no form has a SoundFX yet, OK adds Sfx1 to the form open (else the startup form) so the sounds can play. */
export async function editProjectSounds(state: IdeState, backend: Backend, doc: Document, select?: string): Promise<void> {
  if (state.mode !== 'design') return;
  const p = state.project;
  const value = projectSounds(p).map(([n, t]) => `${n}|${t}`);
  await editSounds({
    doc, backend, value,
    apply: lines => {
      if (state.mode !== 'design') return;
      const next: Record<string, string> = {};
      for (const it of itemsOf(lines as string[])) next[it.name] = it.recipe;
      const set = setSoundsCmd(next, 'Edit project sounds');
      const v = state.activeView, forms = state.project.forms;
      const form = forms.find(f => f.id === (v.kind === 'designer' ? v.formId : v.kind === 'code' ? v.itemId : '')) ?? forms.find(f => f.name === state.project.startupForm) ?? forms[0];
      const needsSfx = Object.keys(next).length > 0 && !forms.some(f => f.controls.some(c => c.type === 'SoundFX')) && form;
      state.stack.execute(needsSfx ? compositeCmd('Edit project sounds', [set, addControlsCmd(form.id, [newControl(form, 'SoundFX', { left: 120, top: 120 }, null)])]) : set);
    },
  }, {
    title: 'Sound Designer - project sounds and music',
    select,
    nameProblem: items => {
      for (const it of items) { const why = soundNameProblem({ sprites: p.sprites }, it.name.trim()); if (why) return why; }
      return null;
    },
  });
}
