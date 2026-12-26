import { JSONParser } from '@streamparser/json';
import type { TimelineSource } from '@/domain/types';
import {
  convertSegment,
  type ParsedActivity,
  type ParsedPathBlock,
  type ParsedVisit,
} from './convert';

export type ImportErrorCode = 'legacy' | 'not-timeline' | 'incomplete' | 'empty';

export class TimelineParseError extends Error {
  readonly code: ImportErrorCode;

  constructor(code: ImportErrorCode) {
    super(code);
    this.name = 'TimelineParseError';
    this.code = code;
  }
}

export type ParsedTimeline = {
  source: TimelineSource;
  visits: ParsedVisit[];
  activities: ParsedActivity[];
  pathBlocks: ParsedPathBlock[];
  skipped: number;
};

const SEGMENTS_KEY = 'semanticSegments';
const LEGACY_KEYS = ['timelineObjects', 'locations'];
const BYTE_ORDER_MARK = [0xef, 0xbb, 0xbf];

function firstCharacter(chunk: Uint8Array): string | null {
  for (const byte of chunk) {
    if (byte > 0x20 && !BYTE_ORDER_MARK.includes(byte)) return String.fromCharCode(byte);
  }
  return null;
}

/**
 * Parses a phone export as a stream. Only one segment is in memory at a time in its raw form,
 * and `rawSignals` never leaves the tokenizer.
 */
export async function parseTimeline(
  chunks: AsyncIterable<Uint8Array>,
  onProgress?: (bytesRead: number) => void,
): Promise<ParsedTimeline> {
  let result: ParsedTimeline | null = null;
  let parser: JSONParser | null = null;
  let isLegacy = false;
  let bytesRead = 0;

  const start = (character: string): JSONParser => {
    if (character !== '{' && character !== '[') throw new TimelineParseError('not-timeline');
    const timeline: ParsedTimeline = {
      source: character === '{' ? 'android' : 'ios',
      visits: [],
      activities: [],
      pathBlocks: [],
      skipped: 0,
    };
    result = timeline;
    const paths =
      timeline.source === 'ios'
        ? ['$.*']
        : [SEGMENTS_KEY, ...LEGACY_KEYS].map((key) => `$.${key}.*`);
    const next = new JSONParser({ paths, keepStack: false });
    next.onValue = ({ value, stack }) => {
      if (timeline.source === 'android' && stack[1]?.key !== SEGMENTS_KEY) {
        isLegacy = true;
        return;
      }
      const segment = convertSegment(value);
      if (segment.type === 'visit') timeline.visits.push(segment.visit);
      else if (segment.type === 'activity') timeline.activities.push(segment.activity);
      else if (segment.type === 'path') timeline.pathBlocks.push(segment.block);
      else if (segment.type === 'malformed') timeline.skipped++;
    };
    return next;
  };

  for await (const chunk of chunks) {
    let body = chunk;
    if (!parser) {
      const character = firstCharacter(chunk);
      if (character === null) continue;
      parser = start(character);
      if (chunk[0] === BYTE_ORDER_MARK[0]) body = chunk.subarray(BYTE_ORDER_MARK.length);
    }
    try {
      parser.write(body);
    } catch {
      throw new TimelineParseError('not-timeline');
    }
    if (isLegacy) throw new TimelineParseError('legacy');
    bytesRead += chunk.byteLength;
    onProgress?.(bytesRead);
  }

  const timeline = result as ParsedTimeline | null;
  if (!parser || !timeline) throw new TimelineParseError('not-timeline');
  // A truncated file does not make the parser throw.
  if (!parser.isEnded) throw new TimelineParseError('incomplete');
  const found = timeline.visits.length + timeline.activities.length + timeline.pathBlocks.length;
  if (found === 0) {
    const isUnknownList = timeline.source === 'ios' && timeline.skipped > 0;
    throw new TimelineParseError(isUnknownList ? 'not-timeline' : 'empty');
  }
  return timeline;
}
