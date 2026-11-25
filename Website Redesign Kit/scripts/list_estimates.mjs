// Lists every estimate the quote form can show, and checks that each range
// runs lowest to highest and that nothing reads "A or B".
//
// It also refuses to pass while the price file still has a blank to fill in, or
// a price of 0, which is how the starter marks a price the client has not given.
//
// usage: node list_estimates.mjs <site folder>
//
// It reads public/pricing.js and asks it for the estimate of every service,
// step and frequency the form offers.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const site = path.resolve(process.argv[2]);
const priceFile = path.join(site, "public", "pricing.js");
const source = fs.readFileSync(priceFile, "utf8");

// ---- Blanks ----
const blanks = [...new Set(source.match(/\{\{[a-z0-9_]+\}\}/g) || [])];
if (blanks.length) {
  console.log("The price file still has %d blanks to fill in. Fill in FILL-IN.json and run fill_in.py.", blanks.length);
  console.log("  " + blanks.map((b) => b.slice(2, -2)).join(", "));
  process.exit(1);
}

const pricing = await import(pathToFileURL(priceFile).href);

// ---- Prices still at 0 ----
const unfilled = [];
for (const [sizeId, rates] of Object.entries(pricing.SIZE_PRICES)) {
  for (const f of pricing.FREQUENCIES) {
    if (!(rates[f.id] > 0)) unfilled.push(`${sizeId}, ${f.id}`);
  }
}
if (!(pricing.FLAT_RATE.low > 0)) unfilled.push("FLAT_RATE.low");
if (!(pricing.FLAT_RATE.high > 0)) unfilled.push("FLAT_RATE.high");
if (unfilled.length) {
  console.log("%d price(s) in public/pricing.js are still 0, so they have not been filled in:", unfilled.length);
  console.log("  " + unfilled.join("  |  "));
  process.exit(1);
}

let problems = 0;
let shown = 0;
for (const sizeId of ["", ...pricing.HOME_SIZES.map((s) => s.id)]) {
  for (const svc of pricing.SERVICES) {
    for (const frequencyId of ["", ...pricing.FREQUENCIES.map((f) => f.id)]) {
      const est = pricing.estimate(svc.id, sizeId, frequencyId);
      if (!est) continue;
      shown += 1;
      const numbers = [...est.headline.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
      const isRange = /\d\s*(?:to|–|-)\s*\$/.test(est.headline);
      const ordered = !isRange || numbers[0] < numbers[1];
      // Only "A or B" between two amounts is a problem. A step may legitimately
      // contain the word ("studio or 1 bedroom").
      const noOr = ![est.headline, est.description, est.sentence].some((text) => /\$\d+ or \$\d+/.test(text));
      // A sentence may not be left half-finished.
      const whole = !/\{\w+\}/.test(est.sentence);
      if (!ordered || !noOr || !whole) problems += 1;
      const label = `${svc.id} / ${sizeId || "no step"} / ${frequencyId || "no frequency"}`;
      console.log(`${ordered && noOr && whole ? "ok  " : "BAD "}${label.padEnd(36)} ${est.headline.padEnd(13)} ${est.description}`);
    }
  }
}
console.log(`\n${shown} estimates listed. ${problems ? problems + " PROBLEM(S)" : "Every range runs lowest to highest, and none reads \"A or B\"."}`);
process.exit(problems ? 1 : 0);
