export async function loadCatalog() {
  const response = await fetch('/api/apps', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Falha ao carregar o catálogo (${response.status})`);
  const apps = await response.json();
  if (!Array.isArray(apps)) throw new Error('O catálogo não retornou uma lista');
  return { apps };
}
