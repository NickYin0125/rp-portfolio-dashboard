/**
 * Version-aware ReportPortal deep links (Level 3).
 * 5.x routes verified live on rp-2607 (EV24):
 * - Launch: `#{project}/launches/all/{launchId}`
 * - Test Item Log: `#{project}/launches/all/{launchId}/{...ancestorIds}/{itemId}/log`
 * 6.x (ReportPortal 26.1) moves projects under organizations (EV11); that branch is a
 * documented placeholder until verified against a 6.x instance.
 */
function major(version: string): number {
  return Number.parseInt(version.split('.')[0] ?? '5', 10);
}

export function launchUrl(base: string, version: string, project: string, launchId: number, org?: string): string {
  if (major(version) >= 6 && org) return `${base}#/organizations/${org}/projects/${project}/launches/all/${launchId}`;
  return `${base}#${encodeURIComponent(project)}/launches/all/${launchId}`;
}

export function testItemUrl(
  base: string,
  version: string,
  project: string,
  launchId: number,
  itemId: number,
  pathItemIds: readonly number[] = [],
  org?: string,
): string {
  const chain = [...pathItemIds.filter((id) => Number.isFinite(id) && id > 0 && id !== itemId), itemId].join('/');
  if (major(version) >= 6 && org) {
    return `${base}#/organizations/${org}/projects/${project}/launches/all/${launchId}/${chain}/log`;
  }
  return `${base}#${encodeURIComponent(project)}/launches/all/${launchId}/${chain}/log`;
}

export function projectLaunchesUrl(base: string, version: string, project: string, org?: string): string {
  if (major(version) >= 6 && org) return `${base}#/organizations/${org}/projects/${project}/launches/all`;
  return `${base}#${encodeURIComponent(project)}/launches/all`;
}
