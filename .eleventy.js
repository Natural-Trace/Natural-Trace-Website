/* This must be the only Eleventy config file in the repository root.
 *
 * Until 15 Sep 2026 an eleventy.config.js sat beside this one, two lines long,
 * re-exporting this file "as a single source of truth". Eleventy never loaded
 * it (.eleventy.js is first in its search order) but --serve still walked it.
 * The watcher spiders the require() graph of every candidate config name at
 * once and unions the results, so the shim's one dependency, this file, was
 * recorded as a dependency of this file too. A graph with a self-edge throws
 * the first time it is read, which is the first file change of any kind, and
 * the error blamed the file that had changed. Six weeks of `npm start` dying
 * on the first edit came down to that. Do not add eleventy.config.js,
 * eleventy.config.cjs or eleventy.config.mjs back.
 */
const yaml = require("js-yaml");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { HtmlBasePlugin } = require("@11ty/eleventy");

/* Cache busting for the stylesheet and the script.
 *
 * Both were linked at a plain path, so a browser that had seen the site before
 * kept serving its cached copy after a deploy. On 8 Aug that meant a hero fix
 * was live on the server, correct in the file, and still broken on screen for
 * anyone who had visited before: the page HTML was the new one, the stylesheet
 * next to it was three commits old. It looks exactly like a bug that will not
 * die, and no amount of checking the source finds it.
 *
 * The hash is of the file contents, so the URL only changes when the file
 * does. Unchanged assets stay cached, changed ones cannot be.
 */
function assetVersion(file) {
  try {
    return crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex").slice(0, 10);
  } catch {
    // Missing file is the build's problem to report, not this helper's.
    return "dev";
  }
}

