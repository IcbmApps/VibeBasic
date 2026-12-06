// Ask AI's Debug mode ("Find and fix a bug" in the request dialog): the request is a bug report, so the model is told to find
// and prove the cause before it changes code, the earlier attempts go along even without a matching request, and the game
// probe runs whatever words the request uses. Seen live: Ask AI patching what the code seemed to say, round after round,
// while one look at what the program did would have shown the cause (docs/superpowers/plans/2026-12-06-ask-ai-debug-mode.md).

/** Words of a bug report (English and Norwegian): the request dialog preselects Debug mode for them. */
const BUG_WORDS = /\b(?:bugs?|buggy|broken|wrong|crash\w*|error|fails?|failing|doesn'?t work|does not work|don'?t work|do not work|not working|stopped working|nothing happens|still|feil|fungerer ikke|funker ikke|virker ikke|skjer ingenting|krasj\w*|ødelagt|fortsatt|fremdeles)\b/iu;

/** Whether `request` reads as a bug report. */
export const isBugReport = (request: string): boolean => BUG_WORDS.test(request);

/** The most characters of the user's steps to reproduce sent along. */
export const MAX_STEPS_CHARS = 1500;

/**
 * What a Debug-mode request adds to the user's message (never to the system prompt, which stays the same for the prefix cache).
 * `steps`: the user's steps to reproduce, as typed; `report`: whether a run report goes with the request.
 */
export function debugText(o: { steps?: string; report?: boolean } = {}): string {
  const steps = o.steps?.trim().replace(/\r\n?/g, '\n');
  return [
    'This is a bug report. Before you change any code:',
    '1. Work out what causes it. Write the cause in at most three short lines: the line or value that is wrong and why.'
      + ' In code mode put them before the code block (this request permits that instead of the usual one sentence); in form mode put them in the optional "explanation" string next to "ops" and "code".',
    `2. Check the cause against the code${o.report ? ' and against what happened when VibeBasic ran the program (its report is in this message)' : ''}:`
      + ' who sets each value, and where. Comments in the code may be wrong, especially notes from earlier fixes.',
    '3. Then fix the cause, not the symptom. Do not add a second code path next to the one that is wrong, and do not add comments about the fix.',
    ...(steps ? [`The user's steps to reproduce it:\n${steps.length > MAX_STEPS_CHARS ? `${steps.slice(0, MAX_STEPS_CHARS - 3)}...` : steps}`] : []),
  ].join('\n');
}
