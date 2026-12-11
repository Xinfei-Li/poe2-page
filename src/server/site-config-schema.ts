import { publicWebsiteUrl } from './navigation-schema.ts';

/** Shape of `src/data/site-config.json`, edited in Sveltia CMS「设置 → 站点设置」. */
const textFields = ['bilibiliLabel', 'douyinLabel', 'douyinId'] as const;
const urlFields = {
  bilibiliUrl: 'space.bilibili.com',
  douyinUrl: 'www.douyin.com',
  githubUrl: 'github.com',
} as const;
const monitoringFields = ['webAnalyticsUrl', 'workerObservabilityUrl'] as const;
const allowedKeys = new Set([
  'contactEmail',
  ...textFields,
  ...Object.keys(urlFields),
  'monitoring',
]);

function httpsOn(value: unknown, host: string): boolean {
  const href = publicWebsiteUrl(value);
  if (!href) return false;
  const url = new URL(href);
  return url.protocol === 'https:' && url.hostname === host;
}

export function validateSiteConfig(value: unknown): { ok: true } | { ok: false; errors: string[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, errors: ['site-config must be a JSON object.'] };
  }
  const config = value as Record<string, unknown>;
  const errors: string[] = [];
  const unknown = Object.keys(config).filter((key) => !allowedKeys.has(key));
  if (unknown.length) errors.push(`Unexpected keys: ${unknown.join(', ')}`);

  if (
    typeof config.contactEmail !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.contactEmail)
  ) {
    errors.push('contactEmail must be an email address.');
  }
  for (const field of textFields) {
    const text = config[field];
    if (
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 80 ||
      /[\u0000-\u001f]/.test(text)
    )
      errors.push(`${field} must be 1..80 printable characters.`);
  }
  for (const [field, host] of Object.entries(urlFields)) {
    if (!httpsOn(config[field], host)) errors.push(`${field} must be an https://${host}/ URL.`);
  }
  const monitoring = config.monitoring;
  if (!monitoring || typeof monitoring !== 'object' || Array.isArray(monitoring)) {
    errors.push('monitoring must be an object.');
  } else {
    const entries = monitoring as Record<string, unknown>;
    const extra = Object.keys(entries).filter(
      (key) => !(monitoringFields as readonly string[]).includes(key),
    );
    if (extra.length) errors.push(`monitoring has unexpected keys: ${extra.join(', ')}`);
    for (const field of monitoringFields) {
      if (!httpsOn(entries[field], 'dash.cloudflare.com'))
        errors.push(`monitoring.${field} must be an https://dash.cloudflare.com/ URL.`);
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}
