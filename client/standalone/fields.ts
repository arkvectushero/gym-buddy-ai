// Standalone stand-in for the Muse SDK's build-time `actionFields` macro.
//
// Inside Muse, `actionFields` is a macro: it reads the server action
// schemas at build time and inlines the matching HTML input attributes
// (maxLength, min/max, step, required) onto each form field. The public
// static build has no Muse SDK and no macro step, so this runtime version
// returns a deep proxy whose every nested property is an empty, spreadable
// object — `{...FIELDS.saveProfile.name}` spreads nothing. The forms keep
// their own inline validation (the same checks the profile form, weight
// log, activity log, and chat already run before submitting), so dropping
// the inlined attributes changes no behaviour on the static site; the
// Muse build keeps using the real macro and the real attributes.

function makeNode(): Record<string, unknown> {
  const node: Record<string, unknown> = {};
  return new Proxy(node, {
    get(_target, prop) {
      if (prop === Symbol.toPrimitive) return undefined;
      if (prop === "then") return undefined; // never look like a promise
      return makeNode();
    },
    ownKeys() {
      return [];
    },
    getOwnPropertyDescriptor() {
      return { enumerable: true, configurable: true };
    },
  });
}

export function actionFields<TActions>(): TActions {
  return makeNode() as unknown as TActions;
}
