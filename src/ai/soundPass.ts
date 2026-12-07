// The Sound Designer step of Ask AI and the AI Wizard ("Design the sounds in the Sound Designer"): after an answer is applied,
// the sounds it added or changed in a SoundFX's Sounds list are designed again with the sound designer's own prompts
// (soundPrompt.ts), in the same AI window, and put in as one more undo step. Names stay, so the code still plays them.
import type { Backend } from '../backend/backend';
import { compositeCmd, setPropertyCmd } from '../model/commands';
import type { Project } from '../model/types';
import type { IdeState } from '../ide/ideState';
import type { WaitWindow } from './askDialog';
import { askSmall } from './smallRequest';
import { sessionLog } from '../ide/sessionLog';
import { buildDesignPassRequest, mergeDesigned, parseSoundReply, repairSoundRequest, SOUND_EFFORT, soundLogLines } from './soundPrompt';
import { StreamLog } from './streamLog';
import type { AiSettings, EffortLevel } from './types';

/** Every SoundFX's Sounds lines, by "formId/controlId". */
export function soundsSnapshot(p: Pick<Project, 'forms'>): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const f of p.forms) for (const c of f.controls) {
    if (c.type === 'SoundFX') m.set(`${f.id}/${c.id}`, Array.isArray(c.props.Sounds) ? c.props.Sounds.map(String) : []);
  }
  return m;
}

export interface SoundsToDesign { formId: string; controlId: string; lines: string[]; sounds: { name: string; recipe: string; music: boolean }[] }

/** The sounds that are new or different since `before`, per SoundFX ("song:" lines too: they become music of their own). */
export function soundsToDesign(before: Map<string, string[]>, p: Pick<Project, 'forms'>): SoundsToDesign[] {
  const out: SoundsToDesign[] = [];
  for (const [key, lines] of soundsSnapshot(p)) {
    const old = new Set(before.get(key) ?? []);
    const sounds = lines.filter(l => !old.has(l) && l.includes('|')).map(l => {
      const i = l.indexOf('|');
      const recipe = l.slice(i + 1).trim();
      return { name: l.slice(0, i).trim(), recipe, music: /^\s*(notes|song)\s*:/i.test(recipe) };
    }).filter(x => x.name && x.recipe);
    if (sounds.length) { const [formId, controlId] = key.split('/'); out.push({ formId, controlId, lines, sounds }); }
  }
  return out;
}

/** Designs the new sounds since `before` and applies them (one undo step); answers what it did, or '' when there was nothing. */
export async function designSoundsPass(ide: IdeState, backend: Backend, settings: AiSettings, win: WaitWindow,
  before: Map<string, string[]>, program: string, effort: EffortLevel = 'normal'): Promise<string> {
  const project = ide.project;
  const todo = soundsToDesign(before, project);
  if (!todo.length) return '';
  const profile = SOUND_EFFORT[effort];
  const cmds = [];
  const names: string[] = [];
  for (const t of todo) {
    const ask = async (messages: Parameters<typeof askSmall>[2], label: string): Promise<string | null> => {
      const r = await win.wait(settings.model, (o) => askSmall(backend, settings, messages, o.signal!, undefined,
        { ...(profile.thinking ? { thinking: profile.thinking } : {}), maxTokens: profile.maxTokens,
          ...(o.onDelta ? { onDelta: o.onDelta } : {}), ...(o.onUsage ? { onUsage: o.onUsage } : {}) }), new StreamLog(), label);
      return r.kind === 'reply' ? r.text : null;
    };
    const first = buildDesignPassRequest(program, t.sounds, effort);
    const n = t.sounds.length;
    let reply = await ask(first, `Sound Designer: designing ${n} sound${n === 1 ? '' : 's'} with ${settings.model}...`);
    if (reply === null) break;
    let got = parseSoundReply(reply);
    if (!got.sounds.length && got.problems.length) {
      const again = await ask(repairSoundRequest(first, reply, got.problems), 'Sound Designer: fixing the answer...');
      if (again === null) break;
      reply = again; got = parseSoundReply(reply);
    }
    sessionLog.write('Sound Designer', [`Designed for the program (${n} asked, ${got.sounds.length} got):`, ...soundLogLines(got.sounds, got.problems)].join('\n'));
    const m = mergeDesigned(t.lines, got.sounds);
    if (!m.changed.length || ide.project !== project) continue;
    cmds.push(setPropertyCmd(t.formId, t.controlId, 'Sounds', m.lines));
    names.push(...m.changed);
  }
  if (!cmds.length || ide.project !== project || ide.mode !== 'design') return '';
  ide.stack.execute(cmds.length === 1 ? cmds[0] : compositeCmd('Sound Designer', cmds));
  return `The Sound Designer designed ${names.length} sound${names.length === 1 ? '' : 's'}: ${names.join(', ')}.`;
}
