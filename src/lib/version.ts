import packageJson from "../../package.json";

/**
 * Sitenin sürümü tek yerden gelir: package.json içindeki "version".
 * Yalnızca hangi demo derlemesinin yayında olduğunu gösterir; üretim ya da güvenlik garantisi değildir.
 */
export const APP_VERSION = packageJson.version;

/** Shown in the footer, e.g. "Sürüm v0.2.0 · demo". */
export const versionLabel = `Sürüm v${APP_VERSION} · demo`;
