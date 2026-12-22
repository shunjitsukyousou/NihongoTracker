type Params = Record<string, string | number>;

interface Catalog {
  [key: string]: string | Catalog;
}

/**
 * Finds a text by the key that the server sends. A text can have forms for `count`: the key ends
 * in `_zero`, `_one`, or `_other`. A placeholder without a value stays in the text.
 */
export function catalogText(
  catalog: Catalog,
  key: string,
  params: Params = {}
): string | undefined {
  const text = countForms(params.count)
    .map((form) => find(catalog, key + form))
    .find((found) => found !== undefined);

  return text?.replace(/\{\{(\w+)\}\}/g, (placeholder, name: string) =>
    hasOwn(params, name) ? String(params[name] ?? '') : placeholder
  );
}

function hasOwn(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function countForms(count: string | number | undefined): string[] {
  if (typeof count !== 'number') return [''];
  return [count === 0 ? '_zero' : count === 1 ? '_one' : '_other', '_other', ''];
}

/** A key can name a nested text (`log.notFound`) or have dots of its own. */
function find(catalog: Catalog, key: string): string | undefined {
  if (hasOwn(catalog, key)) {
    const text = catalog[key];
    return typeof text === 'string' ? text : undefined;
  }
  const dot = key.indexOf('.');
  if (dot < 0) return undefined;
  const group = key.slice(0, dot);
  if (!hasOwn(catalog, group)) return undefined;
  const nested = catalog[group];
  return typeof nested === 'object' ? find(nested, key.slice(dot + 1)) : undefined;
}
