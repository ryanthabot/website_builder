# Yoga studio (health/2), issue #360: the designer's notes

Branch `request/redesign-health-2`. Theme Nature & Organic, colour set Copper. Eleven sections:
header-2, hero-7, offers-5 (the timetable), gallery-2, about-1 (the teachers), process-4, pricing-10, faq-6, cta-4, contact-7, footer-2.

## Another world from the sister
The clinic is blue and white, a plan in numbers, a grey room. The studio is a wooden room in golden light, Lora, a cream page, and one copper button: nobody hurries.

## The client (the facts a starting design leaves empty; dressed in the `final-*` pictures)
- Hollow Reed Yoga, Suite 204, 1112 Fort Street, Victoria, BC V8V 3K7. (250) 555-0142. hello@hollowreedyoga.ca
- Nine years (opened 2017). Two rooms. Founder Elin Marsh still teaches the 7:00 class every weekday.
- Teachers: Elin Marsh (Hatha and Slow Flow), Amara Boateng (Yin, Lunch Stretch), Rosa Delgado (Beginners' course, Restorative).
- Hours: Monday to Friday 6:30 to 20:30; Saturday and Sunday 8:00 to 17:00.
- The three things a visitor should do: see the week, book a class, know the first month's price ($59 for 30 days).
- Objections and proof: "Am I flexible enough?" (every pose has an easier way in; FAQ); "Which class is for me?" (the week names teacher and level); "What do I bring?" (nothing: mats, blocks, blankets); "What does it cost?" (prices: first month $59, one class $22, five classes $100, monthly $125).
- One student's sentence: "I came for my back. I stay for the hour of quiet." Marta K., Tuesday mornings.

## The idea
Breathe. The page is one long exhale: a wooden room in morning light, a week laid out like mats on a floor, three faces, and a voice that never hurries.

## The photographs (all looked at full size)
- health-4, the hero: the wooden room, mats laid out in golden light. The world in one picture.
- health-3: a class sitting on mats in a warm wooden studio (the class in the room).
- health-21: bare feet on a green mat in striped sunlight (bare feet, wood, light): the contact backdrop.
- health-7: a teacher helping a student with a stretch (hands, real work).
- health-22: hands on a mat over a wooden floor: the call to action.
- health-19: a teacher adjusting a student in a triangle pose (portrait, warm floor).
- health-26, health-25, health-24: the three teachers.
Left aside: health-6 (a grey studio: the clinic's world), health-5 (the clinic uses it), health-18 (orange and cluttered), health-20 (a blue carpet).

## Files
- `final-1280.png`, `final-390.png`, `final-390-first-screen.png`, `final-card.png`: the business as a visitor sees it.
- `shipped-1280.png`, `shipped-390.png`, `shipped-390-first-screen.png`, `shipped-card.png`: the design as it holds, its facts empty.
- `final-<width>-<n>-<section>.png`, `shipped-<width>-<n>-<section>.png`: each section on its own.
- The script: `artifacts/health-2/pictures.mjs` (ignored, never committed): `node artifacts/health-2/pictures.mjs <round>`.

## The project manager's decisions (2026-11-30)
- A class's teacher lives in the class's own line, as wording ("With Elin."): no new field. The first tag of an item is drawn as the hour.
- Each sample photograph is named once in a design: the reading of main stands.
- The Plumber moves to about-8 on its own branch (#352), so about-1 touches no redesigned template.

## Left for the factory's builder
- The look sweep for hero-7, offers-5 and about-1 on a quiet machine, and the starters sweep for health/2.
- hero-7 at 390 under Creative & Artistic with a long headline: the first button reaches 470px, past the half.
