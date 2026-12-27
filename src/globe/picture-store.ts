import { create } from 'zustand';
import type { SharpStyleName } from './picture-pack';

export type PictureDownload =
  /** Nothing to wait for. The pictures are here, or the map style has none. */
  | { status: 'idle' }
  | { status: 'loading'; style: SharpStyleName; loadedBytes: number; totalBytes: number }
  | { status: 'failed'; style: SharpStyleName };

/** `attempt` goes up when the user asks to try again. */
export const usePictureStore = create<{ download: PictureDownload; attempt: number }>(() => ({
  download: { status: 'idle' },
  attempt: 0,
}));

export const setPictureDownload = (download: PictureDownload) =>
  usePictureStore.setState({ download });
export const dismissPictureFailure = () => setPictureDownload({ status: 'idle' });
export const retryPictures = () =>
  usePictureStore.setState(({ attempt }) => ({ attempt: attempt + 1 }));
