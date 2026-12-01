# artificial-we.github.io

Website for **Artificial We: Designing Multi-Principal AI Delegation in Human-AI Collectives**, a CHI 2027 workshop.

Plain HTML, CSS and JavaScript, no build step. Changes go live a minute or two after you push to `main`.

## Files

- `index.html`: all page content (About, Why multi-principal, Three questions, Topics, Settings, How to submit, Dates, Program, Accepted papers, Attending, Organizers, FAQ, Contact). The CSS and JS links carry a `?v=` version; bump it when you change either file so browsers fetch the new one.
- `style.css`: layout and typography. Headings are Hanken Grotesk (black); everything else is Space Grotesk. Later rules in the file override earlier ones.
- `field.js`: the canvas animations.
  - **H** = a person, a principal: a solid tile in their own colour.
  - **A** = an agent. Each A wears its principal's colour, large and vivid near the H, smaller and paler further out.
  - Hero: a mosaic of A tiles that keeps merging and splitting (a quadtree, four levels) around three wandering H tiles. Where two mandates overlap, the A's flip between the two colours. Each H leaves for a few seconds now and then. The tile under the cursor is the visitor's own H; press and hold to widen its reach, release to leave it in place (up to three stay, each for about 25 seconds).
  - Letters drift through five wide display faces (Anybody, Alfa Slab One, Unbounded, Dela Gothic One, Bowlby One), loaded from Google Fonts for the letters A and H only.
  - Bands between sections: two ribbons of A's pass through each other, slowly. One H rides each wave and gives it its colour.
  - Animations pause when off screen and show a still frame for visitors who prefer reduced motion.
- `photos/`: organizer photos, shown in their original colours.
- `favicon.svg`: tab icon
- `.nojekyll`: tells GitHub Pages to serve the files as they are

## Colour key

The field uses one palette, `PALETTE` in `field.js`: the Progress Pride rainbow (red `#e5383b`, blue `#2b6ff3`, green `#1fa35c`, orange `#f7931e`, violet `#7b3fe4`, gold `#eeb000`) plus the trans flag's pink `#ef5fa0` and light blue `#2aaee0`, each deepened a little for legibility. The first three are the seeded principals.

## Research questions

The "Three questions" section, its citations and its reference list are generated from the workshop proposal's LaTeX (`Sections/01-Motivations.tex`) and `references.bib`; do not edit that block by hand.

## Still to fill in

Search `index.html` for `TODO`:

- Contact email (planned: artificial.we@reality.design, once the Google Group can receive mail)

Also check the notification date (25 Feb 2027) against CHI's early registration deadline once it is published.

## Accepted papers

After notification, replace the note in the `#papers` section with a table (Title, Authors, PDF link) and put the PDFs in a `papers/` folder.

## Preview locally

```
python3 -m http.server 8000
```

then open http://localhost:8000.
