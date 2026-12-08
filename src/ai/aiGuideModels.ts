// Which model Get Started with AI recommends: one small table, easy to update when new models come out.
// Checked 2026-12-08: Qwen 4 comes in one size, 35B-A3B (Ollama qwen4:35b-a3b, a 36 GB download; LM Studio qwen/qwen4-35b-a3b,
// 22 GB). There is no small Qwen 4, so the smaller rows are Qwen3.

export interface GuideModel { memory: string; model: string; note: string }

/** Largest first: the memory (RAM, or VRAM on a GPU), the model and its names in Ollama and LM Studio, and a note. */
export const GUIDE_MODELS: readonly GuideModel[] = [
  { memory: '32 GB or more', model: 'Qwen 4 35B-A3B (Ollama: qwen4:35b-a3b, LM Studio: qwen/qwen4-35b-a3b)',
    note: 'Best results, and it sees pictures. LM Studio\'s download is 22 GB; Ollama\'s is 36 GB and wants 48 GB of memory.' },
  { memory: '16 GB', model: 'Qwen3 8B (Ollama: qwen3:8b)', note: 'Good results for smaller programs.' },
  { memory: '8 GB', model: 'Qwen3 4B (Ollama: qwen3:4b)', note: 'Works, with simpler answers.' },
];

/** The model to preselect from a server's ids: the first Qwen 4 one, else none. */
export const recommendedModel = (ids: readonly string[]): string | undefined => ids.find(id => /qwen-?4(?!\d)/i.test(id));
