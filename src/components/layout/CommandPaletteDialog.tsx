'use client';

import { useCallback, useState, type ComponentProps } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, BookOpen, Braces, Briefcase, CalendarClock, Car, Check, Code2, Copy, Download, Home, Mail, Megaphone, Rss, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import { navigationContent } from '@/content/localized/navigation';
import { profileContent } from '@/content/localized/profile';
import { locales } from '@/i18n/config';
import { chromeDict } from '@/i18n/dictionaries/chrome';
import { commonDict } from '@/i18n/dictionaries/common';
import { useLocalizePath, useT } from '@/i18n/LocaleProvider';

export interface PaletteEntry {
  slug: string;
  title: string;
  subtitle: string;
  /** More to match on than the title — the same title in the other language, say. */
  keywords?: string[];
}

interface CommandPaletteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: ComponentProps<typeof CommandDialog>['onCloseAutoFocus'];
  projects: PaletteEntry[];
  posts: PaletteEntry[];
}

type SearchKey = keyof (typeof chromeDict)['en']['palette']['search'];

/**
 * What a fixed entry is matched against: the label it shows, and the words it
 * answers to in every language.
 *
 * Every language's list, on purpose, not only the current one's: a reader who
 * knows two of the site's languages types whichever word comes first, so `作品`
 * has to find Work on the English site, `work` has to find it on the Chinese
 * one, `kerja` on the Tamil one, and so on. cmdk uses `value` as the item's
 * identity and, once it is given, matches against it instead of the item's
 * text — so `value` stays the English list everywhere, and the visible label and
 * the other languages' lists ride along as keywords.
 */
const searchTerms = (entry: SearchKey, label: string) => ({
  value: chromeDict.en.palette.search[entry],
  keywords: [
    label,
    ...locales
      .filter((each) => each !== 'en')
      .map((each) => chromeDict[each].palette.search[entry]),
  ],
});

/**
 * The palette itself: the dialog, its search and every entry.
 *
 * Loaded the first time someone asks for the palette (see CommandPalette),
 * not with the page. cmdk and the dialog primitives are about 100 KB of script
 * that nobody needs until then, on every page of the site.
 */
