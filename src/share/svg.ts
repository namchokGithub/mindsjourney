import fontUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url';
import type { Card, Paint, Shape } from './card';

/** Other programs may ignore the font in the file, so name some that they may have. */
const FONTS = "'Geist Variable', Geist, Inter, 'Helvetica Neue', Arial, sans-serif";
const ANCHORS = { left: 'start', center: 'middle', right: 'end' };

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

type Attributes = Record<string, string | number>;
const tag = (name: string, attributes: Attributes, content = '') => {
  const list = Object.entries(attributes).map(([key, value]) => ` ${key}="${escape(`${value}`)}"`);
  return `<${name}${list.join('')}${content ? `>${content}</${name}>` : '/>'}`;
};

/** The same picture as `paintCard`. `font` is a data address with the font file. */
export function toSvg({ width, height, shapes }: Card, font: string | null): string {
  const definitions = new Map<string, string>();
  const define = (key: string, make: (id: string) => string) => {
    if (!definitions.has(key)) definitions.set(key, make(`d${definitions.size}`));
    return `d${[...definitions.keys()].indexOf(key)}`;
  };
  const paint = (value: Paint) => {
    if (typeof value === 'string') return value;
    const { colors, from, to } = value;
    const id = define(JSON.stringify(value), (id) =>
      tag(
        'linearGradient',
        { id, gradientUnits: 'userSpaceOnUse', x1: from[0], y1: from[1], x2: to[0], y2: to[1] },
        colors
          .map((color, i) => tag('stop', { offset: i / (colors.length - 1), 'stop-color': color }))
          .join(''),
      ),
    );
    return `url(#${id})`;
  };
  const uses = new Map<string, number>();
  for (const shape of shapes)
    if (shape.kind === 'path') uses.set(shape.d, (uses.get(shape.d) ?? 0) + 1);

  const draw = (shape: Shape): string => {
    switch (shape.kind) {
      case 'rect': {
        const { x, y, width, height, radius, fill } = shape;
        return tag('rect', { x, y, width, height, rx: radius, fill: paint(fill) });
      }
      case 'circle': {
        const outline: Attributes = shape.outline
          ? { stroke: shape.outline, 'stroke-width': 3 }
          : {};
        return tag('circle', {
          cx: shape.x,
          cy: shape.y,
          r: shape.radius,
          fill: shape.fill,
          ...outline,
        });
      }
      case 'path': {
        const { d, stroke, width, opacity, isDashed } = shape;
        const look: Attributes = {
          fill: 'none',
          stroke: paint(stroke),
          'stroke-width': width,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          opacity,
          ...(isDashed && { 'stroke-dasharray': `${width * 1.6} ${width * 2.4}` }),
        };
        // The glow draws one line several times. The file holds its points only once.
        if (uses.get(d) === 1) return tag('path', { d, ...look });
        return tag('use', { href: `#${define(d, (id) => tag('path', { id, d }))}`, ...look });
      }
      case 'text': {
        const { x, y, text, size, weight, fill, opacity, align } = shape;
        return tag(
          'text',
          {
            x,
            y,
            'font-family': FONTS,
            'font-size': size,
            'font-weight': weight,
            fill,
            opacity,
            'text-anchor': ANCHORS[align],
          },
          escape(text),
        );
      }
    }
  };
  const body = shapes.map(draw).join('');
  const style = font
    ? `<style>@font-face{font-family:'Geist Variable';font-weight:100 900;src:url(${font}) format('woff2')}</style>`
    : '';
  return tag(
    'svg',
    { xmlns: 'http://www.w3.org/2000/svg', width, height, viewBox: `0 0 ${width} ${height}` },
    `<defs>${style}${[...definitions.values()].join('')}</defs>${body}`,
  );
}

/** Reads the font of the app, so that the file shows it without an internet connection. */
export async function readCardFont(): Promise<string> {
  const response = await fetch(fontUrl);
  if (!response.ok) throw new Error(`The font is missing (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:font/woff2;base64,${btoa(binary)}`;
}
