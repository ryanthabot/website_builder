// The business's prices and facts, kept in one place.
//
// The page uses this file for the pricing picker and for the estimate shown in
// the quote form. The Worker (src/inquiry.js) imports it to put the same figure
// in the two emails it sends. Change a price here and it changes everywhere.
//
// THIS IS THE STARTER. Every price is 0 and every piece of wording is a
// blank in double braces until you fill them in from the client's answers. The kit's scripts
// refuse to pass while any 0 or blank in double braces remains.

export const BUSINESS = {
  name: "{{business_name}}",
  initial: "{{business_initial}}", // one letter, shown in the round mark on the page and on each email
  tagline: "{{tagline}}",
  offer: "{{offer}}", // the offer in its short form, exactly as the page shows it, for example "15% off"
  phone: "{{phone}}",
  phoneHref: "tel:{{phone_digits}}", // digits only, with the country code, for example "tel:+15551234567"
  email: "{{email}}", // quote requests are sent to this address
  website: "https://{{domain}}/",
  websiteLabel: "{{domain}}",
  timeZone: "{{time_zone}}", // a time zone name, for example "America/Toronto". Used for the time shown in emails
  timeZoneLabel: "{{time_zone_label}}", // the short name shown after that time, for example "Toronto"
};

// The steps the main price is divided by. On a cleaning site that is the size of
// the home. It can be anything the client's prices are listed in steps of: keep
// the internal names and change the words.
//
// `id` is sent by the quote form and must not contain spaces.
// `label` is the short form on the pricing picker, `long` the form in the quote
// form and in emails, and `phrase` how it reads inside a sentence.
export const HOME_SIZES = [
  { id: "size1", label: "{{size_1_short}}", long: "{{size_1_long}}", phrase: "{{size_1_phrase}}" },
  { id: "size2", label: "{{size_2_short}}", long: "{{size_2_long}}", phrase: "{{size_2_phrase}}" },
  { id: "size3", label: "{{size_3_short}}", long: "{{size_3_long}}", phrase: "{{size_3_phrase}}" },
  { id: "size4", label: "{{size_4_short}}", long: "{{size_4_long}}", phrase: "{{size_4_phrase}}" },
];

// How often the work is done, where the price depends on it.
//
// `note` is the line under the large price on the picker. `how` is the short
// form used in the line under the estimate. `priceSentence` is the whole
// sentence used in emails, with {price}, {service} and {size} filled in.
export const FREQUENCIES = [
  {
    id: "once",
    label: "{{frequency_1_label}}",
    note: "{{frequency_1_note}}",
    how: "{{frequency_1_how}}",
    priceSentence: "{{frequency_1_price_sentence}}",
  },
  {
    id: "repeat",
    label: "{{frequency_2_label}}",
    note: "{{frequency_2_note}}",
    how: "{{frequency_2_how}}",
    priceSentence: "{{frequency_2_price_sentence}}",
  },
];

// The price for each step and each frequency. Keys are the ids above.
// Only prices the client gave. Nothing here is worked out or guessed.
export const SIZE_PRICES = {
  size1: { once: 0, repeat: 0 },
  size2: { once: 0, repeat: 0 },
  size3: { once: 0, repeat: 0 },
  size4: { once: 0, repeat: 0 },
};

// The service that is charged at a flat rate within a range the client gave.
export const FLAT_RATE = { low: 0, high: 0 };

export const SERVICES = [
  // The one service whose price depends on the step and the frequency
  { id: "by_size", label: "{{service_1_name}}" },
  // A service the client prices only after hearing about the job
  { id: "by_quote", label: "{{service_2_name}}" },
  // A service with the flat rate above
  { id: "flat_rate", label: "{{service_3_name}}" },
  { id: "unsure", label: "{{service_4_name}}" },
];

// The id of the service priced by step and frequency. The page and the Worker
// both read it, so "how often" is asked about for that service only.
export const SIZED_SERVICE = "by_size";

