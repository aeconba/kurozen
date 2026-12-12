import packageJson from "../../package.json";

/**
 * Sitenin sürümü tek yerden gelir: package.json içindeki "version".
 * Yalnızca hangi derlemenin yayında olduğunu gösterir; üretim ya da güvenlik garantisi değildir.
 */
export const APP_VERSION = packageJson.version;

/** Shown in the footer, e.g. "Sürüm v0.6.1". */
export const versionLabel = `Sürüm v${APP_VERSION}`;
