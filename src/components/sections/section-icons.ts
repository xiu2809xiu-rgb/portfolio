import {
  Cloud,
  Cog,
  Database,
  FlaskConical,
  Globe,
  Keyboard,
  Pencil,
  Rocket,
  Search,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

/**
 * The icons the Skills and Process sections draw, by the name the résumé data
 * gives each group and step.
 *
 * The data used to carry emoji. Those render in each system's own emoji font
 * (Segoe on Windows), in their own colours, and beside the rest of the site
 * read as placeholder art, which is why they had already come off the
 * achievements and the pitch page. A name keeps the choice of icon in the
 * data, where every language spreads it in from the English entry, and leaves
 * the drawing to the site's icon set and accent colours.
 */
const ICONS: Record<string, LucideIcon> = {
  keyboard: Keyboard,
  globe: Globe,
  cog: Cog,
  database: Database,
  cloud: Cloud,
  'flask-conical': FlaskConical,
  search: Search,
  pencil: Pencil,
  wrench: Wrench,
  rocket: Rocket,
};

/**
 * The icon a name in the résumé data stands for.
 *
 * An unknown name throws rather than drawing nothing. The home page is built
 * ahead of time in every language, so a misspelt name fails the build instead
 * of quietly publishing a card without its icon.
 */
export function iconFor(name: string): LucideIcon {
  const icon = ICONS[name];
  if (!icon) throw new Error(`section-icons: no icon is named "${name}"`);
  return icon;
}
