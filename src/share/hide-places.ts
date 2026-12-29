import { type HiddenCircle, hideInLine, isInCircle } from '@/domain/hidden-ground';
import type { Subject } from './route';

/** Removes the ground in each hidden circle from the routes and stops. */
export function hidePlaces(subject: Subject, circles: HiddenCircle[]): Subject {
  return {
    ...subject,
    lines: circles.reduce(
      (lines, circle) => lines.flatMap((line) => hideInLine(line, circle)),
      subject.lines,
    ),
    stops: subject.stops.filter((stop) => !circles.some((circle) => isInCircle(stop, circle))),
  };
}
