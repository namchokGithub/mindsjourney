import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copy } from '@/copy';
import { cn } from '@/lib/utils';
import { Logo } from '@/ui/logo';
import { type Picture, type Topic, page, sections } from './content';

/** The same files that FEATURE_GUIDE.md shows, so there is one set of pictures. */
const files = import.meta.glob<string>('/docs/images/feature-guide/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const urlOf = (image: string) => files[`/docs/images/feature-guide/${image}.webp`];

/** The section at the top part of the window. */
function useCurrentSection() {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) if (isIntersecting) setCurrent(target.id);
      },
      // A thin line below the header. Only one section crosses it at a time.
      { rootMargin: '-25% 0px -74% 0px' },
    );
    for (const { id } of sections) observer.observe(document.getElementById(id)!);
    // The last section is short and never reaches that line.
    const handleScrollEnd = () => {
      const { scrollHeight } = document.documentElement;
      if (scrollY > 0 && scrollY + innerHeight >= scrollHeight - 2) setCurrent(sections.at(-1)!.id);
    };
    addEventListener('scroll', handleScrollEnd, { passive: true });
    return () => {
      observer.disconnect();
      removeEventListener('scroll', handleScrollEnd);
    };
  }, []);
  return current;
}

/** The sections as the stops of a route. In a narrow window they are plain links. */
function Contents() {
  const current = useCurrentSection();
  return (
    <nav
      aria-label={page.sections}
      className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto"
    >
      <ol className="flex flex-wrap gap-2 lg:flex-col lg:gap-0">
        {sections.map(({ id, title }) => (
          <li key={id} className="group relative">
            <span
              aria-hidden
              className="absolute inset-y-0 left-3 w-px bg-ring/35 group-first:top-1/2 group-last:bottom-1/2 max-lg:hidden"
            />
            <a
              href={`#${id}`}
              aria-current={current === id ? 'location' : undefined}
              className="relative flex items-center rounded-md text-sm text-muted-foreground outline-ring hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 aria-[current]:text-foreground max-lg:border max-lg:border-border max-lg:bg-card max-lg:px-3 max-lg:py-1.5 lg:py-2 lg:pr-2 lg:pl-8 pointer-coarse:min-h-11"
            >
              <span
                aria-hidden
                className={cn(
                  'absolute left-3 size-2 -translate-x-1/2 rounded-full transition-[scale,background-color,box-shadow] max-lg:hidden motion-reduce:transition-none',
                  current === id
                    ? 'scale-125 bg-ring shadow-[0_0_12px_2px_var(--ring)]'
                    : 'bg-[color-mix(in_srgb,var(--ring)_45%,var(--background))]',
                )}
              />
              {title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** A picture that opens in a larger size. */
function Screenshot({ image, alt, isFirst }: Picture & { isFirst?: boolean }) {
  const picture = {
    src: urlOf(image),
    alt,
    width: 2160,
    height: 1350,
  };
  return (
    <Dialog.Root>
      <Dialog.Trigger
        aria-label={page.enlarge(alt)}
        className="block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border bg-card shadow-lg shadow-black/40 transition-colors outline-none hover:border-ring/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <img
          {...picture}
          loading={isFirst ? 'eager' : 'lazy'}
          decoding="async"
          className="h-auto w-full"
        />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-in bg-background/95 fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 flex w-[min(calc(100vw-2rem),calc((100dvh-6rem)*1.6))] -translate-1/2 animate-in flex-col gap-2 outline-none fade-in-0 zoom-in-95 motion-reduce:animate-none"
        >
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-sm">{alt}</Dialog.Title>
            <Dialog.Close asChild>
              <Button size="icon" variant="secondary" aria-label={page.close}>
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {/* On a phone the picture is wider than the window, so that its text is readable. */}
          <div className="overflow-x-auto rounded-xl border border-border">
            <img {...picture} className="h-auto w-full max-w-none max-sm:w-[220vw]" />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Pictures({ pictures }: { pictures: Picture[] }) {
  const wide = pictures.filter(({ title }) => !title);
  const named = pictures.filter(({ title }) => title);
  return (
    <div className="mt-6 flex flex-col gap-6">
      {wide.map((picture) => (
        <Screenshot key={picture.image} {...picture} />
      ))}
      {named.length > 0 && (
        <div className={cn('grid gap-6 sm:grid-cols-2', named.length === 3 && 'xl:grid-cols-3')}>
          {named.map((picture) => (
            <figure key={picture.image}>
              <Screenshot {...picture} />
              <figcaption className="mt-2.5 text-sm">
                <span className="font-medium">{picture.title}</span>
                {picture.text && <p className="mt-0.5 text-muted-foreground">{picture.text}</p>}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

function TopicView({ title, text, features, note, pictures }: Topic) {
  return (
    <div className="mt-6 not-first-of-type:mt-14">
      {title && <h3 className="text-lg font-semibold">{title}</h3>}
      {text && <p className="mt-2 max-w-prose text-pretty text-muted-foreground">{text}</p>}
      {features && (
        <dl className="mt-5 grid gap-x-10 gap-y-5 sm:grid-cols-2">
          {features.map(({ name, text }) => (
            <div key={name}>
              <dt className="font-medium">{name}</dt>
              <dd className="mt-1 text-pretty text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {note && <p className="mt-5 max-w-prose text-sm text-muted-foreground">{note}</p>}
      {pictures && <Pictures pictures={pictures} />}
    </div>
  );
}

const EDGES = 'mx-auto w-full max-w-7xl pr-(--edge-right) pl-(--edge-left)';

export function GuidePage() {
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-border bg-background/92 pt-[env(safe-area-inset-top)]">
        <div className={cn(EDGES, 'flex h-14 items-center justify-between gap-3')}>
          <div className="flex items-center gap-2 font-semibold">
            <Logo className="size-8" />
            {copy.appName}
          </div>
          <Button asChild>
            <a href={import.meta.env.BASE_URL}>{page.open}</a>
          </Button>
        </div>
      </header>
      <main className={cn(EDGES, 'pb-24')}>
        <div className="grid items-center gap-8 py-10 lg:grid-cols-[2fr_3fr] lg:gap-12 lg:py-16">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{page.title}</h1>
            <p className="mt-4 max-w-prose text-lg text-pretty text-foreground/85">{page.intro}</p>
            <p className="mt-4 max-w-prose text-sm text-pretty text-muted-foreground">
              {page.about}
            </p>
          </div>
          <div className="rounded-xl shadow-[0_0_80px_rgb(40_90_220/30%)]">
            <Screenshot {...page.cover} isFirst />
          </div>
        </div>
        <div className="grid gap-12 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <Contents />
          <div className="flex flex-col gap-20">
            {sections.map(({ id, title, topics }) => (
              <section key={id} id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20">
                <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight">
                  {title}
                </h2>
                {topics.map((topic, index) => (
                  <TopicView key={index} {...topic} />
                ))}
              </section>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
