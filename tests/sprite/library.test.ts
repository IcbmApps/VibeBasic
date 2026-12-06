// @vitest-environment jsdom
// The project's named sprites: the names, the project file, undo, "@name" at run time, the Project Explorer and Ask AI.
import { afterEach, expect, test, vi } from 'vitest';
import { lookName, namedLook, projectSprites, spriteNameProblem, validSprites } from '../../src/sprite/library';
import { CommandStack, setSpriteCmd } from '../../src/model/commands';
import { newControl, newProject } from '../../src/model/controls';
import { parseProject, serializeProject } from '../../src/model/serialize';
import { VBRuntimeError } from '../../src/lang/errors';
import { GameControl, type SpriteObject } from '../../src/run/objects/gameControl';
import { IdeState } from '../../src/ide/ideState';
import { createProjectExplorer, removeItem, spriteItemId } from '../../src/ide/projectExplorer';
import { explorerMenu } from '../../src/ide/contextMenus';
import { buildFormRequest, namesSprite } from '../../src/ai/context';
import { gameProblems } from '../../src/ai/gameCheck';
import { SPRITE_NOTES } from '../../src/ai/spriteNotes';

afterEach(() => { document.body.innerHTML = ''; });

test('names: "@name" looks, names that may be used, lookup without case', () => {
  expect(lookName('@player')).toBe('player');
  expect(lookName(' @Enemy_2 ')).toBe('Enemy_2');
  expect(lookName('sprite:hero')).toBeNull();
  expect(lookName('@1x')).toBeNull();
  const sprites = { Player: 'sprite:knight' };
  expect(namedLook(sprites, 'player')).toBe('sprite:knight');
  expect(namedLook(sprites, 'boss')).toBeUndefined();
  expect(spriteNameProblem(sprites, '')).toMatch(/name/);
  expect(spriteNameProblem(sprites, 'my sprite')).toMatch(/starts with a letter/);
  expect(spriteNameProblem(sprites, 'PLAYER')).toBe('The project already has a sprite named Player.');
  expect(spriteNameProblem(sprites, 'PLAYER', 'player')).toBeNull();   // saving the one open again
  expect(spriteNameProblem(sprites, 'boss')).toBeNull();
});

test('the project file keeps the sprites; bad entries are dropped, none leaves no field', () => {
  const p = newProject();
  p.sprites = { player: 'sprite:knight:color=navy', coin: 'sprite:coin' };
  const back = parseProject(serializeProject(p));
  expect(back.sprites).toEqual(p.sprites);
  expect(projectSprites(back).map(([n]) => n)).toEqual(['coin', 'player']);
  const raw = JSON.parse(serializeProject(p));
  raw.sprites = { ok: 'sprite:coin', 'bad name': 'sprite:coin', notALook: 'rect:10:red', num: 3 };
  expect(parseProject(JSON.stringify(raw)).sprites).toEqual({ ok: 'sprite:coin' });
  raw.sprites = 'nonsense';
  expect('sprites' in parseProject(JSON.stringify(raw))).toBe(false);
  expect(validSprites({ a: 'sprite:coin', A: 'sprite:hero' })).toEqual({ a: 'sprite:coin' });   // names are not case-sensitive
});

test('saving, renaming and removing a sprite are undo steps', () => {
  const p = newProject();
  const stack = new CommandStack(() => p, () => {});
  stack.execute(setSpriteCmd('player', 'sprite:knight'));
  expect(p.sprites).toEqual({ player: 'sprite:knight' });
  stack.execute(setSpriteCmd('Player', 'sprite:knight:color=red'));   // the same sprite, another spelling
  expect(p.sprites).toEqual({ Player: 'sprite:knight:color=red' });
  stack.execute(setSpriteCmd('hero', 'sprite:knight:color=red', 'Player'));
  expect(p.sprites).toEqual({ hero: 'sprite:knight:color=red' });
  stack.execute(setSpriteCmd('hero', null));
  expect('sprites' in p).toBe(false);
  stack.undo(); stack.undo();
  expect(p.sprites).toEqual({ Player: 'sprite:knight:color=red' });
  stack.undo(); stack.undo();
  expect('sprites' in p).toBe(false);
});

