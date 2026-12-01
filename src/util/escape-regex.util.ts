/** Escapa los metacaracteres de una cadena para usarla literalmente dentro de un RegExp. */
export const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** RegExp case-insensitive que busca `value` como texto literal (sin anclar). */
export const containsRegex = (value: string) =>
  new RegExp(escapeRegex(value.trim()), "i");

/** RegExp case-insensitive que exige igualdad literal con `value`. */
export const exactRegex = (value: string) =>
  new RegExp(`^${escapeRegex(value.trim())}$`, "i");
