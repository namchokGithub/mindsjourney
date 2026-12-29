import { useCallback, useEffect, useRef, useState } from 'react';
import { failImport, startImport } from '@/import/store';
import { reloadView } from '@/view/store';

const importFiles = (files: Iterable<File>) => startImport([...files], reloadView);

export const SAMPLES = {
  months: { path: 'Timeline.json', fileName: 'Sample Timeline.json' },
  years: { path: 'Timeline-5-years.json', fileName: 'Sample Timeline 5 years.json' },
};
export type SampleName = keyof typeof SAMPLES;

export async function importSample(name: SampleName) {
  const { path, fileName } = SAMPLES[name];
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}sample/${path}`);
    if (!response.ok) throw new Error(`The sample is missing (${response.status})`);
    importFiles([new File([await response.blob()], fileName)]);
  } catch {
    failImport(fileName, 'download');
  }
}

/** Opens the file picker, and accepts files dropped anywhere on the page. */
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
      importFiles(event.dataTransfer?.files ?? []);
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
    const files = [...(event.target.files ?? [])];
    // Reset, so that choosing the same file again fires another event.
    event.target.value = '';
    importFiles(files);
  }, []);
  return { isDragging, chooseFile, input, onInputChange };
}
