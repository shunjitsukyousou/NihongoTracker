import daisyui from 'daisyui';

// With such a rule in the styles, the browser computes the styles of the whole page again when a button
// or a field appears. `:has()` with a placeholder, the button of a file field, or `:nth-child` does this.
// The app has no wrapper with a disabled field, and no toggle with icons, so it does not need these parts.
const SLOW_PART = /::(placeholder|file-selector-button)/;
const SLOW_RULE = /^\.toggle:has\(:checked\) > :nth-child/;

const isGroup = (value) => Boolean(value) && typeof value === 'object';

/** Takes the slow parts out of a rule. A rule can have more blocks, or its parts in a layer. */
function withoutSlowParts(rule) {
  if (Array.isArray(rule)) return rule.map(withoutSlowParts);
  if (!isGroup(rule)) return rule;
  return Object.fromEntries(
    Object.entries(rule)
      .filter(([key]) => !SLOW_PART.test(key))
      .map(([key, value]) => [key, key.startsWith('@') ? withoutSlowParts(value) : value]),
  );
}

/** Divides each slow rule: the selectors with `:has()` lose the slow parts, and the other ones keep them. */
export function withoutSlowRules(styles) {
  const result = {};
  for (const [selector, rule] of Object.entries(styles)) {
    if (SLOW_RULE.test(selector)) continue;
    const parts = selector.split(/,(?![^(]*\))/).map((part) => part.trim());
    const withHas = parts.filter((part) => part.includes(':has('));
    const fastRule = withoutSlowParts(rule);
    if (!withHas.length || JSON.stringify(fastRule) === JSON.stringify(rule)) {
      result[selector] = rule;
      continue;
    }
    result[withHas.join(', ')] = fastRule;
    const others = parts.filter((part) => !withHas.includes(part));
    if (others.length) result[others.join(', ')] = rule;
  }
  return result;
}

/** daisyUI without the rules that make each new button slow. */
function plugin(options) {
  const { handler, config } = daisyui(options);
  return {
    config,
    handler: (api) => handler({ ...api, addComponents: (styles) => api.addComponents(withoutSlowRules(styles)) }),
  };
}
plugin.__isOptionsFunction = true;

export default plugin;
