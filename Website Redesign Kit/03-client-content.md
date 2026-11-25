# 03 — Client content

What may go on the page, how to get it, and how to handle what is missing.

---

## The rule

**Publish only what the client supplied.**

A website is not a design exercise once it carries a real business's name. Every price, hour, claim and review on it is a statement the business is making to the public.

---

## Why

- **Invented reviews are against the law.** Publishing a review that did not come from a real customer is prohibited in Canada under the Competition Act, and similar rules apply in the United States and elsewhere.
- **A guarantee is a promise.** If the site offers a free re-clean within 48 hours, customers can hold the business to it.
- **Credentials are claims.** "Insured", "licensed" and "background-checked" have to be true, and the client is the only one who knows.
- **It damages trust in you.** A client who finds a made-up review on their own site will wonder what else was made up.

---

## How it goes wrong

The first version of the cleaning site was written as a demonstration, and then published to a public address with the demonstration material still in it:

- three customer reviews, attributed to people who do not exist
- a 48-hour free re-clean guarantee
- "background-checked and insured" and "eco-friendly products"
- an origin story about starting out with a vacuum and a hatchback
- "open Monday to Sunday", when the client had given hours but never said which days
- links to Instagram, Facebook and Nextdoor that went nowhere

A small italic line under the reviews said "replace these". That is not enough. Nobody had told the client any of it.

The lesson: **a demonstration and a client's live website are different things.** If a layout needs filler while the real content is on its way, keep a written register of every filler item, and never publish the filler.

---

## Three kinds of content

| Kind | Examples | Who writes it |
|---|---|---|
| **Facts** | Prices, hours, areas served, contact details, what is included, credentials, guarantees, reviews | The client only. You format them; you never invent them |
| **Marketing lines** | The headline, the sentence under each heading, the one-line descriptions of who the service is for, the names of the three steps, the wording of the two emails the form sends | You may draft these. List them for the client to approve |
| **Interface text** | Button labels, menu items, form error messages, the confirmation after sending | You write these |

If you are unsure which kind a sentence is, treat it as a fact.

---

## When information is missing

Take the first option that applies:

1. **Leave the element out.** A column, a badge, a card, a claim.
2. **Replace it with something true and general.** "Free quote" instead of a price.
3. **Record it as a gap** in the register at the end of this document, with a clearly marked blank in the draft. Never with a plausible-looking value.

**The starter enforces this.** In it, every piece of the site's wording is a blank in double braces, and every price is `0`. A blank the client has not answered stays empty. The kit's scripts refuse to pass until it is filled in, or until the element is removed from the page. So a gap cannot turn into a guess by being overlooked.

What this looked like on the cleaning-site job:

| The client's answer | What the site does |
|---|---|
| Prices for one-time and bi-weekly only | Two price columns. No weekly or monthly column |
| Deep clean: "to be determined (free quotes)" | A card that says "Free quote", not a made-up price |
| Move-out: a range of $125 to $175 | The range on a card, plus a quote button |
| Hours: "8am till 8pm", no days given | The hours appear without days |
| "It's the owner plus a team" | "<Owner> and their team". No team size, no years in business |
| No reviews supplied yet | No reviews section. The slot holds a "how it works" list instead |
| No social media links supplied | No social links |
| Insurance never mentioned | No mention of insurance |

---

## Ask first: the questionnaire

Send this before building anything. It is plain text so it can be pasted into a text message or an email.

