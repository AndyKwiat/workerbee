/**
 * The environment a Claude session (and every shell or dev server it starts) runs with.
 *
 * workerbee's own runtime settings would otherwise leak into it: radify gives workerbee PORT, DATA_DIR, STATIC_DIR
 * and APP_NAME, and those are the same names the apps built in sessions read. A test server started without
 * setting them would then serve workerbee's static files, or write its database into workerbee's data folder.
 * workerbee's own WB_* settings are dropped too. Everything else (HOME, PATH, GH_TOKEN, RADIFY_*, …) passes through.
 */
const DROP = new Set(["PORT", "DATA_DIR", "STATIC_DIR", "APP_NAME"]);

export function sessionEnv(
  base: Record<string, string | undefined>,
  extra: Record<string, string> = {},
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(base)) {
    if (v === undefined || DROP.has(k) || k.startsWith("WB_")) continue;
    env[k] = v;
  }
  return { ...env, ...extra };
}
