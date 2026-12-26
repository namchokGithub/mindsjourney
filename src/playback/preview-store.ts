import { create } from 'zustand';

/** The point of the journey under the pointer on the scrubber. It does not move the playhead. */
export const usePreviewStore = create<{ seconds: number | null }>(() => ({ seconds: null }));

export const setPreview = (seconds: number | null) => usePreviewStore.setState({ seconds });
