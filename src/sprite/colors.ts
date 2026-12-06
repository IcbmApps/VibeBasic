// Colours of sprite recipes, without a browser: CSS colour names, #rgb / #rrggbb and VB colour numbers, as [r, g, b].

import { vbColorToCss } from '../model/colors';

export type Rgb = [number, number, number];

/** The CSS named colours (CSS Color Module Level 4), as rrggbb. */
const CSS_TEXT =
  'aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000000,'
  + 'blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,'
  + 'chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00ffff,darkblue:00008b,darkcyan:008b8b,'
  + 'darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,'
  + 'darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,'
  + 'darkslategrey:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,'
  + 'dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,'
  + 'gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,'
  + 'indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,'
  + 'lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3d3d3,'
  + 'lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,'
  + 'lightslategray:778899,lightslategrey:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegreen:32cd32,linen:faf0e6,'
  + 'magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,'
  + 'mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,'
  + 'midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,'
  + 'olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,'
  + 'palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,'
  + 'rebeccapurple:663399,red:ff0000,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,'
  + 'seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,'
  + 'snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,'
  + 'violet:ee82ee,wheat:f5deb3,white:ffffff,whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32';

export const CSS_COLORS: ReadonlyMap<string, Rgb> = new Map(CSS_TEXT.split(',').map(pair => {
  const [name, hex] = pair.split(':');
  return [name, hexRgb(hex)];
}));

export const COLOR_NAMES: readonly string[] = [...CSS_COLORS.keys()];

function hexRgb(hex: string): Rgb {
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A colour as a recipe may write it: a CSS name ("red", "Dark Red"), #rgb, #rrggbb, a VB colour number or &H...; null when it is none. */
/** Colour words that are not CSS names but that a model writes for pixel art (live qwen: "copper" for a trophy). */
const EXTRA_COLORS: ReadonlyMap<string, Rgb> = new Map(Object.entries({
  copper: '#b87333', bronze: '#cd7f32', brass: '#b5a642', rust: '#b7410e', cream: '#fffdd0', skin: '#f1c27d', wood: '#a0522d',
  mint: '#98ff98', sky: '#87ceeb', blood: '#8a0303', fire: '#ff4500', leaf: '#3a9d23', grass: '#5cb85c', water: '#1e90ff', stone: '#8a8f99',
}).map(([k, v]) => [k, [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)) as Rgb]));

export function parseColor(text: string): Rgb | null {
  const t = String(text ?? '').trim();
  if (/^#[0-9a-f]{6}$/i.test(t)) return hexRgb(t.slice(1));
  if (/^#[0-9a-f]{3}$/i.test(t)) return hexRgb(t.slice(1).replace(/./g, c => c + c));
  if (/^-?\d+$/.test(t)) return hexRgb(vbColorToCss(Number(t)).slice(1));
  if (/^&H[0-9a-f]+&?$/i.test(t)) return hexRgb(vbColorToCss(parseInt(t.replace(/^&H|&$/gi, ''), 16)).slice(1));
  const key = t.toLowerCase().replace(/[\s_-]+/g, '');
  return CSS_COLORS.get(key) ?? EXTRA_COLORS.get(key) ?? null;
}

/** `a` moved towards `b` by `t` (0: a, 1: b). */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
}

export const WHITE: Rgb = [255, 255, 255];
export const BLACK: Rgb = [0, 0, 0];

export const rgbHex = (c: Rgb): string => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
