import type { Project } from '@/content/types';

const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;

/**
 * What goes between a project's title and its accent: a space, except between
 * two Chinese characters. `乒乓球社团` and `网站` are one name, 乒乓球社团网站;
 * set with a space, as every other language's two parts are, it reads as two.
 */
export function nameGap(title: string, accent: string): string {
  if (!accent) return '';
  return HAN.test(title.slice(-1)) && HAN.test(accent.charAt(0)) ? '' : ' ';
}

/** A project's full name, title and accent joined as the language needs. */
export const projectName = ({ title, titleAccent }: Pick<Project, 'title' | 'titleAccent'>): string =>
  `${title}${nameGap(title, titleAccent)}${titleAccent}`;