module.exports = function(eleventyConfig) {
  eleventyConfig.addPlugin(HtmlBasePlugin);
  // Enable YAML data files (.yml / .yaml)
  eleventyConfig.addDataExtension("yml,yaml", contents => yaml.load(contents));

  // Expose pathPrefix as global data for JS use in templates
  const prefix = process.env.PATH_PREFIX || "/";
  eleventyConfig.addGlobalData("sitePathPrefix", prefix);

  // Read once per build, not once per page.
  eleventyConfig.addGlobalData("assetVersions", {
    css: assetVersion("src/assets/css/styles.css"),
    js: assetVersion("src/assets/js/main.js"),
    themes: assetVersion("src/assets/css/themes.css"),
    xmas: assetVersion("src/assets/js/xmas.js"),
  });

  // Date filter for templates
  eleventyConfig.addFilter("date", (dateObj, format) => {
    const d = new Date(dateObj);
    const months = ["January","February","March","April","May","June",
                    "July","August","September","October","November","December"];
    if (format === "%Y-%m-%d") {
      return d.toISOString().slice(0, 10);
    }
    if (format === "%B %d, %Y") {
      return `${months[d.getMonth()]} ${String(d.getDate()).padStart(2,"0")}, ${d.getFullYear()}`;
    }
    // "27 Aug 2026", for the Insights rows. Short enough to sit under a
    // headline in a 640px text column without wrapping, where the full
    // "August 27, 2026" was competing with the headline for width.
    if (format === "%d %b %Y") {
      return `${String(d.getDate()).padStart(2,"0")} ${months[d.getMonth()].slice(0,3)} ${d.getFullYear()}`;
    }
    /* Every format used anywhere in src/ is handled above; this is only
       reachable by a typo in a new one. It used to fall through to
       toLocaleDateString(), which is the worst possible behaviour here: it
       returns whatever the machine running the build is set to, so a mistyped
       format renders "27/08/2026" on a laptop, something else in CI, and never
       errors on either. A date is not a place to be quietly locale-dependent
       on a site read from Singapore, the US and Europe. */
    throw new Error(
      `date filter: unsupported format "${format}".\n` +
      `  Supported: "%Y-%m-%d", "%B %d, %Y", "%d %b %Y".\n` +
      `  Add the format to the filter in .eleventy.js rather than relying on ` +
      `the locale of whichever machine happens to run the build.`
    );
  });

  // RFC 822 dates, which is what RSS 2.0 requires and nothing else on this
  // site needs. Written out by hand rather than taken from toUTCString(),
  // which produces "GMT" where the spec asks for a numeric offset. Several
  // feed readers accept both; the ones that do not fail silently, and a
  // scheduler that cannot parse the date treats every item as new and posts
  // the whole archive to LinkedIn at once.
  eleventyConfig.addFilter("rssDate", dateObj => {
    const d = new Date(dateObj);
    const days = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
    const months = ["Jan","Feb","Mar","Apr","May","Jun",
                    "Jul","Aug","Sep","Oct","Nov","Dec"];
    const p = n => String(n).padStart(2, "0");
    return `${days[d.getUTCDay()]}, ${p(d.getUTCDate())} ${months[d.getUTCMonth()]} `
      + `${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:`
      + `${p(d.getUTCSeconds())} +0000`;
  });

  // Enclosure MIME type from the filename. jpg and jpeg are the same type and
  // the migrated archive contains both spellings.
  eleventyConfig.addFilter("imageType", path => {
    const ext = String(path).split(".").pop().toLowerCase();
    return ext === "jpg" ? "jpeg" : ext;
  });

  /* A <br> an editor typed into a headline is a chosen break, and the
     stylesheet hides those below 700px because the column is too narrow there
     for a chosen break to beat the browser's.
     Hiding a <br> joins the words either side of it. "Your Product is
     Unique.<br>Can You Prove It's Yours?" set as "Unique.Can You Prove" on a
     phone, and "Protecting the Future of<br>Premium Ingredients" as
     "ofPremium". Both shipped, because the desktop rendering is correct and
     that is where a headline gets looked at.
     Putting a space in the field would fix it and would depend on every editor
     remembering. This guarantees one. A trailing space before a line break is
     collapsed by the browser, so nothing moves where the break is shown. */
  eleventyConfig.addFilter("softBreak", value =>
    typeof value === "string" ? value.replace(/\s*<br\s*\/?>/gi, " <br>") : value
  );

  // Per-page SEO lookup from src/_data/seo.yml, keyed by URL
  eleventyConfig.addFilter("seoLookup", (pages, url) =>
    (pages || []).find(p => p.url === url) || {}
  );

  /* The breadcrumb trail for a page, as [{name, url}], for the BreadcrumbList
     in partials/structured-data.njk.

     Why this exists at all: the WordPress site emitted BreadcrumbList through
     Yoast, this build emitted none, and Search Console's valid breadcrumb count
     decayed from about 22 to 0 between the migration on 12 Aug 2026 and 5 Sep,
     when it was noticed. Nothing failed, because Invalid stayed at 0 the whole
     way down. Absent structured data is not invalid structured data, so no
     report goes red and the healthcheck, which only checks that JSON-LD parses,
     had no opinion either.

     Built from the URL rather than from front matter so no page has to declare
     anything, and it cannot drift from where the page actually sits.

     The one rule that matters: a level is included ONLY if a real page exists
     at that path. /insights/tag/company-news/ would otherwise produce a crumb
     for /insights/tag/, which is not a page and 404s. Google wants breadcrumb
     items to be places a reader can go. Skipping the gap yields
     Home > Insights > Company News, which is also what a person would say.

     Names come from `title`, not `seoTitle`: the crumb wants "About Us", not
     "About Us | Natural Trace". Redirect stubs never reach here because
     redirect.njk does not extend base.njk. */
  eleventyConfig.addFilter("breadcrumbTrail", (url, all) => {
    if (typeof url !== "string" || !url.startsWith("/")) return [];
    const titles = new Map();
    for (const p of all || []) {
      if (p.url) titles.set(p.url, p.data?.title);
    }
    const trail = [{ name: "Home", url: "/" }];
    let acc = "/";
    for (const seg of url.split("/").filter(Boolean)) {
      acc += `${seg}/`;
      const title = titles.get(acc);
      if (title) trail.push({ name: String(title), url: acc });
    }
    return trail;
  });

  /* A pasted LinkedIn post address, turned into the address LinkedIn's own
     embed player answers on. "Copy link to post" hands out two shapes and we
     have no say over which one an editor gets:

       https://www.linkedin.com/posts/natural-trace_slug-activity-7123…-AbCd
       https://www.linkedin.com/feed/update/urn:li:activity:7123…/

     and both exist in share and ugcPost variants. The embed endpoint wants the
     URN form, so the job is to find the type and the id wherever they are
     hiding. The type is carried through rather than flattened to "activity":
     a share URN answered on the activity endpoint returns an empty frame.

     An address that fits neither shape throws, which fails the build and the
     pull request check with the pasted string in the message. The alternative
     is rendering a frame that quietly shows nothing, on a page nobody rebuilds
     for weeks, with no way to tell which of three entries is the broken one.
     A build that stops is a bad paste; it is not a broken site. */
  eleventyConfig.addFilter("linkedinEmbed", url => {
    const pasted = String(url ?? "").trim();

    // URN form first: a /feed/update/ address carries no "-activity-" token,
    // so the slug pattern below would never match it.
    let found = pasted.match(/urn:li:(activity|share|ugcPost):(\d+)/);

    /* The /posts/ form, where the id sits inside the slug. Bounded at ten
       digits so a number an editor happened to write in the post's own title
       ("-activity-2026-…") cannot be mistaken for one. Real ids are 19. */
    if (!found) found = pasted.match(/-(activity|ugcPost)-(\d{10,25})\b/);

    if (!found) {
      throw new Error(
        `linkedinEmbed: no LinkedIn post ID in "${pasted}".\n` +
        `  This is the "Address of the post" field of an entry under ` +
        `"From our LinkedIn" in the CMS, stored in src/_data/linkedin.yml.\n` +
        `  It needs the address of a single post, not the company page. Open ` +
        `the post, use the three dots in its corner, choose "Copy link to ` +
        `post", and paste the whole thing. A working address contains either ` +
        `"-activity-" followed by a long number, or "urn:li:activity:".`
      );
    }

    return `https://www.linkedin.com/embed/feed/update/urn:li:${found[1]}:${found[2]}`;
  });

  // Insights collection (blog posts from src/insights/)
  eleventyConfig.addCollection("insights", collection =>
    collection.getFilteredByGlob("src/insights/**/*.md").sort((a, b) => a.date - b.date)
  );

  // Non-pinned insights (newest first)
  eleventyConfig.addCollection("insightsRegular", collection =>
    collection.getFilteredByGlob("src/insights/**/*.md")
      .filter(item => !item.data.pinned)
      .sort((a, b) => b.date - a.date)
  );

  // Pinned insights (at bottom)
  eleventyConfig.addCollection("insightsPinned", collection =>
    collection.getFilteredByGlob("src/insights/**/*.md")
      .filter(item => item.data.pinned)
      .sort((a, b) => a.date - b.date)
  );

  /* Newest few, for the quiet strip on the home page. Pinned articles are not
     news, so they are not eligible: the strip says what happened recently. */
  eleventyConfig.addCollection("insightsLatest", collection =>
    collection.getFilteredByGlob("src/insights/**/*.md")
      .filter(i => !i.data.pinned)
      .sort((a, b) => b.date - a.date)
      .slice(0, 3)
  );

  /*
   * Tag archives: one page per topic.
   *
   * This was gated at three articles per tag, and for good reason at the time.
   * The migrated articles carried 14 distinct per-article keywords, every one
   * used exactly once, and a page per keyword is 14 pages of one article each,
   * which search engines treat as thin content that competes with the article
   * it lists. The old WordPress site had 90 tag URLs across 16 articles for
   * exactly this reason, and all 90 redirect to the Insights index.
   *
   * Two things changed. The tags became a fixed list of six topics on
   * 2 September 2026 (docs/insights-topics.md), and on 3 September the
   * Insights index was paginated, which turned the topic select from a filter
   * into navigation: it has to have somewhere to go for every topic, including
   * Regulation, which has one article. So the threshold is one. Six curated
   * topics are a different thing from fourteen keywords, and a one-article
   * archive for a topic that will grow is not the problem a one-article
   * keyword page was.
   *
   * Kept as a constant so it can be raised again if the topics ever loosen
   * back into keywords. Below the threshold a tag still shows on the article,
   * it just is not a link, and the select would need to leave it out.
   */
  const TAG_PAGE_MIN = 1;

  eleventyConfig.addFilter("tagSlug", tag =>
    String(tag).toLowerCase().trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
  );

  eleventyConfig.addCollection("tagPages", collection => {
    const posts = collection.getFilteredByGlob("src/insights/**/*.md");
    const byTag = new Map();
    for (const post of posts) {
      for (const tag of post.data.tags || []) {
        if (!byTag.has(tag)) byTag.set(tag, []);
        byTag.get(tag).push(post);
      }
    }
    return [...byTag.entries()]
      .filter(([, items]) => items.length >= TAG_PAGE_MIN)
      .map(([tag, items]) => ({
        tag,
        slug: tag.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
        posts: items.sort((a, b) => b.date - a.date),
      }))
      .sort((a, b) => a.tag.localeCompare(b.tag));
  });

  /* Every tag with how many articles carry it, commonest first, for the filter
     above the Insights list. Separate from tagsWithPages on purpose: that one
     answers "is there an archive to link to" and is gated at three, this one
     answers "what can this page be narrowed to" and is not gated at all. A tag
     with one article is a thin archive page and a perfectly good filter.

     Ties break alphabetically rather than by whatever order the files were
     read in, so the chips do not reorder themselves when an article is added.

     Worth knowing when reading the row of chips this produces: seventeen tags
     across twenty articles, and fifteen of them are on exactly one article. The
     tagging is closer to per-article keywords than to categories, so this is
     doing the job of a topic index more than of a filter. Consolidating the
     singletons would make it a real filter and is a content job. */
  eleventyConfig.addCollection("insightsTagCounts", collection => {
    const counts = new Map();
    for (const post of collection.getFilteredByGlob("src/insights/**/*.md")) {
      for (const tag of post.data.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  });

  /* Which tags currently have a page, so an article can link only those. */
  eleventyConfig.addCollection("tagsWithPages", collection => {
    const counts = new Map();
    for (const post of collection.getFilteredByGlob("src/insights/**/*.md")) {
      for (const tag of post.data.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return [...counts.entries()].filter(([, n]) => n >= TAG_PAGE_MIN).map(([tag]) => tag);
  });

  // SKIP_ASSETS=1 builds HTML only (fast local previews). CI never sets it.
  if (process.env.SKIP_ASSETS !== "1") {
    eleventyConfig.addPassthroughCopy("src/assets");
    eleventyConfig.addPassthroughCopy("src/admin");
    // The custom domain. GitHub Pages reads CNAME from the published branch
    // and forgets the domain on any deploy that lacks it, so it has to be in
    // the build output, not just in the repository settings.
    eleventyConfig.addPassthroughCopy({ "src/CNAME": "CNAME" });

    /* Legacy WordPress asset paths, republished at the URL they had before the
       migration so that inbound links from press coverage, LinkedIn posts and
       old email still resolve.

       These cannot go in src/_data/redirects.yml, for two separate reasons and
       either one is fatal. First, redirect.njk builds its permalink as
       `{{ rule.from }}index.html`, which assumes `from` names a directory: a
       rule ending .pdf would be written to ...Final.pdfindex.html. Second,
       even with the permalink fixed, a redirect rule ships an HTML page, and
       GitHub Pages sets the content type from the extension. The browser would
       be handed markup labelled application/pdf and show nothing useful.
       Serving the real bytes at both paths is the only mechanism that works
       without a server, which we do not have.

       Cost is a duplicate copy of each file in the build. At 168 KB that is
       not worth a cleverer scheme.

       The 2025 Nutraceutical Focus Brochure belongs here too. It is missing
       because the only archived copy is truncated and unreadable; marketing
       are sending the original. Add the file to src/assets/docs/, add its line
       below, and repoint the href in
       src/insights/2025-05-22-nutraceutical-focus-brochure-2025.md. */
    eleventyConfig.addPassthroughCopy({
      "src/assets/docs/natural-trace-launch-press-release-2022.pdf":
        "wp-content/uploads/2022/05/Natural-Trace-launch-press-release_Final.pdf",
      /* Nothing on the site links to this one. It surfaced on 7 Sep 2026 in a
         Search Console 404 export, still being crawled two years after the
         article it belongs to, so the only people reaching it are following an
         external link or a search result. Restored at its old address for
         them; whether the 7 Apr 2024 article should carry a download link
         again is a copy decision and has not been made here. */
      "src/assets/docs/recent-regulations-traceability-2024.pdf":
        "wp-content/uploads/2024/04/Recent-Regulations-Driving-Traceability-in-Food-and-Agriculture-Sectors-.pdf",
      /* Supplied by marketing on 7 Sep 2026, which is the only way it could
         have been: the sole Internet Archive capture is truncated at exactly
         5 MiB and will not open, and the real file is 6,086,709 bytes. The
         crawler cap is the whole reason that copy was unusable. */
      "src/assets/docs/nutraceutical-focus-brochure-2025.pdf":
        "wp-content/uploads/2025/05/Natural-Trace-Nutraceutical-Focus-Brochure-2025.pdf",
    });
  }
  eleventyConfig.addWatchTarget("src/assets/");

  eleventyConfig.ignores.add("src/admin/**");
  eleventyConfig.ignores.add("src/pages/home.njk");

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data"
    },
    pathPrefix: prefix,
    templateFormats: ["njk", "md", "html"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk"
  };
};
