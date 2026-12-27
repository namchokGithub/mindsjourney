import { type Key, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { formatCount } from './format';

const ROWS_PER_PAGE = 20;

/** A list that starts short. Home and work can have thousands of rows. */
export function PagedList<Item>({
  items,
  keyOf,
  children,
}: {
  items: Item[];
  keyOf: (item: Item) => Key;
  children: (item: Item) => ReactNode;
}) {
  const [rows, setRows] = useState(ROWS_PER_PAGE);
  return (
    <>
      <ul className="flex flex-col">
        {items.slice(0, rows).map((item) => (
          <li key={keyOf(item)}>{children(item)}</li>
        ))}
      </ul>
      {items.length > rows && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-1 w-full"
          onClick={() => setRows(rows + ROWS_PER_PAGE)}
        >
          {copy.details.more(formatCount(items.length - rows))}
        </Button>
      )}
    </>
  );
}
