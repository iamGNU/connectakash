"""Build the blog from the Markdown posts in posts/.

For every posts/<name>.md this writes blog/<name>.html, then refreshes the post
list in blog.html, the "Latest post" tile on the home page (index.html) and the
RSS feed (feed.xml). The deploy workflow runs it on every deploy, so a post goes
live as soon as its file is saved to the main branch.

A post file starts with a short header between two "---" lines:

    ---
    title: My trip to Shillong
    date: 2026-12-13
    summary: Three days of rain, momos and getting lost.
    tags: Travel, Food
    ---

    The post itself, in Markdown.

title and date are required. Optional: summary (shown in the post list and in
link previews), tags (comma-separated), image (a link-preview picture, such as
/resources/blog/shillong.jpg) and draft (set "draft: true" to keep a post out
of the blog). A post dated in the future stays hidden until that day (India time):
the site redeploys every 6 hours, so it then appears on its own.

Run it locally with:

    python3 tools/build_blog.py            # what the live site will show
    python3 tools/build_blog.py --drafts   # also builds drafts and future posts, to preview them

It needs the markdown-it-py package: pip install -r tools/requirements.txt
It reads Markdown the same way GitHub does, so the Preview tab in GitHub's
editor shows how a post will look. One difference: a bare web address only
becomes a link when it is written as <https://example.com>.
"""
import html
import math
import re
import sys
from datetime import date, datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path

try:
    from markdown_it import MarkdownIt
except ImportError:
    sys.exit(
        "The 'markdown-it-py' package is missing. Install it with:\n"
        "    python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt\n"
        "then run: .venv/bin/python tools/build_blog.py"
    )

ROOT = Path(__file__).resolve().parent.parent
POSTS = ROOT / "posts"
OUT = ROOT / "blog"
TEMPLATE = Path(__file__).resolve().parent / "post-template.html"
SITE = "https://connectakash.com"
DEFAULT_IMAGE = f"{SITE}/resources/og-home.jpg"
# Size and description of that picture, the same as on the other pages.
DEFAULT_IMAGE_DETAILS = """
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="Akash Anand next to a model of a drone mesh network. Text: Drone mesh networks, software-defined radio">"""
IST = timezone(timedelta(hours=5, minutes=30))
GENERATED_MARK = "Made by tools/build_blog.py"
WORDS_PER_MINUTE = 200
# CommonMark (GitHub's Markdown rules) plus tables, ~~strikethrough~~ and curly quotes.
MD = MarkdownIt("commonmark", {"typographer": True}).enable(["table", "strikethrough", "replacements", "smartquotes"])
ARROW = ('<span class="tile-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" '
         'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg></span>')


def esc(text):
    """Escape text for HTML text and for double-quoted attribute values."""
    return html.escape(text, quote=False).replace('"', "&quot;")