```
Hi <name>! I'm finishing your website and need a few details from you. Reply right here, in any format.

1. PRICES (the most important)
List each service you sell and what you charge. If the price depends on size, give me the steps:
- <service 1>:
- <service 2>:
- <service 3>:
If some jobs are priced only after seeing them, just say "free quote" for that one.

2. WHAT'S INCLUDED
For your most common service, what do you do in each room or area? A rough list is fine.
Is there anything you don't do?

3. DISCOUNTS AND OFFERS
Any deals you want on the site? New-customer offer, referral bonus, seasonal special?

4. WHERE YOU WORK
- Which town or city are you based in?
- Which towns or areas will you travel to? (Or "within __ km of __")
- Should your street address be on the site, or only the area you serve?

5. HOURS
- What hours can customers reach you?
- Which days?

6. CONTACT
- Phone number for the site:
- Email for enquiries:
- Links to your business profiles (Google, Facebook, Instagram, Nextdoor), if any:

7. PHOTOS
- One clear photo of yourself: upright, smiling. A phone photo is fine.
- If you have them, 3 to 5 photos of your finished work. A before-and-after pair is even better.
- Your logo file, if you have one.

8. REVIEWS
Do you have reviews on Google or Facebook? Send the link, or paste 2 or 3 here with the
customer's first name and a word of context ("mom of three", "new homeowner").

9. THINGS WE CAN ONLY SAY IF THEY'RE TRUE (yes or no to each)
- Are you insured?
- Are you, and anyone who works with you, background-checked?
- Do you hold a licence or certification for this work?
- Do you use eco-friendly or pet-safe products?
- Do you offer any guarantee? If so, exactly what?
- How many years have you been doing this?
- Do you work alone or with a team?

Anything you skip, I'll simply leave off the site. Nothing goes on that you haven't told me.
```

Questions 2, 5 and 8 were added after the first attempt. Their absence is what led to the invented checklist, the invented seven-day week and the invented reviews.

---

## Where each answer goes

In the starter, each of these places is a blank in `FILL-IN.json`, with a hint beside it. The answers to the questionnaire go into that sheet, and `fill_in.py` puts them into the site.

| Answer | Appears in |
|---|---|
| Lowest price | The chip on the hero photo, the first fact under the hero buttons, the price line on the relevant card |
| Full price list | The price picker, a hidden plain-text list beside it for screen readers and search engines, the estimate in the quote form, and both emails |
| Offer or discount | The highlight-coloured band, the second fact under the hero buttons, the line under the form's button, the last of the three steps in the customer's email |
| Area served | The strip under the hero, the quote section, the footer, the structured data |
| Hours | The third fact under the hero buttons, the quote section |
| Phone | Header on wide screens, the hero's second button, the quote section, the footer, the mobile action bar, the call button in the customer's email, the structured data |
| Email | The quote section, the footer, the structured data, and the price file, where it decides where the form sends requests |
| Tagline | The footer of the page, and the footer of both emails |
| Owner photo | The round chip on the hero photo and the portrait in the About section |
| Logo file | The header mark and the favicon |
| Real reviews | A reviews section, if there are at least two. First name and a few words of context. Never a surname |

---

## Prices

Prices are the content visitors want most. Show the lowest one on the first screen.

| What the client gives | How to show it |
|---|---|
| The same options for every size or tier | The picker: one button per size, all options shown side by side |
| A single price per service | The price on each service card |
| A range | The range on a card, with a quote button |
| "Free quote" or "depends" | A card that says "Free quote". No numbers |
| Some options missing | Show only the ones given. Do not work out the others |
| An odd or inconsistent figure | Ask. Do not correct it silently |

Write the conditions next to the price. On the cleaning site the lowest figure is the bi-weekly rate, so the label reads "per clean, bi-weekly". A price without its condition misleads people.

### The estimate in the quote form

The form shows a price as soon as it can, worked out from the price table. It uses only prices the client gave. Here a "step" is whatever the main price is stepped by: the size of a home on a cleaning site, the size of a yard for a lawn-care business.

| The visitor has chosen | The form shows |
|---|---|
| A service, a step and how often | That price |
| A service and a step, but not how often | A range from the lower price to the higher one, joined by "to" |
| A service, but no step | "From" and the lowest price |
| A service the client prices by quote | "Free quote" |

Two lines travel with every estimate, on the page and in both emails: what was chosen, and a reminder that the business confirms the final price.

- **A range runs from the lower price to the higher one, joined by "to".** "$125 to $150", never "$150 or $125". The first version of the cleaning site followed the order in which the prices had been listed, and it was caught on the live site within minutes.
- **Never work out a price the client did not give.** If the client gave one-time and bi-weekly prices and nothing for weekly, the form never shows a weekly price.
- **The same figure goes into both emails.** The page and the emails all read one price file.

