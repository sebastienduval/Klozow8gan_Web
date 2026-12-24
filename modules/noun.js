import { Animacy } from './animacy.js';

const NOUN_SPECS = Object.freeze({
  NA:  Object.freeze({ type: 'NA',  animacy: Animacy.ANIMATE,   transferable: true,  dependent: false }),
  NI:  Object.freeze({ type: 'NI',  animacy: Animacy.INANIMATE, transferable: true,  dependent: false }),
  NAi: Object.freeze({ type: 'NAi', animacy: Animacy.ANIMATE,   transferable: false, dependent: false }),
  NIi: Object.freeze({ type: 'NIi', animacy: Animacy.INANIMATE, transferable: false, dependent: false }),
  NAD: Object.freeze({ type: 'NAD', animacy: Animacy.ANIMATE,   transferable: false, dependent: true }),
  NID: Object.freeze({ type: 'NID', animacy: Animacy.INANIMATE, transferable: false, dependent: true }),
});

export class Noun {
  #type;
  #animacy;
  #transferable;
  #dependent;

  /**
   * @param {string} nounClass - One of 'NA', 'NI', 'NAi', 'NIi', 'NAD', 'NID'.
   */
  constructor(nounClass) {
    if (typeof nounClass !== 'string') {
      throw new TypeError(`Noun class must be a string, received ${typeof nounClass}.`);
    }

    const normalized = nounClass.trim();
    const spec = NOUN_SPECS[normalized];

    if (!spec) {
      const valid = Object.keys(NOUN_SPECS).join(', ');
      throw new RangeError(`Invalid noun class "${nounClass}". Expected one of: ${valid}.`);
    }

    this.#type = spec.type;
    this.#animacy = spec.animacy;
    this.#dependent = spec.dependent;
    // Dependent nouns are always non-transferable.
    this.#transferable = spec.dependent ? false : spec.transferable;
  }

  get type() {
    return this.#type;
  }

  get animacy() {
    return this.#animacy;
  }

  get isAnimate() {
    return this.#animacy === Animacy.ANIMATE;
  }

  get isInanimate() {
    return this.#animacy === Animacy.INANIMATE;
  }

  get isTransferable() {
    return this.#transferable;
  }

  get isDependent() {
    return this.#dependent;
  }

  get isIndependent() {
    return !this.#dependent;
  }

  static isValidCode(code) {
    return typeof code === 'string' && Object.hasOwn(NOUN_SPECS, code.trim());
  }

  static codes() {
    return Object.keys(NOUN_SPECS);
  }

  toJSON() {
    return {
      code: this.#type,
      animacy: this.#animacy,
      transferable: this.#transferable,
      dependent: this.#dependent,
    };
  }

  toString() {
    return this.#type;
  }
}