// The sentences and short notes used for estimates that are not a single price.
// {low} and {high} are the ends of a range, {service} is the service in a
// sentence, and {size} is the step in a sentence.
export const WORDING = {
  sizeRangeNote: "{{size_range_note}}",
  sizeRangeSentence: "{{size_range_sentence}}",
  fromNote: "{{from_price_note}}",
  fromSentence: "{{from_price_sentence}}",
  flatRateNote: "{{flat_rate_note}}",
  flatRateSentence: "{{flat_rate_sentence}}",
  quoteNote: "{{quote_note}}",
  quoteSentence: "{{quote_sentence}}",
};

export function homeSize(id) {
  return HOME_SIZES.find((s) => s.id === id) || null;
}

export function service(id) {
  return SERVICES.find((s) => s.id === id) || null;
}

export function frequency(id) {
  return FREQUENCIES.find((f) => f.id === id) || null;
}

// Amounts are shown with a dollar sign. Change it here for another currency.
export function money(n) {
  return "$" + n;
}

// Put the figures into one of the sentences above.
function sentence(template, values) {
  return template.replace(/\{(\w+)\}/g, (match, key) => (key in values ? values[key] : match));
}

// The estimated price for a set of choices, or null when there is nothing to show.
//
// It only ever uses prices the business has published. The final price is always
// confirmed by the business afterwards.
export function estimate(serviceId, homeSizeId, frequencyId) {
  const svc = service(serviceId);
  if (!svc) return null;
  const noun = svc.label.toLowerCase();

  if (svc.id === SIZED_SERVICE) {
    const size = homeSize(homeSizeId);
    const rates = size ? SIZE_PRICES[size.id] : null;
    const freq = frequency(frequencyId);

    if (rates && freq) {
      const amount = rates[freq.id];
      return {
        kind: "price",
        highlight: true,
        headline: money(amount),
        description: [svc.label, size.long, freq.how].join(" · "),
        sentence: sentence(freq.priceSentence, { price: money(amount), service: noun, size: size.phrase }),
      };
    }

    if (rates) {
      // No frequency chosen yet, so the price is a range: always lowest first.
      const listed = FREQUENCIES.map((f) => rates[f.id]);
      const low = Math.min(...listed);
      const high = Math.max(...listed);
      const range = `${money(low)} to ${money(high)}`;
      return {
        kind: "range",
        highlight: true,
        headline: range,
        description: [svc.label, size.long, WORDING.sizeRangeNote].join(" · "),
        sentence: sentence(WORDING.sizeRangeSentence, { low: money(low), high: money(high), service: noun, size: size.phrase }),
      };
    }

    const lowest = Math.min(...Object.values(SIZE_PRICES).flatMap((r) => FREQUENCIES.map((f) => r[f.id])));
    return {
      kind: "from",
      highlight: true,
      headline: `From ${money(lowest)}`,
      description: [svc.label, WORDING.fromNote].join(" · "),
      sentence: sentence(WORDING.fromSentence, { lowest: money(lowest), service: noun }),
    };
  }

  if (svc.id === "flat_rate") {
    const low = Math.min(FLAT_RATE.low, FLAT_RATE.high);
    const high = Math.max(FLAT_RATE.low, FLAT_RATE.high);
    const range = `${money(low)} to ${money(high)}`;
    return {
      kind: "range",
      highlight: true,
      headline: range,
      description: [svc.label, WORDING.flatRateNote].join(" · "),
      sentence: sentence(WORDING.flatRateSentence, { low: money(low), high: money(high), service: noun }),
    };
  }

  if (svc.id === "by_quote") {
    return {
      kind: "quote",
      highlight: false,
      headline: "Free quote",
      description: [svc.label, WORDING.quoteNote].join(" · "),
      sentence: WORDING.quoteSentence,
    };
  }

  return null;
}
