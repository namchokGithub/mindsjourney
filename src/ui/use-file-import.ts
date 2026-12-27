import { useCallback, useEffect, useRef, useState } from 'react';
import { failImport, startImport } from '@/import/store';
import { reloadView } from '@/view/store';

const importFile = (file: File) => startImport(file, reloadView);

const SAMPLE_NAME = 'Sample Timeline.json';

export async function importSample() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}sample/Timeline.json`);
    if (!response.ok) throw new Error(`The sample is missing (${response.status})`);
    importFile(new File([await response.blob()], SAMPLE_NAME));
  } catch {
    failImport(SAMPLE_NAME, 'download');
  }
}

/** Opens the file picker, and accepts a file dropped anywhere on the page. */
export function useFileImport() {
  const [isDragging, setIsDragging] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let depth = 0;
    const hasFile = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
    const onEnter = (event: DragEvent) => {
      if (!hasFile(event)) return;
      depth++;
      setIsDragging(true);
    };
    const onLeave = (event: DragEvent) => {
      if (hasFile(event) && --depth <= 0) setIsDragging(false);
    };
    const onOver = (event: DragEvent) => hasFile(event) && event.preventDefault();
    const onDrop = (event: DragEvent) => {
      if (!hasFile(event)) return;
      event.preventDefault();
      depth = 0;
      setIsDragging(false);
      const file = event.dataTransfer?.files[0];
      if (file) importFile(file);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const chooseFile = useCallback(() => input.current?.click(), []);
  const onInputChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset, so that choosing the same file again fires another event.
    event.target.value = '';
    if (file) importFile(file);
  }, []);
  return { isDragging, chooseFile, input, onInputChange };
}