export function CommandPaletteDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  projects,
  posts,
}: CommandPaletteDialogProps) {
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  const localize = useLocalizePath();
  const t = useT(chromeDict).palette;
  const common = useT(commonDict);
  const { primaryNav, asideNav } = useT(navigationContent);
  const { profile } = useT(profileContent);

  // A page is called here what the navigation calls it, so the two cannot drift.
  const pageLabel = (href: string) =>
    [...primaryNav, ...asideNav].find((item) => item.href === href)?.label ?? href;

  const run = useCallback(
    (action: () => void) => {
      onOpenChange(false);
      // Let the dialog close before navigating, so the exit animation is not cut.
      setTimeout(action, 80);
    },
    [onOpenChange],
  );

  const go = useCallback(
    (href: string) => run(() => router.push(localize(href))),
    [localize, router, run],
  );

  const openExternal = useCallback(
    (href: string) => run(() => window.open(href, '_blank', 'noopener,noreferrer')),
    [run],
  );

  const copyEmail = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      toast.success(t.emailCopied, { description: profile.email });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t.copyFailed, {
        description: t.copyFailedDetail,
      });
    }
    onOpenChange(false);
  }, [onOpenChange, profile.email, t]);

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      title={t.title}
      description={t.description}
      /*
        Wide enough for most of the projects' names and dates on one row; at
        the primitive's 24rem both were cut off ("SwapLah Student Co-op Marke…").
      */
      className="sm:max-w-xl"
    >
      {/*
        This shadcn build of CommandDialog renders a Dialog and drops children
        straight in, without the cmdk <Command> root the items need for their
        shared store — hence the explicit wrapper.
      */}
      <Command>
      <CommandInput placeholder={t.placeholder} />
      {/* Taller than the primitive's 18rem, so more than six entries show at once. */}
      <CommandList label={t.results} className="max-h-[min(26rem,55dvh)]">
        <CommandEmpty>{t.empty}</CommandEmpty>

        <CommandGroup heading={t.groups.goTo}>
          <CommandItem onSelect={() => go('/')} {...searchTerms('home', pageLabel('/'))}>
            <Home /> {pageLabel('/')}
          </CommandItem>
          <CommandItem onSelect={() => go('/work')} {...searchTerms('work', pageLabel('/work'))}>
            <Braces /> {pageLabel('/work')}
          </CommandItem>
          <CommandItem onSelect={() => go('/blog')} {...searchTerms('blog', pageLabel('/blog'))}>
            <BookOpen /> {pageLabel('/blog')}
          </CommandItem>
          <CommandItem onSelect={() => go('/uses')} {...searchTerms('uses', pageLabel('/uses'))}>
            <Wrench /> {pageLabel('/uses')}
          </CommandItem>
          <CommandItem onSelect={() => go('/book')} {...searchTerms('book', common.header.bookSession)}>
            <CalendarClock /> {common.header.bookSession}
            <CommandShortcut>↵</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        {/*
          Its own group rather than mixed into "Go to". These are not pages of
          the portfolio, and someone scanning the palette for the work should
          not have to step over a driving game to find it.
        */}
        <CommandGroup heading={common.footer.detours}>
          <CommandItem onSelect={() => go('/drive')} {...searchTerms('drive', pageLabel('/drive'))}>
            <Car /> {pageLabel('/drive')}
          </CommandItem>
          <CommandItem onSelect={() => go('/pitch')} {...searchTerms('pitch', pageLabel('/pitch'))}>
            <Megaphone /> {pageLabel('/pitch')}
          </CommandItem>
        </CommandGroup>

        {projects.length ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t.groups.caseStudies}>
              {projects.map((project) => (
                <CommandItem
                  key={project.slug}
                  value={`${project.title} ${project.subtitle}`}
                  keywords={project.keywords}
                  onSelect={() => go(`/work/${project.slug}`)}
                >
                  <Braces />
                  {/*
                    Long names wrap rather than being cut: a Tamil project
                    name alone can fill the row, and its dates are the part
                    a reader is checking.
                  */}
                  <span className="min-w-0 flex-1">{project.title}</span>
                  <span className="max-w-[45%] shrink-0 pl-3 text-right font-mono text-label text-muted-foreground">
                    {project.subtitle}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        {posts.length ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t.groups.writing}>
              {posts.map((post) => (
                <CommandItem
                  key={post.slug}
                  value={`${post.title} ${post.subtitle}`}
                  keywords={post.keywords}
                  onSelect={() => go(`/blog/${post.slug}`)}
                >
                  <BookOpen />
                  <span className="min-w-0 flex-1">{post.title}</span>
                  <span className="shrink-0 pl-3 font-mono text-label text-muted-foreground">
                    {post.subtitle}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        <CommandSeparator />
        <CommandGroup heading={t.groups.actions}>
          <CommandItem onSelect={copyEmail} {...searchTerms('copyEmail', t.copyEmail)}>
            {copied ? <Check className="text-lime" /> : <Copy />}
            {t.copyEmail}
            <CommandShortcut className="font-mono">{profile.email}</CommandShortcut>
          </CommandItem>
          <CommandItem
            onSelect={() => run(() => window.open(profile.resume, '_blank'))}
            {...searchTerms('resume', t.downloadResume)}
          >
            <Download /> {t.downloadResume}
          </CommandItem>
          {/* Each language has its own feed, so this opens the one being read. */}
          <CommandItem
            onSelect={() => openExternal(localize('/blog/rss.xml'))}
            {...searchTerms('rss', t.rssFeed)}
          >
            <Rss /> {t.rssFeed}
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />
        <CommandGroup heading={common.footer.elsewhere}>
          <CommandItem
            onSelect={() => openExternal('https://github.com/Richie280907')}
            {...searchTerms('github', 'GitHub')}
          >
            <Code2 /> GitHub <ArrowUpRight className="ml-auto size-3 opacity-50" />
          </CommandItem>
          <CommandItem
            onSelect={() => openExternal('https://www.linkedin.com/in/richiekoh2809/')}
            {...searchTerms('linkedin', 'LinkedIn')}
          >
            <Briefcase /> LinkedIn <ArrowUpRight className="ml-auto size-3 opacity-50" />
          </CommandItem>
          <CommandItem
            onSelect={() => run(() => { window.location.href = `mailto:${profile.email}`; })}
            {...searchTerms('sendEmail', t.sendEmail)}
          >
            <Mail /> {t.sendEmail} <ArrowUpRight className="ml-auto size-3 opacity-50" />
          </CommandItem>
        </CommandGroup>
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