def read_post(path, errors):
    """Return a dict for one post, or None (with a message in errors) if it can't be used."""
    raw = path.read_text(encoding="utf-8").lstrip("﻿")
    match = re.match(r"\A---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|\Z)(.*)\Z", raw, re.S)
    if not match:
        errors.append(f"{path.name}: it must start with a header between two '---' lines (see posts/hello-world.md).")
        return None

    meta = {}
    for line in match.group(1).splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        key, sep, value = line.partition(":")
        if not sep:
            errors.append(f"{path.name}: header line '{line.strip()}' needs a colon, like 'title: My post'.")
            continue
        value = value.strip()
        # Quotes around the whole value go, but '"Dune" and "Arrival"' keeps its own.
        if re.fullmatch(r"""\"[^"]*\"|'.*'""", value):
            value = value[1:-1]
        meta[key.strip().lower()] = value

    # In a heading the site's font draws a straight " like a closing quote, so pairs become curly.
    title = re.sub(r'"([^"]*)"', r"“\1”", meta.get("title", ""))
    if not title:
        errors.append(f"{path.name}: the header has no 'title:' line.")
    try:
        when = date.fromisoformat(meta.get("date", ""))
    except ValueError:
        errors.append(f"{path.name}: 'date:' must look like 2026-12-13 (year-month-day), not '{meta.get('date', '')}'.")
        when = None
    slug = re.sub(r"[^a-z0-9]+", "-", path.stem.lower()).strip("-")
    if not slug:
        errors.append(f"{path.name}: the file name becomes the address, so it needs letters a-z or digits, like shillong-trip.md.")
    if not title or not when or not slug:
        return None

    body_md = match.group(2)
    content = MD.render(body_md)
    # Pictures load only when scrolled to, so long posts open quickly.
    content = content.replace("<img ", '<img loading="lazy" ')
    # Code and tables scroll sideways when they don't fit: let the keyboard reach them too.
    content = content.replace("<pre>", '<pre tabindex="0">').replace("<table>", '<table tabindex="0">')
    # Links to other sites open in a new tab.
    content = re.sub(
        r'<a href="(https?://(?!(?:www\.)?connectakash\.com)[^"]+)"',
        r'<a href="\1" target="_blank" rel="noopener"',
        content,
    )
    words = len(re.sub(r"<[^>]+>", " ", content).split())
    image = meta.get("image", "").strip()
    if image and not image.startswith(("https://", "http://")):
        image = f"{SITE}/{image.lstrip('/')}"

    return {
        "slug": slug,
        "source": path.name,
        "title": title,
        "date": when,
        "summary": meta.get("summary", ""),
        "tags": [t.strip() for t in meta.get("tags", "").split(",") if t.strip()],
        "image": image or DEFAULT_IMAGE,
        "draft": meta.get("draft", "").lower() in ("true", "yes", "1"),
        "content": content,
        "minutes": max(1, math.ceil(words / WORDS_PER_MINUTE)),
        "url": f"{SITE}/blog/{slug}.html",
        "path": f"/blog/{slug}.html",
    }


def chips(tags):
    if not tags:
        return ""
    return '<ul class="chips">' + "".join(f"<li>{esc(t)}</li>" for t in tags) + "</ul>"


def long_date(d):
    return f"{d.day} {d:%B %Y}"


def short_date(d):
    return f"{d.day} {d:%b %Y}"


def fill(template, values):
    """Replace every {{name}} in one pass, so text inside a post is never re-read as a placeholder."""
    return re.sub(r"\{\{(\w+)\}\}", lambda m: values[m.group(1)], template)


def render_post(post, template):
    return fill(template, {
        "slug": post["slug"],
        "title": esc(post["title"]),
        "summary": esc(post["summary"] or post["title"]),
        "url": post["url"],
        "image": esc(post["image"]),
        "image_details": DEFAULT_IMAGE_DETAILS if post["image"] == DEFAULT_IMAGE else "",
        "date_iso": post["date"].isoformat(),
        "date_long": long_date(post["date"]),
        "reading": f"{post['minutes']} min read",
        "chips": chips(post["tags"]),
        "content": post["content"],
    })


def post_card(post):
    lines = [
        '            <li class="post-card">',
        f'                <p class="post-meta"><time datetime="{post["date"].isoformat()}">{long_date(post["date"])}</time> · {post["minutes"]} min read</p>',
        f'                <h2><a href="{post["path"]}">{esc(post["title"])}</a></h2>',
    ]
    if post["summary"]:
        lines.append(f'                <p>{esc(post["summary"])}</p>')
    if post["tags"]:
        lines.append(f'                {chips(post["tags"])}')
    lines.append("            </li>")
    return "\n".join(lines)


def latest_tile(post):
    if not post:
        return ('        <a class="tile tile-blog" href="/blog.html">\n'
                '            <p class="tile-label">Blog</p>\n'
                f'            {ARROW}\n'
                '            <h2>First post coming soon</h2>\n'
                '        </a>')
    return (f'        <a class="tile tile-blog" href="{post["path"]}">\n'
            '            <p class="tile-label">Latest post</p>\n'
            f'            {ARROW}\n'
            f'            <h2>{esc(post["title"])}</h2>\n'
            f'            <p class="meta"><time datetime="{post["date"].isoformat()}">{short_date(post["date"])}</time> · {post["minutes"]} min read</p>\n'
            '        </a>')


def replace_between(path, start, end, new_block):
    text = path.read_text(encoding="utf-8")
    pattern = re.compile(rf"{re.escape(start)}.*?(\n[ \t]*){re.escape(end)}", re.S)
    if not pattern.search(text):
        sys.exit(f"{path.name}: couldn't find the {start} ... {end} markers, so it wasn't updated.")
    path.write_text(pattern.sub(lambda m: start + "\n" + new_block + m.group(1) + end, text, count=1), encoding="utf-8")


