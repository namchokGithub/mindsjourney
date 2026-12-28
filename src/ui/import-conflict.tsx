import { Check, TriangleAlert } from 'lucide-react';
import { Checkbox, RadioGroup } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { chooseImport, type ImportState, skipImport, useImportStore } from '@/import/store';
import { database } from '@/storage/database';
import { formatCount, formatRange } from './format';

type Choice = 'new' | 'stored' | 'remove' | 'all';
type Choosing = Extract<ImportState, { status: 'choosing' }>;

function Option({
  value,
  name,
  hint,
  badge,
}: {
  value: Choice;
  name: string;
  hint: string;
  badge?: ReactNode;
}) {
  return (
    <RadioGroup.Item
      value={value}
      className="flex w-full cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-left outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-ring data-[state=checked]:bg-ring/10"
    >
      <span
        aria-hidden
        className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-muted-foreground"
      >
        <RadioGroup.Indicator className="size-2 rounded-full bg-ring" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 font-medium">
          {name}
          {badge}
        </span>
        <span className="mt-0.5 block text-muted-foreground">{hint}</span>
      </span>
    </RadioGroup.Item>
  );
}

function Question({ state }: { state: Choosing }) {
  const { fileName, conflicts, storedCount } = state;
  const [choice, setChoice] = useState<Choice>('new');
  const [doomed, setDoomed] = useState(() => conflicts.map(({ dataset }) => dataset.id));
  const { options } = copy.conflict;
  const removeCount = choice === 'all' ? storedCount : choice === 'remove' ? doomed.length : 0;

  const confirm = async () => {
    const all = choice === 'all' ? await database.datasets.toCollection().primaryKeys() : [];
    chooseImport({
      prefer: choice === 'stored' ? 'stored' : 'new',
      remove: choice === 'remove' ? doomed : all,
    });
  };

  return (
    <>
      <AlertDialogHeader className="shrink-0 place-items-start text-left">
        <AlertDialogTitle className="flex items-center gap-2">
          <TriangleAlert aria-hidden className="size-4 shrink-0 text-amber-300" />
          {copy.conflict.title}
        </AlertDialogTitle>
        <AlertDialogDescription className="text-pretty wrap-anywhere">
          {copy.conflict.body(fileName)}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="-mx-4 flex min-h-0 flex-col gap-4 overflow-y-auto px-4 py-0.5 text-sm">
        <ul className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3">
          {conflicts.map((conflict) => (
            <li key={conflict.dataset.id}>
              <p className="truncate font-medium">{conflict.dataset.fileName}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatRange(conflict.range)},{' '}
                {copy.conflict.differing(formatCount(conflict.differing))}
              </p>
            </li>
          ))}
        </ul>
        <RadioGroup.Root
          aria-label={copy.conflict.choice}
          value={choice}
          onValueChange={(value) => setChoice(value as Choice)}
          className="flex flex-col gap-2"
        >
          <Option
            value="new"
            {...options.new}
            badge={
              <span className="rounded-md bg-ring/20 px-1.5 text-xs font-normal">
                {copy.conflict.recommended}
              </span>
            }
          />
          <Option value="stored" {...options.stored} />
          <Option value="remove" {...options.remove} />
          {choice === 'remove' && (
            <div role="group" aria-label={copy.conflict.files} className="flex flex-col pl-10">
              {conflicts.map(({ dataset }) => (
                <label
                  key={dataset.id}
                  className="flex min-h-8 cursor-pointer items-center gap-2.5 pointer-coarse:min-h-11"
                >
                  <Checkbox.Root
                    checked={doomed.includes(dataset.id)}
                    onCheckedChange={(isOn) =>
                      setDoomed(
                        isOn ? [...doomed, dataset.id] : doomed.filter((id) => id !== dataset.id),
                      )
                    }
                    className="grid size-4.5 shrink-0 cursor-pointer place-items-center rounded-sm border border-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-ring data-[state=checked]:bg-ring"
                  >
                    <Checkbox.Indicator>
                      <Check aria-hidden className="size-3.5 text-background" />
                    </Checkbox.Indicator>
                  </Checkbox.Root>
                  <span className="truncate">{dataset.fileName}</span>
                </label>
              ))}
            </div>
          )}
          <Option value="all" name={options.all.name} hint={options.all.hint(storedCount)} />
        </RadioGroup.Root>
      </div>
      <AlertDialogFooter className="shrink-0">
        <AlertDialogCancel onClick={skipImport}>{copy.conflict.skip}</AlertDialogCancel>
        <Button
          variant={removeCount > 0 ? 'destructive' : 'default'}
          disabled={choice === 'remove' && removeCount === 0}
          onClick={() => void confirm()}
        >
          {removeCount > 0 ? copy.conflict.confirmDelete(removeCount) : copy.conflict.confirm}
        </Button>
      </AlertDialogFooter>
    </>
  );
}

/** Asks what to do with a file that says something else than stored ones about the same days. */
export function ImportConflict() {
  const state = useImportStore((store) => store.state);
  const question = state.status === 'choosing' ? state : null;
  return (
    <AlertDialog open={question !== null}>
      <AlertDialogContent
        className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] flex-col data-[size=default]:max-w-md data-[size=default]:sm:max-w-md"
        onEscapeKeyDown={skipImport}
      >
        {question && <Question key={question.position} state={question} />}
      </AlertDialogContent>
    </AlertDialog>
  );
}
