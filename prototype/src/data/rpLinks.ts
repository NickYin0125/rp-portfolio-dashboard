/**
 * Version-aware ReportPortal deep links (Level 3).
 * 5.x route verified live on rp-2607 (EV24): `#{project}/launches/all/{launchId}`.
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

export function projectLaunchesUrl(base: string, version: string, project: string, org?: string): string {
  if (major(version) >= 6 && org) return `${base}#/organizations/${org}/projects/${project}/launches/all`;
  return `${base}#${encodeURIComponent(project)}/launches/all`;
}
