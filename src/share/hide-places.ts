import { HIDDEN_KM, MAX_SHIFT_KM, hideInLine, kmBetween } from '@/domain/hidden-ground';
import type { LatLng } from '@/domain/types';
import type { Subject } from './route';

/** Removes the ground around each hidden center from the routes and stops. */
export function hidePlaces(subject: Subject, centers: LatLng[]): Subject {
  return {
    ...subject,
    lines: centers.reduce(
      (lines, center) => lines.flatMap((line) => hideInLine(line, center)),
      subject.lines,
    ),
    stops: subject.stops.filter((stop) =>
      centers.every((center) => kmBetween(center, stop) > HIDDEN_KM + MAX_SHIFT_KM),
    ),
  };
}
