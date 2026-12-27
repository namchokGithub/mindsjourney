import {
  Hash,
  type LucideIcon,
  Map as MapIcon,
  MapPin,
  Palette,
  Proportions,
  Route,
  ShieldCheck,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import { memo, useMemo } from 'react';
import { copy } from '@/copy';
import { MODE_COLORS } from '@/globe/palette';
import { cn } from '@/lib/utils';
import {
  BACKGROUNDS,
  COLORINGS,
  type CardOptions,
  type CardTexts,
  type Coloring,
  type Drawing,
  GRADIENTS,
  GRADIENT_NAMES,
  LINE_COLORS,
  LINE_COLOR_NAMES,
  LINE_WIDTH_NAMES,
  type LineWidth,
  type Look,
  RATIOS,
  RATIO_NAMES,
  type Ratio,
  STYLE_LOOKS,
  STYLE_NAMES,
  type StyleName,
  TIME_COLORS,
  TONES,
  TONE_NAMES,
} from '@/share/card';
import type { FigureName } from '@/share/facts';
import type { Outlines } from '@/share/outlines';
import { CardCanvas } from './card-canvas';
import { Picker } from './picker';

export const TOOL_NAMES = ['style', 'route', 'background', 'numbers', 'size', 'journey'] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

const TOOL_ICONS: Record<ToolName, LucideIcon> = {
  style: WandSparkles,
  route: Route,
  background: Palette,
  numbers: Hash,
  size: Proportions,
  journey: MapPin,
};

/** One trip has no dates or area to choose, so only its privacy is left there. */
export function ToolLabel({ tool, isTrip }: { tool: ToolName; isTrip: boolean }) {
  const isPrivacy = tool === 'journey' && isTrip;
  const Icon = isPrivacy ? ShieldCheck : TOOL_ICONS[tool];
  return (
    <>
      <Icon aria-hidden className="size-5" />
      {isPrivacy ? copy.share.privacyTool : copy.share.tool[tool]}
    </>
  );
}

const toGradient = (colors: readonly string[], angle = 90) =>
  `linear-gradient(${angle}deg, ${colors.join(', ')})`;

const PILL =
  'flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-full px-3 max-[350px]:px-2 font-medium text-foreground/75 transition-colors hover:text-foreground data-[state=on]:bg-foreground data-[state=on]:text-background pointer-coarse:h-11';
const PILLS = 'flex rounded-full bg-white/8 p-0.5';
const SWATCH =
  'size-8 rounded-full border border-white/25 data-[state=on]:ring-2 data-[state=on]:ring-foreground data-[state=on]:ring-offset-2 data-[state=on]:ring-offset-card pointer-coarse:size-11';

function Toggle({
  icon: Icon,
  text,
  isOn,
  onChange,
}: {
  icon: LucideIcon;
  text: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      data-state={isOn ? 'on' : 'off'}
      onClick={() => onChange(!isOn)}
      className={cn(
        PILL,
        'cursor-pointer bg-white/8 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {text}
    </button>
  );
}

/** The canvas is about twice as large as it looks, for sharp screens. */
const THUMBNAIL_SCALE = 0.16;

type StyleToolProps = {
  current: StyleName;
  ratio: Ratio;
  drawing: Drawing;
  isTrip: boolean;
  texts: CardTexts;
  outlines: Outlines | null;
  onChoose: (style: StyleName) => void;
};

/** Every style with the user's own route. Large journeys take a while to draw, so it is memoized. */
const Thumbnail = memo(function Thumbnail({
  style,
  ratio,
  outlines,
  ...card
}: Omit<StyleToolProps, 'current' | 'onChoose'> & { style: StyleName }) {
  const options = useMemo(
    (): CardOptions => ({
      ...STYLE_LOOKS[style],
      style,
      ratio,
      outlines,
      watermark: copy.appName,
    }),
    [style, ratio, outlines],
  );
  return (
    <CardCanvas
      {...card}
      options={options}
      scale={THUMBNAIL_SCALE}
      isDecorative
      className="ring-white/20 transition-shadow group-hover:ring-white/50 group-data-[state=on]:ring-2 group-data-[state=on]:ring-foreground"
    />
  );
});

export function StyleTool({ current, onChoose, ...card }: StyleToolProps) {
  return (
    <Picker
      title={copy.share.style}
      names={STYLE_NAMES}
      current={current}
      onChoose={onChoose}
      className="grid w-full max-w-md grid-cols-4 gap-2"
      itemClassName="group flex min-w-0 flex-col items-center gap-2 rounded-lg p-1 text-muted-foreground transition-colors hover:text-foreground data-[state=on]:font-medium data-[state=on]:text-foreground"
    >
      {(name) => (
        <>
          <span className="flex h-28 w-full items-center justify-center">
            <Thumbnail style={name} {...card} />
          </span>
          {copy.share.styles[name]}
        </>
      )}
    </Picker>
  );
}

const LINE_HEIGHTS: Record<LineWidth, string> = { thin: 'h-0.5', normal: 'h-1', thick: 'h-2' };

export function RouteTool({
  look,
  onChange,
}: {
  look: Look;
  onChange: (changes: Partial<Look>) => void;
}) {
  const { coloring } = look;
  const inkColor = TONES[look.tone].ink;
  const fills: Record<Coloring, string> = {
    single: LINE_COLORS[look.lineColor] ?? inkColor,
    gradient: toGradient(GRADIENTS[look.gradient]),
    mode: toGradient([MODE_COLORS.car, MODE_COLORS.train, MODE_COLORS.flight, MODE_COLORS.walking]),
    time: toGradient(TIME_COLORS),
  };
  return (
    <>
      <Picker
        title={copy.share.coloring}
        names={COLORINGS}
        current={coloring}
        onChoose={(coloring) => onChange({ coloring })}
        className={cn(PILLS, 'max-w-full')}
        itemClassName={cn(PILL, 'px-2.5 max-[350px]:px-1.5')}
      >
        {(name) => (
          <>
            <span
              aria-hidden
              className="size-3 shrink-0 rounded-full ring-1 ring-white/25 max-[420px]:hidden"
              style={{ background: fills[name] }}
            />
            {copy.share.colorings[name]}
          </>
        )}
      </Picker>
      <div className="flex min-h-8 items-center pointer-coarse:min-h-11">
        {coloring === 'single' && (
          <Picker
            title={copy.share.coloring}
            names={LINE_COLOR_NAMES}
            current={look.lineColor}
            onChoose={(lineColor) => onChange({ lineColor })}
            labelOf={(name) => copy.share.lineColors[name]}
            styleOf={(name) => ({ background: LINE_COLORS[name] ?? inkColor })}
            className="flex gap-3 max-[350px]:gap-1"
            itemClassName={SWATCH}
          />
        )}
        {coloring === 'gradient' && (
          <Picker
            title={copy.share.coloring}
            names={GRADIENT_NAMES}
            current={look.gradient}
            onChoose={(gradient) => onChange({ gradient })}
            labelOf={(name) => copy.share.gradients[name]}
            styleOf={(name) => ({ background: toGradient(GRADIENTS[name], 45) })}
            className="flex gap-3 max-[350px]:gap-1"
            itemClassName={cn(SWATCH, 'w-14 pointer-coarse:w-16')}
          />
        )}
        {(coloring === 'mode' || coloring === 'time') && (
          <p className="text-center text-xs text-muted-foreground">
            {copy.share.coloringHints[coloring]}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Picker
          title={copy.share.lineWidth}
          names={LINE_WIDTH_NAMES}
          current={look.lineWidth}
          onChoose={(lineWidth) => onChange({ lineWidth })}
          labelOf={(name) => copy.share.lineWidths[name]}
          className={PILLS}
          itemClassName={PILL}
        >
          {(name) => (
            <span aria-hidden className={cn('w-5 rounded-full bg-current', LINE_HEIGHTS[name])} />
          )}
        </Picker>
        <Toggle
          icon={Sparkles}
          text={copy.share.glow}
          isOn={look.hasGlow}
          onChange={(hasGlow) => onChange({ hasGlow })}
        />
        <Toggle
          icon={MapPin}
          text={copy.share.stops}
          isOn={look.hasStops}
          onChange={(hasStops) => onChange({ hasStops })}
        />
      </div>
    </>
  );
}

export function BackgroundTool({
  look,
  onChange,
  hasOutlines,
  onOutlinesChange,
}: {
  look: Look;
  onChange: (changes: Partial<Look>) => void;
  hasOutlines: boolean;
  onOutlinesChange: (isOn: boolean) => void;
}) {
  const isTransparent = look.background === 'transparent';
  return (
    <>
      <Picker
        title={isTransparent ? copy.share.textTone : copy.share.tone}
        names={TONE_NAMES}
        current={look.tone}
        onChoose={(tone) => onChange({ tone })}
        className="flex gap-2 max-[350px]:gap-0.5 sm:gap-4"
        itemClassName="group flex min-w-14 flex-col items-center gap-1.5 rounded-lg p-1 text-muted-foreground transition-colors hover:text-foreground data-[state=on]:font-medium data-[state=on]:text-foreground"
      >
        {(name) => (
          <>
            <span
              className="size-11 rounded-full border border-white/25 group-data-[state=on]:ring-2 group-data-[state=on]:ring-foreground group-data-[state=on]:ring-offset-2 group-data-[state=on]:ring-offset-card"
              style={{
                background: isTransparent
                  ? TONES[name].ink
                  : toGradient([TONES[name].ground, TONES[name].end], 135),
              }}
            />
            {copy.share.tones[name]}
          </>
        )}
      </Picker>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Picker
          title={copy.share.background}
          names={BACKGROUNDS}
          current={look.background}
          onChoose={(background) => onChange({ background })}
          className={PILLS}
          itemClassName={PILL}
        >
          {(name) => copy.share.backgrounds[name]}
        </Picker>
        <Toggle
          icon={MapIcon}
          text={copy.share.outlines.name}
          isOn={hasOutlines}
          onChange={onOutlinesChange}
        />
      </div>
      {hasOutlines && (
        <p className="text-center text-xs text-muted-foreground">{copy.share.outlines.hint}</p>
      )}
    </>
  );
}

const MAX_FIGURES = 4;

export function NumbersTool({
  figures,
  chosen,
  onChange,
}: {
  /** All numbers that this journey has, with their texts. */
  figures: { name: FigureName; value: string; label: string }[];
  chosen: FigureName[];
  onChange: (chosen: FigureName[]) => void;
}) {
  return (
    <div role="group" aria-label={copy.share.figures} className="contents">
      <div
        className={cn(
          'grid w-full max-w-md gap-2',
          figures.length > 2 ? 'grid-cols-3' : 'grid-cols-2',
        )}
      >
        {figures.map(({ name, value, label }) => {
          const isOn = chosen.includes(name);
          return (
            <button
              key={name}
              type="button"
              aria-pressed={isOn}
              disabled={!isOn && chosen.length >= MAX_FIGURES}
              onClick={() =>
                onChange(isOn ? chosen.filter((each) => each !== name) : [...chosen, name])
              }
              className="min-w-0 cursor-pointer rounded-xl bg-white/8 px-2 max-[350px]:px-1 py-1.5 text-center text-muted-foreground transition-colors outline-none hover:bg-white/12 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-45 aria-pressed:bg-foreground aria-pressed:text-background/75"
            >
              <span
                className={cn(
                  'block truncate text-base font-semibold tabular-nums',
                  isOn ? 'text-background' : 'text-foreground',
                )}
              >
                {value}
              </span>
              <span className="block text-xs leading-tight text-balance">{label}</span>
            </button>
          );
        })}
      </div>
      {figures.length > MAX_FIGURES && (
        <p className="text-xs text-muted-foreground">{copy.share.figures}</p>
      )}
    </div>
  );
}

const FRAME_PIXELS = 52;

export function SizeTool({
  current,
  onChoose,
}: {
  current: Ratio;
  onChoose: (ratio: Ratio) => void;
}) {
  return (
    <Picker
      title={copy.share.ratio}
      names={RATIO_NAMES}
      current={current}
      onChoose={onChoose}
      className="grid w-full max-w-sm grid-cols-4 gap-2"
      itemClassName="group flex flex-col items-center gap-1 rounded-lg p-1 text-muted-foreground transition-colors hover:text-foreground data-[state=on]:text-foreground"
    >
      {(name) => {
        const [width, height] = RATIOS[name];
        const scale = FRAME_PIXELS / Math.max(width, height);
        return (
          <>
            <span className="flex h-16 items-center">
              <span
                className="block rounded-sm border-2 border-current group-data-[state=on]:bg-foreground"
                style={{ width: width * scale, height: height * scale }}
              />
            </span>
            <span className="font-medium">{copy.share.ratios[name]}</span>
            <span className="tabular-nums">{name}</span>
          </>
        );
      }}
    </Picker>
  );
}

export function AreaPicker({
  city,
  isBusiestOnly,
  onChange,
}: {
  city: string | null;
  isBusiestOnly: boolean;
  onChange: (isBusiestOnly: boolean) => void;
}) {
  return (
    <Picker
      title={copy.share.area}
      names={['all', 'busiest'] as const}
      current={isBusiestOnly ? 'busiest' : 'all'}
      onChoose={(name) => onChange(name === 'busiest')}
      className={cn(PILLS, 'max-w-full')}
      itemClassName={PILL}
    >
      {(name) => (
        <span className="truncate">
          {name === 'all' ? copy.share.areas.all : copy.share.areas.busiest(city)}
        </span>
      )}
    </Picker>
  );
}
