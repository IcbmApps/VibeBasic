// What Ask AI remembers between requests: each applied answer leaves a note in the project (Project.aiNotes: the request, the form or
// module, the procedures the answer changed). When the user asks about the same thing again, the earlier fixes evidently did not
// work, so the new request says what they were and asks the model to question their assumptions instead of patching the patch.
// Seen live: an RTS whose picking was "fixed" round after round, each round trusting the comment of the round before.
import type { AiNote, Project } from '../model/types';

/** The notes a project keeps (the oldest go first). */
export const MAX_AI_NOTES = 20;
/** The earlier attempts a request is told about at most. */
export const MAX_EARLIER = 3;
/** A request is kept this long in a note, and a cause. */
const MAX_REQUEST_CHARS = 300;
const MAX_CAUSE_CHARS = 300;

/** `text` in one line of at most `max` characters. */
const oneLine = (text: string, max: number) => { const t = text.trim().replace(/\s+/g, ' '); return t.length > max ? `${t.slice(0, max - 3)}...` : t; };

/**
 * Remembers an applied answer to `request` about `itemId` that changed `changed` (procedure names), with the cause it gave in
 * Debug mode. Not an undo step: it is history.
 */
export function rememberAnswer(p: Project, itemId: string, request: string, changed: readonly string[], now = new Date(), cause?: string): void {
  const text = oneLine(request, MAX_REQUEST_CHARS);
  if (!text) return;
  const why = cause ? oneLine(cause, MAX_CAUSE_CHARS) : '';
  const note: AiNote = { time: now.toISOString(), itemId, request: text, changed: [...new Set(changed)], ...(why ? { cause: why } : {}) };
  p.aiNotes = [...(p.aiNotes ?? []), note].slice(-MAX_AI_NOTES);
}

/** Words that say the problem is still there ("still", "again", "fortsatt", "funker ikke"). */
const STILL = /\b(?:still|again|anymore|any more|not working|doesn'?t work|does not work|didn'?t work|did not work|didn'?t help|did not help|same problem|not fixed|still broken|fortsatt|fremdeles|igjen|ikke lenger|funker ikke|fungerer ikke|virker ikke|samme problem|hjalp ikke)\b/i;

/** Small words that say nothing about what the request is about (English and Norwegian). */
const STOP = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'not', 'but', 'are', 'was', 'can', 'you', 'your', 'it\'s', 'its', 'when', 'what', 'why', 'how',
  'does', 'doesn\'t', 'dont', 'don\'t', 'didn\'t', 'did', 'has', 'have', 'had', 'from', 'into', 'there', 'them', 'they', 'then', 'than', 'should',
  'would', 'could', 'make', 'please', 'fix', 'still', 'again', 'work', 'works', 'working', 'all', 'any', 'one', 'out', 'now', 'get', 'just',
  'det', 'den', 'som', 'jeg', 'ikke', 'med', 'til', 'har', 'kan', 'skal', 'vil', 'når', 'hva', 'hvorfor', 'fikse', 'fiks', 'fungerer', 'funker',
  'virker', 'fortsatt', 'igjen', 'lenger', 'men', 'eller', 'også', 'bare', 'nå', 'får', 'blir', 'var', 'ble', 'på', 'av', 'for', 'er', 'en', 'et',
]);

/** A word without a common English ending, so "selecting", "selection" and "selected" are one word; at least 4 letters stay. */
function stem(w: string): string {
  for (const end of ['ing', 'ion', 'ed', 'es', 's']) {
    if (w.endsWith(end) && w.length - end.length >= 4 && !(end === 's' && w.endsWith('ss'))) return w.slice(0, -end.length);
  }
  return w;
}

/** The words of a request that say what it is about: lower case, 3 letters or more, no small words, a common ending dropped. */
export function topicWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.toLowerCase().match(/[\p{L}\p{N}_']+/gu) ?? []) {
    if (w.length < 3 || STOP.has(w)) continue;
    out.add(stem(w));
  }
  return out;
}

/** How alike two requests are: the shared topic words over the shorter request's, 0 when fewer than two are shared. */
function overlap(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared < 2 ? 0 : shared / Math.min(a.size, b.size);
}

/**
 * The earlier applied answers that `request` (about `itemId`, with the cursor in `procName`) asks about again, oldest first, at most
 * MAX_EARLIER. A note counts when its request is about the same thing (half its topic words or more are shared), or, when the
 * request says the problem is still there (or is a bug report: `bugReport`), when the note changed the current procedure or is the
 * latest note about this item.
 */
export function earlierAttempts(p: Pick<Project, 'aiNotes'>, itemId: string, request: string, procName?: string | null, bugReport = false): AiNote[] {
  const notes = (p.aiNotes ?? []).filter(n => n.itemId === itemId);
  if (!notes.length || !request.trim()) return [];
  const words = topicWords(request);
  // a bug report (Debug mode) says the problem is there, as "still" does
  const still = bugReport || STILL.test(request);
  const proc = procName?.toLowerCase();
  const latest = notes[notes.length - 1];
  const hit = notes.filter(n => overlap(words, topicWords(n.request)) >= 0.5
    || (still && ((!!proc && n.changed.some(c => c.toLowerCase() === proc)) || n === latest)));
  return hit.slice(-MAX_EARLIER);
}

/** What the request tells the model about `earlier` (empty: nothing). */
export function earlierAttemptsText(earlier: readonly AiNote[]): string {
  if (!earlier.length) return '';
  const lines = earlier.map((n, i) => `${i + 1}. ${JSON.stringify(n.request)}${n.changed.length ? ` (changed ${n.changed.join(', ')})` : ''}${n.stillSame ? '; run again afterwards, the game did exactly the same as before' : ''}${n.cause ? `\n   The cause that answer gave: ${n.cause}` : ''}`);
  return [
    `Earlier requests about this. Their answers were applied, and the user is asking again, so they did not fix the problem:`,
    ...lines,
    'Do not repeat those fixes. Find the assumption they were based on and check it against the code and the notes you are given;'
      + ' it is probably wrong. Remove or correct comments from those fixes that turn out to be wrong.',
    ...(earlier.some(n => n.cause) ? ['Start from the cause given before: check whether it is the real cause, and whether that fix really removed it, before you look elsewhere.'] : []),
  ].join('\n');
}

/** The instruction for a clean rewrite of the procedures the earlier attempts changed. */
export function rewriteText(earlier: readonly AiNote[]): string {
  const procs = [...new Set(earlier.flatMap(n => n.changed))];
  return `Rewrite the code for this cleanly instead of patching it${procs.length ? ` (${procs.join(', ')} and what they call)` : ''}:`
    + ' one simple version of each procedure, without duplicate paths, dead procedures or comments about earlier fixes.'
    + ' Send every procedure you change complete. A procedure that is no longer called may stay; name it in your one sentence so the user can delete it.';
}