def absolute_links(content):
    return re.sub(r'(href|src)="/(?!/)', rf'\1="{SITE}/', content)


def write_feed(posts):
    def published(post):
        d = post["date"]
        return datetime(d.year, d.month, d.day, 9, 0, tzinfo=IST)

    items = []
    for post in posts[:20]:
        items.append(
            "    <item>\n"
            f"      <title>{esc(post['title'])}</title>\n"
            f"      <link>{post['url']}</link>\n"
            f'      <guid isPermaLink="true">{post["url"]}</guid>\n'
            f"      <pubDate>{format_datetime(published(post))}</pubDate>\n"
            + "".join(f"      <category>{esc(t)}</category>\n" for t in post["tags"])
            + f"      <description>{esc(post['summary'] or post['title'])}</description>\n"
            f"      <content:encoded><![CDATA[{absolute_links(post['content']).replace(']]>', ']]]]><![CDATA[>')}]]></content:encoded>\n"
            "    </item>"
        )
    # Dated by the newest post, so rebuilding without changes leaves the file untouched.
    updated = format_datetime(published(posts[0]) if posts else datetime(2026, 1, 1, tzinfo=IST))
    feed = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">\n'
        "  <channel>\n"
        "    <title>Akash Anand's blog</title>\n"
        f"    <link>{SITE}/blog.html</link>\n"
        f'    <atom:link href="{SITE}/feed.xml" rel="self" type="application/rss+xml"/>\n'
        "    <description>Stories, thoughts and little discoveries from everyday life.</description>\n"
        "    <language>en</language>\n"
        f"    <lastBuildDate>{updated}</lastBuildDate>\n"
        + "\n".join(items) + ("\n" if items else "")
        + "  </channel>\n</rss>\n"
    )
    (ROOT / "feed.xml").write_text(feed, encoding="utf-8")


def main():
    preview = "--drafts" in sys.argv[1:]
    today = datetime.now(IST).date()
    errors = []
    posts = [p for p in (read_post(f, errors) for f in sorted(POSTS.glob("*.md"))) if p]
    if errors:
        sys.exit("The blog wasn't built because of these problems:\n  - " + "\n  - ".join(errors))

    seen = {}
    for post in posts:
        if post["slug"] in seen:
            sys.exit(f"{post['source']} and {seen[post['slug']]} would both become blog/{post['slug']}.html. Rename one of them.")
        seen[post["slug"]] = post["source"]

    live, held = [], []
    for post in posts:
        if not preview and post["draft"]:
            held.append(f"{post['source']} (draft)")
        elif not preview and post["date"] > today:
            held.append(f"{post['source']} (scheduled for {long_date(post['date'])})")
        else:
            live.append(post)
    live.sort(key=lambda p: (p["date"], p["slug"]), reverse=True)

    template = TEMPLATE.read_text(encoding="utf-8")
    OUT.mkdir(exist_ok=True)
    keep = set()
    for post in live:
        target = OUT / f"{post['slug']}.html"
        target.write_text(render_post(post, template), encoding="utf-8")
        keep.add(target.name)

    # Remove pages this script made for posts that were deleted, renamed or unpublished.
    for page in OUT.glob("*.html"):
        if page.name not in keep and GENERATED_MARK in page.read_text(encoding="utf-8"):
            page.unlink()
            print(f"Removed blog/{page.name} (its post is gone or no longer live)")

    cards = "\n\n".join(post_card(p) for p in live) or (
        '            <li class="blog-empty">No posts yet. Check back soon.</li>')
    replace_between(ROOT / "blog.html", "<!-- posts:start -->", "<!-- posts:end -->", cards)
    replace_between(ROOT / "index.html", "<!-- latest-post:start -->", "<!-- latest-post:end -->",
                    latest_tile(live[0] if live else None))
    write_feed(live)

    print(f"Built {len(live)} post(s): " + ", ".join(f"blog/{p['slug']}.html" for p in live))
    for item in held:
        print(f"Not published yet: {item}")
    if preview:
        print("Preview build: drafts and future posts are included. Run without --drafts before committing.")


if __name__ == "__main__":
    main()
