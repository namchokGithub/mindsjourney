import { Canvas } from '@react-three/fiber';
import { type CSSProperties, useCallback, useMemo, useRef, useState } from 'react';
import type { PerspectiveCamera } from 'three';
import { copy } from '@/copy';
import { toLatLng, toUnit } from '@/domain/geo';
import type { LatLng } from '@/domain/types';
import { cn } from '@/lib/utils';
import { clearSelection, selectPlace, selectPlaces, selectTrip, useViewStore } from '@/view/store';
import type { Cluster } from '@/view/cluster-places';
import { removeBootRing } from './boot-ring';
import { CameraRig, project, unproject } from './camera-rig';
import { FIELD_OF_VIEW, type Shot } from './camera-model';
import { openCluster, useCameraStore } from './camera-store';
import { ClusterCounts } from './cluster-counts';
import { capOfCluster, diameterOf, drawn, isInseparable } from './cluster-store';
import { Crossfade } from './crossfade';
import { Detail } from './detail';
import { Earth } from './earth';
import { useMapLayerStore } from './map-layers';
import { useDrawnStyleStore, useMapStyle } from './map-styles';
import { FlowMap } from './flow';
import { TripHighlight } from './trip-highlight';
import { pickTrip } from './pick-trip';
import { Fog } from './fog';
import { GlobeMenu } from './globe-menu';
import { Heatmap } from './heatmap';
import { LostVehicleArrow, LostVehicleWatch } from './lost-vehicle';
import { Markers } from './markers';
import { type NamedPlace, Overlay } from './overlay';
import { GLOBE_COLORS } from './palette';
import { PointsOfInterest } from './poi';
import { usePoiStore } from './poi-store';
import { PoiSymbols } from './poi-symbols';
import { PrivateAreas, PrivateBadges } from './private-areas';
import { Routes } from './routes';
import { SharpGround } from './sharp-ground';
import { Stars } from './stars';
import { useStreetsStore } from './street-store';
import { Streets } from './streets';
import { Vehicle, VehicleBadge } from './vehicle';
import { ShotContext } from './use-shot-frame';

const PICK_PIXELS = 18;
/** Space between the controls at the bottom and the scale bar. */
const SCALE_BAR_GAP = 28;

/** The dot under a pixel of the window, or null. */
function pickCluster(
  camera: PerspectiveCamera,
  box: HTMLElement,
  x: number,
  y: number,
): Cluster | null {
  let best: Cluster | null = null;
  let bestPixels = Infinity;
  for (const cluster of [...drawn.clusters, ...drawn.waiting]) {
    const { lat, lng } = cluster.place.at;
    const at = project(camera, toUnit(lat, lng), box.clientWidth, box.clientHeight);
    const pixels = at ? Math.hypot(at.x - x, at.y - y) : Infinity;
    const reach = Math.max(PICK_PIXELS, cluster.members.length > 1 ? diameterOf(cluster) / 2 : 0);
    if (pixels < reach && pixels < bestPixels) [best, bestPixels] = [cluster, pixels];
  }
  return best;
}

type GlobeProps = {
  namedPlaces: NamedPlace[];
  selected: LatLng | null;
  /** False while no panel can show what a click selects. */
  canSelect: boolean;
  onError: () => void;
};

