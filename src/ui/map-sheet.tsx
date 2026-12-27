import { useEffect, useRef, useState } from 'react';
import { copy } from '@/copy';
import { useMapLayerStore } from '@/globe/map-layers';
import { useMapStyleStore } from '@/globe/map-styles';
import { DetailsSheet } from './details-panel';
import { MapPanel, ResetMapButton } from './map-panel';

/** The map panel in a small window. The globe above it stays free and shows every change. */
export function MapSheet({
  isExpanded,
  onExpandedChange,
  onClose,
}: {
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
  onClose: () => void;
}) {
  const style = useMapStyleStore((state) => state.name);
  const layer = useMapLayerStore((state) => state.name);
  const sheet = useRef<HTMLElement>(null);
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    // Inside the sheet Escape closes it. Closing leaves the focus nowhere, so give it back.
    sheet.current?.focus({ preventScroll: true });
    return () => {
      if (document.activeElement === document.body && opener instanceof HTMLElement) opener.focus();
    };
  }, [opener]);
  return (
    <DetailsSheet
      ref={sheet}
      title={copy.map.title}
      subtitle={copy.map.subtitle(copy.map.styles[style].name, copy.map.layers[layer].name)}
      actions={<ResetMapButton />}
      isExpanded={isExpanded}
      onExpandedChange={onExpandedChange}
      onClose={onClose}
      onEscape={onClose}
    >
      <MapPanel />
    </DetailsSheet>
  );
}
