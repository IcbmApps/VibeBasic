// AI > Switch AI Model...: picks one of the saved AI presets (Tools > Options > AI) as the AI that Ask AI, the AI Wizard and the
// designers use from now on.
import type { Backend } from '../backend/backend';
import { messageBox98, showDialog98 } from '../ui98/dialogs';
import { h } from '../ui98/dom';
import './switchDialog.css';
import { applyPreset, currentPreset, loadAiSettings, presetSummary, updateAiSettings } from './settings';

/**
 * Shows the presets, the one in use selected. 'switched' when one was picked (and stored), 'options' when the user asked for
 * Tools > Options > AI instead (also when there are no presets yet and they want to make one), else 'cancel'.
 */
export async function switchAiDialog(backend: Pick<Backend, 'loadSettings' | 'saveSettings'>, doc: Document = document): Promise<'switched' | 'options' | 'cancel'> {
  const s = await loadAiSettings(backend);
  const presets = s.presets ?? [];
  if (!presets.length) {
    const r = await messageBox98(doc, { prompt: 'There are no AI presets yet.\n\nIn Tools > Options > AI, set up a server and a model and press Save As Preset. Open Options now?', title: 'Switch AI Model', buttons: 36 });
    return r === 6 ? 'options' : 'cancel';
  }
  const now = currentPreset(s);
  const list = h('select', { class: 'ai-preset-list', size: String(Math.min(10, Math.max(4, presets.length))), 'aria-label': 'AI presets', 'data-autofocus': '' },
    ...presets.map(p => h('option', { value: p.name, title: presetSummary(p) }, `${p === now ? '● ' : ''}${p.name} – ${presetSummary(p)}`)));
  list.value = (now ?? presets[0]).name;
  const content = h('div', { class: 'dlgform98' },
    h('div', {}, now ? `In use: ${now.name}.` : `In use: ${s.model || 'no model'} (not one of the presets).`), list);
  // a double click is Use
  list.addEventListener('dblclick', () => {
    [...(list.closest('.dlg98')?.querySelectorAll('button') ?? [])].find(b => b.textContent === 'Use')?.click();
  });
  const v = await showDialog98(doc, { title: 'Switch AI Model', content, buttons: [
    { label: 'Use', value: 'use', default: true }, { label: 'Options...', value: 'options' }, { label: 'Cancel', value: 'cancel', cancel: true }] });
  if (v === 'options') return 'options';
  const picked = presets.find(p => p.name === list.value);
  if (v !== 'use' || !picked) return 'cancel';
  try {
    await updateAiSettings(backend, cur => {
      const p = cur.presets?.find(x => x.name === picked.name);
      return p ? applyPreset(cur, p) : null;
    });
  } catch (e) {
    await messageBox98(doc, { prompt: `Could not switch the AI: ${e instanceof Error ? e.message : String(e)}`, title: 'Switch AI Model', buttons: 48 });
    return 'cancel';
  }
  return 'switched';
}
