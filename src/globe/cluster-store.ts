import { Vector3 } from 'three';
import { capOf, toUnit } from '@/domain/geo';
import { type Cluster, clusterPlaces } from '@/view/cluster-places';
import { MIN_SPAN_KM } from './camera-model';

/** Dots closer than this on the screen become one. */
const REACH_PIXELS = 30;

/** What the markers draw at the moment. Written in the render loop, so it is not React state. */
export const drawn: {
  clusters: Cluster[];
  /** Places that the playback has not reached. They have a name and take clicks, but no dot. */
  waiting: Cluster[];
  windowPixels: number;
} = {
  clusters: [],
  waiting: [],
  windowPixels: 1,
};

/**
 * The ground under the 3D vehicle, and how many pixels around it the vehicle covers. The numbers of
 * the clusters are above the canvas, so the one under the vehicle has to hide. Written in the render
 * loop too.
 */
export const covered: { at: Vector3; pixels: number } = { at: new Vector3(), pixels: 0 };

/** The zoom moves in steps, so that clusters do not change in every frame of a zoom. */
export const stepOf = (spanKm: number) => 2 ** (Math.round(Math.log2(spanKm) * 2) / 2);

export const reachFor = (spanKm: number, windowPixels: number) =>
  (REACH_PIXELS * spanKm) / windowPixels;

/** Width of a cluster on the screen. */
export const diameterOf = ({ members }: Cluster) =>
  Math.min(34, 20 + Math.log2(members.length) * 2.5);

/** True when the places stay together even at the closest zoom. */
export const isInseparable = ({ members }: Cluster) =>
  clusterPlaces(members, reachFor(stepOf(MIN_SPAN_KM), drawn.windowPixels)).length === 1;

export const capOfCluster = ({ members }: Cluster) =>
  capOf(members.map(({ at }) => toUnit(at.lat, at.lng)))!;
