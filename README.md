# connectakash

My personal portfolio website, live at **[connectakash.com](https://connectakash.com)**.

## Pages

| Page | File | What it shows |
| --- | --- | --- |
| Home | `index.html` | Intro with a 3D portrait, the drone mesh model, two papers (one with a radio simulation), the four main projects, what changed lately, about, skills and education |
| Projects | `project.html` | Every project, with pictures, tech stack and links |
| Giggaboo | `projects/giggaboo.html` | How it's built, with small working demos and what changed lately |
| Kharcha | `projects/kharcha.html` | How it's built, with small working demos and what changed lately |
| Pigeon | `projects/pigeon.html` | How it's built, with small working demos and what changed lately |
| Blog | `blog.html` | List of blog posts; each post lives in `blog/` |
| Coin Flip | `coin_flip_game.html` | A small coin toss game with heads/tails stats |
| Not found | `404.html` | Shown by GitHub Pages for an address that doesn't exist |

## Built with

- Plain HTML, CSS and JavaScript
- A small Python script that turns the Markdown blog posts in `posts/` into pages (run by the deploy workflow)
- The [Inter](https://rsms.me/inter/) and [Space Grotesk](https://github.com/floriankarsten/space-grotesk) fonts, served from `resources/fonts/`. That copy of Space Grotesk uses the font's own plain B, D and J (its `ss04` set), so a fresh download will look slightly different
- Dark mode that follows the visitor's system setting by default, with a toggle in the header (the choice is saved in the browser)

## Project structure

```
index.css          Shared styles, colour variables and dark mode
research.css       The "Research" part of the home page: portrait, drones, both papers
project.css        Projects page styles
blog.css           Blog list and blog post styles
coin_flip.css      Coin Flip page styles, and the coin on the 404 page
home.js            The small working parts on the home page
avatar.js          The portrait in 3D, with drones flying around it
mesh.js            The drone mesh model
radio.js           The BPSK, QPSK and 16-QAM simulation
coin_flip.js       Coin Flip game logic
theme.js           Dark mode toggle
resume.js          The form behind the "Download resume" button
blog.js            Subscribe button and subscriber count
comments.js        Comments on blog posts (hidden until it is set up)
projects/          The three "How it's built" pages, each with its own script; case.css is shared
favicon.svg        Browser tab icon
resources/         Images, fonts and the resume PDF (assetResume.pdf)
posts/             Blog posts, written in Markdown
blog/              Blog post pages, made from posts/ (don't edit by hand)
tools/             build_blog.py and the post page template, land.py (the hill in the drone model),
                   radio-test.mjs (checks the simulation against the textbook error rates)
feed.xml           RSS feed of the blog, made from posts/
sitemap.xml        Pages for search engines; add a line for each new page (blog posts are found through feed.xml)
subscribe.js       Old KeepMeDry sign-up form, not used by any page while the bot is off
```

## Running locally

Paths start with `/`, so open the site through a local web server rather than double-clicking the files. For example:

```bash
npx serve .
```

## Deployment

Every push to `main` deploys the site to GitHub Pages through `.github/workflows/static.yml`. The custom domain is set in `CNAME`.

In **Settings > Pages**, the source must be **GitHub Actions**. With "Deploy from a branch", GitHub also runs its own build, which finishes last and replaces the built blog.

## Writing a blog post

Each post is a Markdown file in `posts/`. The file name becomes the address: `posts/shillong-trip.md` is published at `/blog/shillong-trip.html`. Use lowercase words joined by hyphens.

A post starts with a short header between two `---` lines, then the post itself:

```markdown
---
title: My trip to Shillong
date: 2026-12-13
summary: Three days of rain, momos and getting lost.
tags: Travel, Food
---

It rained the whole way up, and I loved it.

## Day one

Some **bold** text, a [link](https://example.com) and a list:

- first thing
- second thing
```

| Header line | Needed? | What it does |
| --- | --- | --- |
| `title` | Yes | The post's title |
| `date` | Yes | Publish date, written `2026-12-13`. A future date keeps the post hidden until that day (India time). |
| `summary` | No | One line shown in the post list and in link previews |
| `tags` | No | Comma-separated labels shown on the post |
| `image` | No | Picture for link previews, such as `/resources/blog/shillong.jpg` |
| `draft` | No | `draft: true` keeps the post out of the blog |

Drafts and posts with a future date are left out of the blog, but their Markdown files are still public, both in this repo and at `/posts/<name>.md` on the site. Keep private notes somewhere else.

To add a picture to a post, put it in `resources/blog/` and write `![What the picture shows](/resources/blog/photo.jpg)`.

### From the GitHub website or app (no tools needed)

1. Open the `posts` folder in this repo and click **Add file > Create new file**.
2. Name it, for example `shillong-trip.md`, and write the post. The **Preview** tab shows how it will look. To make a bare web address a link, write it as `<https://example.com>`.
3. Click **Commit changes** and commit straight to `main`.

The deploy workflow builds the blog and the post is live in about a minute. It also appears in the blog list, in the home page's "Latest post" tile and in `feed.xml`. To upload pictures, open `resources/blog/` and use **Add file > Upload files**.

### On your computer

To preview before publishing, install the build tool once and run it:

```bash
python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt
```

```bash
.venv/bin/python tools/build_blog.py --drafts
```

Then open the site with `npx serve .`. `--drafts` also shows drafts and future posts; run it without `--drafts` before committing, so only finished posts are committed.

If a header is wrong (say, a date written `13-12-2026`), the build stops and says which file and line to fix, and the live site stays as it was.

## Blog subscriptions (Kit)

The blog's **Subscribe by email** button opens a [Kit](https://kit.com) sign-up form in a new tab. Kit emails each new subscriber to confirm, and you can send them new posts from Kit.

1. Create a free Kit account and a form (Grow > Landing Pages & Forms). Keep the confirmation (incentive) email turned on, and edit its wording if you like.
2. Copy the form's share link into `KIT_SUBSCRIBE_URL` at the top of `blog.js`. The subscribe box stays hidden until this is set.
3. For the subscriber count, create a v4 API key in Kit (Settings > Developer) and add it to this repo as an Actions secret named `KIT_API_KEY` (Settings > Secrets and variables > Actions).

The deploy workflow writes the count of confirmed subscribers to `subscribers.json` on every deploy and a few times a day. If nothing was committed for 60 days, GitHub pauses that schedule. Turn it on again in the Actions tab. The key stays on GitHub and is never sent to visitors.

## Portrait, drones and radio

- **Portrait:** `avatar.js` draws `akash-cutout.webp` as a 3D relief and flies the drones around it. The plain picture stays in the page and shows when there is no WebGL or JavaScript. People who ask for less motion get a still scene. `akash-relief.webp` holds the depth. It was made once with [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small) (Apache 2.0). With a new portrait, make both relief files again and set the eye positions in `FACE_PIXEL`.
- **Drone model:** a simplified picture of the idea, not the real network. Keep it that way: no hardware, ranges or results from real work.
- **Radio simulation:** worked out in the browser, not the paper's measurements. After a change, run `node tools/radio-test.mjs`.
- **When the paper is out:** in `index.html` and `project.html`, change "Paper, soon to be published" to where it appeared, and add its link.

To look at one moment of the portrait, open `/?avatar=force` and run `__avatar.seek(8.6)` in the console. `__avatar.play()` starts it again.

## After a project update

Versions, dates and the number of games are written by hand. When Giggaboo, Kharcha, Pigeon or Session Healer changes, update:

- the line above its name on `index.html`, `project.html` and its page in `projects/`
- the "Lately" lists, newest first: at most three rows on `index.html`, and at most four on the project's page in `projects/`
- the facts near the end of its page in `projects/`
- Session Healer has no page in `projects/`: only `index.html` and `project.html`. The sessions in its demo are made up
- when a game is added, search the HTML files for the old number: it is also in page descriptions, the "Skip the games" link and the "Next project" link on the Pigeon page. The game also needs a picture in `resources/games/` and a place in the wall on `index.html`

## Pictures

Every screenshot shows made-up sample data. Keep it that way.

**Pigeon has a light and a dark copy of each screenshot.** The dark one has `-dark` in its name: `pigeon-orders.webp` and `pigeon-orders-dark.webp`, for example. Both are on the page, one with the class `for-light` and one with `for-dark`, and `index.css` shows the one that fits the theme. When one changes, take the other again with the same size, screen and sample data, and keep `width`, `height`, `sizes` and `alt` the same on both. Names with `-sm` are smaller copies, so remake those too.

**Share pictures** show up when a link is posted in a chat or on LinkedIn. They don't show a version or a release date, so they only need a new one when a project's look changes.

| File | Used by |
| --- | --- |
| `resources/og-home.jpg` | Home, Projects, Coin Flip, the blog and posts without their own `image` |
| `resources/og-giggaboo.jpg`, `og-kharcha.jpg`, `og-pigeon.jpg` | That project's page |

To remake one:

1. In this folder, make a temporary HTML page of 1200 × 630 pixels with the name, one short line, and the logo and screenshots from `resources/`. Use large text: the picture is often shown about 400 pixels wide.
2. Open it through the local web server in Chrome. In the developer tools, turn on the device toolbar, set the size to 1200 × 630 and the device pixel ratio to 1, then pick **Capture screenshot** from the toolbar's menu.
3. The screenshot is a PNG. Save it as a JPEG over the old file, with the same name, and delete the temporary page.
4. If it shows something else now, update `og:image:alt` on the pages that use it. For `og-home.jpg`, that text is also in `tools/build_blog.py`.

Apps remember old previews for a while. LinkedIn's [Post Inspector](https://www.linkedin.com/post-inspector/) fetches the page again.

## Updating the resume

Replace `resources/assetResume.pdf` with the new file, keeping the same name. The Download resume button on the home page points to it. Visitors fill in a short form first; their details go to a Google Form (see `resume.js`).
