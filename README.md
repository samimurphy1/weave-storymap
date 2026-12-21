# W.E.A.V.E storymap: self-hosted copy

A copy of the ArcGIS StoryMap “W.E.A.V.E: Women's Ecosystem Advocacy, Voice, and Engagement”, rebuilt as a plain static website with open-source software. It needs no Esri account, no build step and no database.

## Hosting it

Upload this whole folder to any static web host (GitHub Pages, Netlify, Cloudflare Pages, an Nginx or Apache server, an S3 bucket). `index.html` is the entry page.

It must be served over http(s): opening `index.html` straight from disk will not load the story, because the browser blocks reading `story.json` from `file://`. To try it locally, run one of these inside the folder and open http://localhost:8000:

    python -m http.server 8000
    npx serve -l 8000

## What is in the folder

| Path | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The page, its look, and the code that renders the story |
| `story.json` | All the story's content: text, media, map stops, transcripts. Edit text here |
| `config.js` | Optional settings (an online zoomable basemap) |
| `media/` | Photographs, graphics, videos and the audio piece (videos re-encoded to 720p H.264) |
| `data/` | Map data: country outlines, ecoregions (pre-rendered image, `ecoregions.png`), rivers, satellite relief image, land temperature image |
| `lib/` | MapLibre GL JS 4.7.1 (BSD-3-Clause), the open-source map library |

## Editing

Each block in `story.json` has a type (`t`): `text`, `image`, `video`, `audio`, `embed`, `sidecar` (scrolling slides beside a map or picture), `tour` (map tour or explorer), `cover`, `nav`. Text is stored as simple HTML. Video and audio blocks carry a `transcript` that appears under a “Transcript” toggle. Change the words, save, reload.

## Differences from the original

- Maps are drawn from local files, so they work offline and need no map account. Tours zoom only to regional level unless you turn on a tile basemap in `config.js`.
- The heat-stress map in chapter 1 used an Esri-licensed wet bulb globe temperature layer that cannot be copied. It is replaced by NASA MODIS daytime land surface temperature for May 2025, and labelled as a stand-in.
- YouTube embeds are shown as links that open on YouTube.
- Every video and the audio piece has a transcript; infographics have their text written out.

## Credits and licences

- Story text, photographs, graphics and videos: the W.E.A.V.E authors and the sources credited in the story.
- MapLibre GL JS: BSD-3-Clause, see `lib/MAPLIBRE-LICENSE.txt`.
- Country outlines: Natural Earth (public domain). Boundaries are shown as published by Natural Earth and imply no position on disputed territory.
- Ecoregions: RESOLVE Ecoregions 2017 (Dinerstein et al. 2017), CC BY 4.0.
- Rivers: OpenStreetMap contributors (ODbL) and India-WRIS.
- Relief image: NASA Blue Marble shaded relief and bathymetry; land surface temperature: NASA MODIS Terra; both via NASA GIBS (no restrictions on use).

## Reading guides, prompts and accessibility

- `journeys.json` holds the two reader journeys (general public, and policymakers and practitioners). They appear in the Guide panel, in a guide box at the start of each chapter and as takeaways at the end. Edit the text there.
- Prompts marked ⌕ (something to try) and ? (something to think about) are text blocks in `story.json` with `kind` set to `prompt-do` or `prompt-ask`.
- Every section, card, story and guide has a Listen button that reads it aloud with the browser's built-in speech (no external service). Voices depend on the reader's device.
- The Sound button in the top bar turns on audio for the videos that play by themselves as you scroll. All videos also have controls and transcripts.

## Taking part: polls, answers and the summary

- After the cover, readers can take part with their name and email, read anonymously, or just read without polls. They download their own answers at the end; nothing is emailed. They can also give an affiliation, a role and a country. The role picks the matching guide (general or policy).
- When someone takes part, a panel on the left follows the chapter they are reading. It shows things to think about, short polls and reflection questions. Each chapter can be saved or skipped.
- In chapter 4 the ratings chart has **Submit your own responses**. Readers rate the statements and submit them.
- The **Your summary** section at the end shows every answer by section, with a tick for completed sections and a note for skipped ones. Readers can submit and finish, download a copy, or print it to PDF.
- Polls, roles and section questions live in `module.json`. The participation code is in `module.js`.
- Answers always stay on the reader's own device (localStorage). To collect them centrally, set up the Google Sheet in `google-sheets/SETUP.md` and paste its web app URL into `responsesEndpoint` in `config.js`. The Sheet records answers, participants and ratings, keeps a Metrics tab for reporting, and emails readers a copy when they ask for one.
- Inside Claude, the page also saves one record per signed-in viewer to the artifact's own database. Only the owner can read those records. This works only for signed-in members of the organisation, so use the Sheet for anyone outside it.
