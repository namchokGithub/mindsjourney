import type { Card, Measure, Paint, Shape } from './card';

const FONT = '"Geist Variable", sans-serif';
const fontOf = (size: number, weight: number) => `${weight} ${size}px ${FONT}`;

/** Canvas text does not wait for a font file that is still on its way. */
export const loadCardFont = () => document.fonts.load(fontOf(32, 500));

export function createMeasure(context: CanvasRenderingContext2D): Measure {
  return (text, size, weight) => {
    context.font = fontOf(size, weight);
    return context.measureText(text).width;
  };
}

function toStyle(context: CanvasRenderingContext2D, paint: Paint) {
  if (typeof paint === 'string') return paint;
  const gradient = context.createLinearGradient(...paint.from, ...paint.to);
  paint.colors.forEach((color, i) => gradient.addColorStop(i / (paint.colors.length - 1), color));
  return gradient;
}

function paintShape(
  context: CanvasRenderingContext2D,
  shape: Shape,
  logo: CanvasImageSource | null,
) {
  switch (shape.kind) {
    case 'logo':
      if (logo) context.drawImage(logo, shape.x, shape.y, shape.size, shape.size);
      return;
    case 'rect':
      context.fillStyle = toStyle(context, shape.fill);
      context.beginPath();
      context.roundRect(shape.x, shape.y, shape.width, shape.height, shape.radius);
      return context.fill();
    case 'path':
      context.strokeStyle = toStyle(context, shape.stroke);
      context.lineWidth = shape.width;
      context.globalAlpha = shape.opacity;
      if (shape.isDashed) context.setLineDash([shape.width * 1.6, shape.width * 2.4]);
      return context.stroke(new Path2D(shape.d));
    case 'circle':
      context.fillStyle = shape.fill;
      context.beginPath();
      context.arc(shape.x, shape.y, shape.radius, 0, 2 * Math.PI);
      context.fill();
      if (!shape.outline) return;
      context.strokeStyle = shape.outline;
      context.lineWidth = 3;
      return context.stroke();
    case 'text':
      context.font = fontOf(shape.size, shape.weight);
      context.fillStyle = shape.fill;
      context.globalAlpha = shape.opacity;
      context.textAlign = shape.align;
      return context.fillText(shape.text, shape.x, shape.y);
  }
}

/** Draws the card in its full size, or smaller with `scale`. A transparent card leaves the canvas empty behind it. */
export function paintCard(
  context: CanvasRenderingContext2D,
  { width, height, shapes }: Card,
  logo: CanvasImageSource | null,
  scale = 1,
) {
  // Setting the size also clears the canvas.
  context.canvas.width = Math.round(width * scale);
  context.canvas.height = Math.round(height * scale);
  context.scale(scale, scale);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const shape of shapes) {
    context.save();
    paintShape(context, shape, logo);
    context.restore();
  }
}
