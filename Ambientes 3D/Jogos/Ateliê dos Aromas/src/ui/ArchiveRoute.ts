const pages = {
  Escola: '#escola',
  Receitas: '#receitas',
  Coleção: '#colecao',
  Almanaque: '#almanaque',
} as const;

type ArchivePage = keyof typeof pages;

export function archiveTab(hash: string): ArchivePage | undefined {
  return (Object.keys(pages) as ArchivePage[]).find(tab => pages[tab] === hash);
}

export function archivePath(tab: string): string | undefined {
  return Object.hasOwn(pages, tab) ? pages[tab as ArchivePage] : undefined;
}

export function syncArchiveUrl(tab: string): void {
  const path = archivePath(tab);
  if (path && path !== location.hash) history.pushState(null, '', path);
  if (!path && archiveTab(location.hash)) history.pushState(null, '', location.pathname + location.search);
}