export default function Globe({ namedPlaces, selected, canSelect, onError }: GlobeProps) {
  const view = useViewStore((state) => state.view);
  const privateAreas = view?.isHiding ? view.hiddenCircles : [];
  const { label, street } = useMapStyle();
  const streets = useStreetsStore((state) => state.name);
  const hasStreets = streets !== 'off';
  const hasPoi = usePoiStore((state) => state.name) === 'on';
  const style = useDrawnStyleStore((state) => state.name);
  const layer = useMapLayerStore((state) => state.name);
  const selection = useViewStore((state) => state.selection);
  const coveredBottom = useCameraStore((state) => state.covered.bottom);
  const shot = useRef<Shot>(useCameraStore.getState().goal);
  const camera = useRef<PerspectiveCamera | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const hasDetail = useRef(false);
  /** The end of the long press that opens the menu is not a click. */
  const isMenuOpen = useRef(false);
  const [isReady, setIsReady] = useState(false);
  const handleReady = useCallback(() => {
    setIsReady(true);
    removeBootRing();
  }, []);
  const [initialShot] = useState(() => useCameraStore.getState().goal);

  const oldPicture = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLButtonElement>(null);
  const scaleBar = useRef<HTMLDivElement>(null);
  const scaleText = useRef<HTMLSpanElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const locks = useRef<HTMLDivElement>(null);
  const badge = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => ({ labels, scaleBar, scaleText, anchor }), []);

  const handleClick = useCallback(
    (x: number, y: number) => {
      const { view } = useViewStore.getState();
      const box = container.current;
      if (isMenuOpen.current || !canSelect || !view || !box || !camera.current) return;
      const best = pickCluster(camera.current, box, x, y);
      if (best && best.members.length > 1) {
        if (isInseparable(best)) selectPlaces(best.members.map(({ placeKey }) => placeKey));
        else openCluster(capOfCluster(best));
        return;
      }
      if (best) return selectPlace(best.place.placeKey);
      const trip = pickTrip(view, camera.current, box, x, y);
      if (trip) selectTrip(trip);
      else clearSelection();
    },
    [canSelect],
  );

  const locateGround = useCallback((x: number, y: number): LatLng | null => {
    const box = container.current;
    if (!box || !camera.current) return null;
    // On a dot the place itself is meant, not the pixel next to its center.
    const dot = useViewStore.getState().view && pickCluster(camera.current, box, x, y);
    if (dot?.members.length === 1) return dot.place.at;
    const unit = unproject(camera.current, x, y, box.clientWidth, box.clientHeight);
    return unit && toLatLng(unit);
  }, []);

  return (
    <div
      ref={container}
      className={cn(
        'absolute inset-0 overflow-hidden transition-opacity duration-700 motion-reduce:transition-none',
        !isReady && 'opacity-0',
      )}
      style={{ '--map-label': label, '--map-street': street.name } as CSSProperties}
    >
      <ShotContext value={shot}>
        <GlobeMenu locate={locateGround} onOpenChange={(isOpen) => (isMenuOpen.current = isOpen)}>
          <Canvas
            frameloop="demand"
            // Tone mapping would darken the land and shift the colors of the legend.
            flat
            dpr={[1, 2]}
            camera={{ fov: FIELD_OF_VIEW, position: [0, 0, initialShot.spanKm] }}
            // The private areas need the stencil.
            gl={{ antialias: true, stencil: true, powerPreference: 'high-performance' }}
            className="touch-none"
            onCreated={(state) => {
              camera.current = state.camera as PerspectiveCamera;
              state.gl.setClearColor(GLOBE_COLORS.background);
            }}
          >
            <CameraRig onClick={handleClick} />
            <Crossfade canvas={oldPicture} />
            <Stars />
            <Earth hasDetail={() => hasDetail.current} onReady={handleReady} onError={onError} />
            {(style === 'geo' || style === 'satellite') && (
              <SharpGround key={style} style={style} />
            )}
            {/* The first screen shows only the whole globe, so it needs no roads yet. */}
            {view && hasStreets && <Streets hasSmall={streets === 'all'} labels={labels} />}
            {view && hasPoi && <PointsOfInterest container={labels} />}
            <Detail onReady={() => (hasDetail.current = true)} />
            {view && layer === 'heatmap' && <Heatmap view={view} />}
            {view && layer === 'exploration' && <Fog view={view} names={labels} />}
            {view && <Routes view={view} />}
            {view && layer === 'flow' && <FlowMap view={view} />}
            {view && selection?.kind === 'trip' && (
              <TripHighlight view={view} trip={selection.trip} />
            )}
            {view && privateAreas.length > 0 && (
              <PrivateAreas areas={view.hiddenCircles} badges={locks} />
            )}
            {view && <Markers view={view} />}
            {view && <Vehicle view={view} badge={badge} />}
            {view && <LostVehicleWatch view={view} arrow={arrow} />}
            <ClusterCounts container={labels} />
            <Overlay refs={refs} places={namedPlaces} selected={selected} />
          </Canvas>
        </GlobeMenu>
      </ShotContext>
      <canvas
        ref={oldPicture}
        width={0}
        height={0}
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full opacity-0"
      />
      {hasPoi && <PoiSymbols />}
      <div ref={labels} aria-hidden className="pointer-events-none absolute inset-0" />
      <PrivateBadges ref={locks} areas={privateAreas} />
      {view && <VehicleBadge ref={badge} view={view} />}
      <div ref={anchor} aria-hidden className="pointer-events-none absolute top-0 left-0 size-0">
        {selected && (
          <span className="absolute -top-3.5 -left-3.5 size-7 rounded-full border-2 border-foreground shadow-[0_0_0_2px_rgb(4_7_15/0.6),inset_0_0_0_2px_rgb(4_7_15/0.6)]" />
        )}
      </div>
      <div
        hidden={!view}
        // On a phone on its side the row above the controls belongs to the transport modes.
        className="pointer-events-none absolute right-20 left-[max(1rem,env(safe-area-inset-left))] text-xs text-(--map-label) sideways:top-[calc(var(--edge-top)+3.5rem)] sideways:bottom-auto!"
        style={{ bottom: coveredBottom + SCALE_BAR_GAP }}
      >
        <div className="flex items-end gap-4">
          <div aria-hidden>
            <span ref={scaleText} className="tabular-nums" />
            <div ref={scaleBar} className="mt-1 h-1 border border-t-0 border-current opacity-70" />
          </div>
          {(hasStreets || hasPoi) && (
            // The license asks for this credit on the map.
            <a
              data-over-globe
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="pointer-events-auto rounded-sm bg-background/70 px-1 py-0.5 leading-tight underline-offset-2 outline-ring hover:underline focus-visible:outline-2"
            >
              {copy.map.credit}
            </a>
          )}
        </div>
      </div>
      {view && <LostVehicleArrow ref={arrow} view={view} />}
    </div>
  );
}