---

## Reviews

- Use a review only if the client sent it, or sent a link to a public listing it appears on.
- First name and a word of context. Ask the client to confirm the customer agreed.
- If a review is shortened, keep the meaning and mark it with an ellipsis.
- **Never write a review, and never invent a customer.** If there are no reviews, leave the section out. The cleaning site has no reviews section for this reason.

---

## The register

Keep one table for the whole job. Everything in it with the status *drafted* or *placeholder* goes into the handover.

| Item | What is on the site | Status |
|---|---|---|
| Business name | | confirmed |
| Prices | | confirmed |
| Estimate in the form | Worked out from the prices | Same status as the prices |
| Offer | | confirmed |
| Area served | | confirmed |
| Hours | | confirmed |
| Phone, email | | confirmed |
| Headline | | drafted |
| Who-it's-for descriptions | | drafted |
| The two emails' wording | | drafted |
| What's included | | placeholder until the client sends the real list |
| Owner photo | | client's own photo, or stock |
| Job photos | | stock |
| Logo | | client's file, or a stand-in mark |
| Reviews | | none, or real |
| Insurance, credentials, guarantee | | only what the client confirmed |

Here is the register for the cleaning site on the day it was published as a preview:

| Item | What is on the cleaning site | Status |
|---|---|---|
| Prices, offer, area, hours, phone, email | Supplied by the client | Confirmed |
| Headline and section lines | Written for the design | Drafted, awaiting approval |
| Who-it's-for descriptions | Six short lines | Drafted, awaiting approval |
| What's included | A typical 16-item cleaning list written as a layout example | **Placeholder. Not the client's list** |
| Owner photo | The client's own photo | Confirmed |
| Other photos | Four stock photos of rooms | Stock, not the client's work |
| Logo | A letter mark with a sparkle, loosely based on the client's shirt logo | Stand-in |
| Reviews | None shown | Waiting for real reviews |
| Insurance, credentials, guarantee | Not mentioned | Waiting for the client's answers |

---

## Before launch

- [ ] The client has seen the preview and answered the confirmation message below.
- [ ] Every price matches what the client wrote, including its condition.
- [ ] Every list of what is included is the client's own.
- [ ] No review is on the page that the client did not supply.
- [ ] No guarantee, credential or award is on the page that the client did not confirm.
- [ ] Hours include the days the client gave.
- [ ] Every link goes somewhere real. No empty `#` links.
- [ ] No note meant for the client is still visible on the page ("replace this", "placeholder").
- [ ] The phone number and email address are correct when tapped on a phone.
- [ ] Every estimate the form can show matches the client's prices, including its condition.
- [ ] The form has sent one real, labelled test. The client found the request in their inbox and the copy at the address that was typed in. Each showed the right estimated price.
- [ ] Neither email landed in the junk folder, or the client has marked it as wanted.
- [ ] The client has read a sample of each email and approved its wording.

---

## The confirmation message

Send this with the preview link, a few days before launch. Plain text for pasting.

```
Hi <name>. Your website is ready for a last look: <link>

Please check these against what you told me, and tell me if anything is wrong:
1. Every price in the Pricing section.
2. The list under "What's included". I wrote that as a typical list. Is it right for your business?
3. Your hours, and the areas you serve.
4. Your phone number and email.
5. The short descriptions under "Who it's for".

The photos of <rooms / jobs> are stock photos, not your own work. Send real ones whenever
you like and I'll swap them in.

Once you confirm, I'll connect your domain.
```

## After launch

The form cannot be tested on the preview, because email sending is switched on only with the domain. So once the site is live, the client does the one test that proves emails arrive. Plain text for pasting.

```
Hi <name>. Your website is live at <address>.

One last thing, so we know the quote form reaches you. Could you do this test?

1. Open the site on your phone and fill in the quote form. Use your own email
   address, so the test comes back to you.
2. Press "Request my free quote".
3. Look for two emails. One is the request itself. The other says "We received
   your quote request" and shows the estimated price.

Do both arrive, and does the price look right? If either one is in your junk
folder, please mark it as "not junk".
```