test('AddSprite with "@name" uses the project sprite; an unknown name is error 5 that says so', async () => {
  const g = new GameControl({
    props: { Running: false, FrameRate: 60, ScreenWidth: 0, ScreenHeight: 0, WorldWidth: 0, WorldHeight: 0 }, name: 'Game1',
    raise: async () => {}, send: () => {}, openMedia: () => Promise.reject(new VBRuntimeError(53)),
    loadPicture: async () => { throw new VBRuntimeError(53); }, resolveAsset: () => null, imageSize: async () => [1, 1],
    sizePx: () => ({ w: 480, h: 360 }), now: () => 0, schedule: () => () => {},
    spriteLook: n => namedLook({ coin: 'sprite:coin:size=2' }, n),
  });
  const named = await g.call('addsprite', ['c', '@Coin']) as SpriteObject;
  const plain = await g.call('addsprite', ['d', 'sprite:coin:size=2']) as SpriteObject;
  const w = (s: SpriteObject) => (s as unknown as { s: { w: number; h: number; frames: number } }).s;
  expect([w(named).w, w(named).h, w(named).frames]).toEqual([w(plain).w, w(plain).h, w(plain).frames]);
  await expect(g.call('addsprite', ['x', '@boss'])).rejects.toMatchObject({ number: 5, description: expect.stringContaining('no sprite named @boss') });
});

test('the Project Explorer lists the sprites under Sprites; Remove takes one away (undoable); its menu edits and copies', () => {
  const ide = new IdeState();
  const host = document.createElement('div');
  document.body.append(host);
  const actions = { editSprite: vi.fn(), removeItem: (id: string) => removeItem(ide, id) };
  createProjectExplorer(host, ide, { mdiHost: document.body, actions });
  ide.stack.execute(setSpriteCmd('player', 'sprite:knight'));
  ide.stack.execute(setSpriteCmd('coin', 'sprite:coin'));
  const labels = () => [...host.querySelectorAll('.pe98-row')].map(r => r.textContent);
  expect(labels().slice(-3)).toEqual(['Sprites', '@coin', '@player']);
  const row = host.querySelector<HTMLElement>(`[data-id="${spriteItemId('player')}"]`)!;
  expect(row.title).toContain('sprite:knight');
  row.dispatchEvent(new MouseEvent('dblclick'));
  expect(actions.editSprite).toHaveBeenCalledWith('player');
  const copyText = vi.fn();
  const menu = explorerMenu({ menus: [], state: ide, actions, copyText }, spriteItemId('player'));
  expect(menu.map(m => ('label' in m ? m.label : '-'))).toEqual(['Edit Sprite...', 'Copy "@player"', '-', 'Add', '-', 'Remove @player', '-', 'Hide']);
  (menu[1] as { action: () => void }).action();
  expect(copyText).toHaveBeenCalledWith('"@player"');
  (menu[5] as { action: () => void }).action();
  expect(labels()).not.toContain('@player');
  ide.stack.undo();
  expect(labels()).toContain('@player');
});

test('Ask AI is told the project sprites; a request naming one gets them; the check finds a name the project has not', () => {
  const p = newProject();
  const f = p.forms[0];
  f.controls.push(newControl(f, 'GameView', { left: 0, top: 0 }, null));
  expect(buildFormRequest(p, f.id, 'x')[1].content).not.toContain('Project sprites (made in');
  p.sprites = { player: 'sprite:knight:color=navy' };
  const user = buildFormRequest(p, f.id, 'x')[1].content as string;
  expect(user).toContain('Project sprites (made in the Sprite Designer');
  expect(user).toContain('- @player: sprite:knight:color=navy');
  expect(SPRITE_NOTES).toContain('"@name" as the look');
  expect(namesSprite(p, 'Use @Player as the look of the hero')).toBe(true);
  expect(namesSprite(p, 'mail me at a@b.no')).toBe(false);
  const code = 'Private Sub Form_Load()\n    Game1.AddSprite "p", "@player", 10, 10\n    Game1.AddSprite "b", "@boss", 10, 10\nEnd Sub';
  const problems = gameProblems(f, code, code, p.sprites);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('no sprite named @boss');
  expect(problems[0]).toContain("The project's sprites: @player.");
});
