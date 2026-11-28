# CONTEXT.md - Amai Lyrics domain glossary

Names for the seams architecture reviews design against. Use these terms when
naming or describing the modules behind them.

## SpotifyDomContract

The single place that knows Spotify's DOM: which surfaces this extension
depends on, and every selector spelling each one answers to across the three
generations Spotify has shipped — the pre-1.3.3 `Root__*` names Spicetify's
css-map restores when it covers the build, the `data-testid` attributes and ids
Spotify emits itself, and the structural `role` /
`data-overlayscrollbars-*` hooks that are all that remains once 1.3.3 hashes a
class with no css-map entry. Lives in src/constants/SpotifyDom.ts. Callers cross
it through `primarySurface` (the newest spelling alone), `legacySurface` (the
oldest spelling alone, for a caller that falls back to the pre-1.3.3 node as its
own lookup step), `anySurface` (`:is()` for a multi-spelling surface, the bare
selector for a single-spelling one, for querySelector/matches/closest),
`allSurface` (the comma-list form — no
stylesheet can call it, since CSS is bundled as text; it exists to pin
`:is()`/comma-list equivalence in the contract test and to state the form a
hand-written rule must spell), and `surfaceChain` (a descendant chain
distributed across every generation of each surface) — never through a Spotify
class name of their own, and never by indexing `SPOTIFY_SURFACES[name][i]`
(that export exists only for the contract tests to walk; the alias order is the
module's private invariant).

`anySurface` and `allSurface` are deliberately not interchangeable. `:is()`
takes the specificity of its most specific argument, so
`:is(#Desktop_LeftSidebar_Id, .Root__nav-bar)` scores (1,0,0) for _both_ arms and
would promote the legacy `.Root__nav-bar` arm from (0,1,0) — changing the
cascade on exactly the older builds the alias exists to serve. Stylesheets
therefore take the comma list. The two forms match identically, which
tests/spotifyDomContract.test.ts pins against transcribed DOM fixtures for both
generations.

Only aliased or multi-file surfaces live here. A literal used once, in one form,
in one place stays inline (`'.playback-bar'` in PlaybarLyrics,
`'header.main-topBar-container'` in ApplyInfo) — indirection with one call site
is interface surface without leverage. The module-private lists of _which_
controls carry a native label stay in HoverTooltip's eventPolicy, which owns
that question; the seam owns only the surface each one lives on.

The stylesheets are a second half this seam does not own yet: they are bundled
as text and injected as one `<style>`, so a selector there is never evaluated by
a test. tests/spotifyDomCss.test.ts declares, per file, which spellings each
stylesheet is expected to carry — the guard for the regressions that shipped in
11408a7 (hashed layout classes), bd5479c (a replaced header alias) and 633c2e5
(a dropped height-chain root). Its reader collapses whitespace before matching,
because stylesheets wrap long selectors across lines: a raw substring check
reads a present multi-line rule as deleted, which is why the structural row arm
(`trackRowStructural`) went unpinned until the reader was fixed. One deliberate
exception to the no-hashed-class rule is documented in place:
`.AAdBM1nhG73supMfnYX7` in sweet-dynamic-bg.css, which is inert on 1.3.3 and
still load-bearing on older builds.

## PageViewSelectors

The single place that knows the extension's own page DOM: every selector that
reaches into the `#AmaiLyricsPage` subtree — the page node itself, its
fullscreen presentation (`#AmaiLyricsPage.Fullscreen`, whose `.Fullscreen`
class FullscreenMode alone writes), the content box, the NowBar panel and its
controls, the scroller's lyric content with its SimpleBar viewport, and the
loader and processing indicator. Lives in src/constants/PageViewSelectors.ts.
Callers cross it through the `PageViewSelectors` entries — never through a
hand-spelled `#AmaiLyricsPage` chain of their own;
tests/pageViewSelectors.test.ts pins that the literal appears in no other
non-test src file. The same exclusions the SpotifyDomContract makes apply
here: stylesheets are bundled as text and never see a TypeScript constant, and
vendored `src/edited_packages/` is not ours to reroute. PageView, the page's
creator, still names the id when it creates the node
(`document.getElementById('AmaiLyricsPage')`) — that is the element's birth
certificate, not a lookup. `PageRoot` is referenced from the SpotifyDomContract
rather than spelled twice, so a Spotify rename stays one edit. The DynamicBG
painters' element-scoping check
(`element.closest(PageViewSelectors.AmaiLyricsPage)`) crosses this seam for
its spelling only — the question "is this element inside the page" stays
deliberately outside PagePresence (see that section).

## PlaybackTime

The single place that knows where in the track we are: raw position, live play
state, per-surface lead times, and consumer-tracked sync. Lives in
src/utils/Gets/GetProgress.ts. Callers cross it through resolveIsPlaying,
getPositionFor (by naming its surface), requestPositionTracking,
requestPositionSync, and syncPlaybackPosition - never through its defensive
Spicetify readers, and never through the lead-time table itself: a caller asks
for a surface and never learns what that surface leads by. The default
GetProgress export has no production importer — only its own test crosses it.
IsPlaying in src/utils/Addons.ts is a legacy alias that delegates to
resolveIsPlaying.

Every anchor write advances a sync generation. A private position RPC captures
that generation before awaiting and commits only if no newer public read, seek,
progress event, or teardown has re-anchored the player in the meantime. The
memory-only error fallback obeys the same rule, so a slow RPC cannot snap every
lyrics surface backward after a newer seek.

The `onprogress` and visibility observers use named, window-recorded handlers.
A new injection replaces the previous handlers, and each teardown removes only
the handler identity it owns, so hot reload keeps exactly one observer without
letting an old disposer delete its successor's listener.

## ArtworkSurfaces

Every artwork-derived surface painted from the live track's cover art: the
sidebar canvas, the app-frame canvas, the lyrics-page canvas, and the accent
publish. Lives in src/components/DynamicBG/ArtworkSurfaces.ts. A one-shot
waiter covers the launch gap where the shell is ready before player artwork
exists. Callers cross it through mount, applyArtwork, setThemeEnabled,
refreshLyricsPage, cancelPending, and destroy - never through the individual
canvases or the app-frame singleton.

The module owns theme-mode reconciliation: the stored enable value, root
marker, library-grid marker and observer, app-frame apply/remove, and whether
the nested sidebar/page surfaces should paint. Settings records the changed
value and delegates; PageView's page-open paint crosses refreshLyricsPage.
The nested painters own only local paint mechanics and no longer infer mode
from the root marker. Static repaint is private to mount and the launch
waiter.

A coordinator lifetime generation invalidates page paints, queued app-frame
remounts, and lazy accent imports after destroy or remount. Page paints also
carry a per-paint generation, so a newer paint wins while an older adapter is
still awaiting artwork. Renderer teardown and accent publication cross the
adapter seam; injected coordinators never reach the concrete app-frame or
sidebar singleton. ArtworkColors keeps its own publish generation, so a slow
extraction cannot overwrite newer artwork or a newer preset/custom/null accent
decision.

## CrossfadeCanvas

The single owner of the two-layer artwork canvas behind all three artwork
surfaces: container find-or-create, the placeholder, the two `<img>` layers,
URL normalization, dedup, stale-handler cancellation, the load guard, the
class swap, `current-img` and the placeholder's lifetime. Lives in
src/components/DynamicBG/CrossfadeCanvas.ts. Callers cross it through one
stateless `applyCrossfade(host, url, surface)` — never through a layer id, a
class write, a `current-img` attribute or a normalized URL of their own. The
callers' host/canvas caches and host resolution stay outside it; so does the
app-frame painter's WebGL2 branch, which writes `current-img` on its own GPU
container. `normalizeCoverUrl` is exported for the app-frame painter's GL
branch, which still needs a normalized URL before handing it to the renderer.
Per-canvas load state (paint generation plus each layer's last loaded and
failed URL) lives in a WeakMap keyed by the container. There is no instance to
construct, track or tear down.

The DOM painters therefore do not cache a requested URL as if it had loaded:
only an in-flight measure→mutate handoff may dedup. An identical apply after a
failed load reaches CrossfadeCanvas again and retries. The GL painter similarly
keeps `pendingUrl` separate from `currentUrl`, promoting a URL only after its
bitmap upload succeeds.

Three surfaces cross the seam as `CrossfadeSurface` adapters: the app frame
(GL-aware `findAppBg`, `createAppBgContainer`, `ensureAppBgHostClasses`,
`requestAnimationFrame`, loaded marker), the sidebar (nested ids, plain
container, helper host class, `fastdom.mutate`, loaded marker), and the lyrics
page (nested ids, plain container, no host class, `requestAnimationFrame`,
re-randomized vars on swap). Two optional hooks (`onFirstPaint`, `onSwap`) are
where those paint habits live; they do not widen the callable interface.

Dedup is deliberately active-layer-only: a URL parked on the inactive layer
from an earlier crossfade must still be swapped back, or a fast back-skip
leaves the previous cover showing. The inactive layer is committed directly
only when it actually loaded that URL, because assigning the same `src` need
not fire a load event; a failed `src` is cleared and reloaded instead. Every
paint carries a generation token, so a commit queued behind a frame or FastDOM
callback is dropped once a newer cover has been requested. First-paint handlers
are bound before `src` is assigned, so a cached image that loads synchronously
still removes the placeholder and fires `onFirstPaint`. Coalescing is the
lyrics page's own concern and is per element (WeakMap), not module-wide.

## LyricsRenderer

The single place that paints lyrics onto the page: container lookup, clear,
row building for the Line and Static document kinds, info/credits, styling,
registry population, scroll mount, and the in-place translation update with
scroll re-anchor. Lives in src/utils/Lyrics/LyricsRenderer.ts. Callers cross it
through renderLyrics (which takes a `LyricsDocument`), updateLyricTranslations
(which takes nothing — it reads the rows it registered), and getPaintedLines
(the registered lyric rows, musical-break rows excluded). renderLyrics also
crosses LyricsFontSizes before painting, so the two font-size variables are
applied whenever a document is mounted; ApplyLyrics no longer carries that
side effect. The Static/Line row builders stay private: the two row shapes differ for real reasons (timing,
musical breaks and alignment on one side; the font-size tag on the other).
applyScrollReanchor is exported only for a test's reach — re-anchoring is a step
inside the update, and no caller crosses it.

The builders register each row through the registry's `registerRow`, so a
consumer reads one list instead of indexing by lyrics type: LineHighlight
searches the registry's timed view, which is empty for a Static document, so
nothing has to ask what kind was painted. Each registered row
pairs its `LineView` with the `.main-lyrics-text` element the updater writes
into — for both kinds.
Enhancement mutates those same line views in place, which is why the updater
needs no payload handed to it. Callers reach all of this through
`LyricsRenderer` alone: the `translationUpdater` and Static/Line Applyer
adapters that used to sit over it had no src callers and were deleted.
Container CSS vars (Global Applyer, settings font-size handlers), the
request-open clear (ui.ClearLyricsPageContainer, crossed by the fetch entry),
and click-to-seek attach (the registry's `attachClickToSeek`, reached from the
Applyer) touch the same container outside row building. The clear this seam
owns is the one renderLyrics performs while rendering — it empties the
container itself, so callers never pre-clear; closing the page empties the
same registry from outside it.

## LyricsFontSizes

The single place that turns the two font-size settings into the lyrics
container's CSS variables: `--TranslationFontSize` from the multiplier and
`--DefaultLyricsSize` from the rem value, each set when present and removed
when empty. Lives in src/utils/Lyrics/LyricsFontSizes.ts. Callers cross it
through `applyLyricsFontSizes`: `renderLyrics` applies it whenever a document
is painted, and the settings handlers re-apply it live. The container lookup
and the set-or-remove rule are implementation; callers never query the
container for font sizes. The no-lyrics path deliberately does not apply them.

## LyricsRegistry

The single place that owns the painted lyric rows and everything derived from them: the row list, the click-to-seek time map, the position-driven render loop, and the full reset. Lives in src/utils/Lyrics/registry.ts. Callers cross it through registerRow, getAllRows, getPaintedLines, getTimedLines, clear, startLoop, stopLoop, attachClickToSeek, and detachClickToSeek — never through the row array, the time map, or a PositionConsumer registration of their own. "Which row is active" is not this module's answer: that belongs to LineHighlight.

The three row writers (LyricsRenderer's line-synced and static builders, createMusicalLineMs) push a PaintedLine through registerRow. The readers (LineHighlight, AutoScroll, LyricsRenderer's translation update) cross the read methods. getTimedLines returns a cached view of the rows that carry timing, invalidated on registerRow and clear. The render loop is owned by startLoop/stopLoop: the registry registers with PositionConsumer (surface 'highlight', 50 ms), gates the tick on PagePresence and the route answer, and the tick hands the settled position and play state to LineHighlight and — at half cadence — the settled play state and route answer to AutoScroll.sync. clear() is a full reset: rows, map, loop state, the highlight's caches, and AutoScroll.reset. The click-to-seek listener is owned by attachClickToSeek(container)/detachClickToSeek(); the caller passes the container it rendered into, and the registry owns the time map that feeds the lookup. The auto-start on import is gone; app.tsx calls startLoop() explicitly.

The tick's dedup key is both position and play state. A pause or resume at an
unchanged position still reaches LineHighlight so the full blur pass can run;
only a tick unchanged in both answers is skipped.

## LineHighlight

The single owner of which painted row is active and how it looks: the row statuses, the blur window around the active row, the gradient fill, the musical-break dots, and every class write that follows from them. Lives in src/utils/Lyrics/LineHighlight.ts. Callers cross it through sync, getActiveLine, and reset — never through a row's `status`/`lastStatus`, an active index of their own, or a blur pointer.

Only the registry's tick calls `sync(position, { isPlaying })`, handing over the position and the play state it already settled, so this module never asks the player or a mutable global for either. getActiveLine returns the row the highlight marks active while its element is still in the page. reset is called by the registry's full reset alone: it drops every cached answer so a new song is painted from its first tick, and the style-write cache is deliberately left alone because it is keyed per element and dies with the rows.

The status phase and the paint phase are one call, in that order, and the paint runs every tick whatever the statuses did — a play-state flip has to repaint rows whose status did not change. Two play-state memories survive on purpose: one gates whether the blur is repainted at all, the other forces a full blur pass. They update at different points, so merging them would change the interlude and post-seek edges.

One question stays outside this seam. AutoScroll pre-highlights the row it is scrolling towards and marks it `OverridenByScroller`; the paint refuses to take `Active` off a row carrying that mark. AutoScroll is the mark's only adder but not its only writer: this module clears it when a row becomes Active, so a mark never survives onto the row the playback position has actually reached. `Active` has two writers for the same reason. Both classes are therefore read live from the element on every paint rather than from a cache, and neither is a candidate for the style-write cache's treatment. AutoScroll also searches at its own lead time (`getPositionFor('scroll')`, ahead of the highlight surface), so its target row is deliberately not this module's active row.

## AutoScroll

The single place that keeps the lyric line centered on the page: container
mount, the scroll-target decision, eased motion, and cancel. The target is its
own answer, taken at the scroll lead time, and is not LineHighlight's active
row. Lives in
src/utils/Scrolling/AutoScroll.ts. Production callers cross it through mount,
sync, reset, and destroy (the AutoScroll facade over
mountAutoScroll/syncAutoScroll/resetAutoScroll/destroyAutoScroll) - never
through the scroller or the last-line pointer the tick follows. SimpleBar
lifecycle is split: AutoScroll mounts or recalculates it on mount and clears it
on teardown, while the renderer clears before a new render and recalculates
after translation updates. The position read crosses the PlaybackTime seam;
tests inject position, lines, container, scroller, isPlaying, and onLyricsPage
overrides instead. The scroller override accepts the full
scrollIntoCenterView shape (container, element, duration, offset, axis).

## PositionConsumer

The single place that owns a position-driven render tick: the IntervalManager,
play-state self-heal, the lyrics-page gate, the position-tracking refcount, and
the finite-guarded position read. Lives in src/utils/PositionConsumer.ts. The
registry's lyrics-page loop (surface `highlight`), the playbar overlay (surface
`playbar`), and the NowBar fullscreen timeline (surface `nowbar`) cross it
through registerPositionConsumer - never through their own
IntervalManager, a resolveIsPlaying call, a History pathname check, or
requestPositionTracking. The pathname gate crosses PagePresence (isOnPageRoute),
and the highlight tick hands the settled play state and route answer to
AutoScroll.sync — AutoScroll never re-derives what the tick already settled. A consumer states
its surface, its cadence, its own enable gate, whether the position is worth
tracking while it runs, what to do with a position, and (optionally) how to
clear its DOM
when idle; the tracking policy is per-consumer but the acquire/release plumbing
lives here. The position read crosses the PlaybackTime seam (getPositionFor,
lead time included). One loop per surface, persisted on window so a hot
re-injection reuses rather than duplicates. The `scroll` surface has no own
loop: AutoScroll reads getPositionFor('scroll') inside the `highlight` tick.

The NowBar fullscreen timeline is also a PositionConsumer. Unlike lyric
surfaces, it shows the audio position without a lead time.

## PagePresence

The single place that knows whether the lyrics page is present. Lives in
src/utils/PagePresence.ts. Callers cross it through isPageOpen (the page node
is mounted), isOnPageRoute (the History pathname check), isLyricsRoute (a
pathname the caller already holds), LYRICS_PATHNAME (the navigation
destination), and setPageOpen — never through a raw `#AmaiLyricsPage` query or
a pathname check of their own. `isLyricsRoute` is the pure half of
isOnPageRoute and matches the pathname exactly; PageManager's open/destroy
decisions, Session's history walk, and ButtonManager's navigation all cross
this seam. PageView is the only production writer: it flips presence on after
the awaited mount and off after the awaited removal, which is what keeps the
invariant that isPageOpen is never true while the node is absent — in-flight
measures never see a page the DOM does not have.

PositionConsumer feeds its tick context's `onLyricsPage` from isOnPageRoute, so
consumers take the settled route answer instead of re-asking. Two questions
stay deliberately outside this seam: PageView.IsOpened (the page lifecycle,
which PageManager reads to decide a destroy) and the element-scoping check
(`element.closest('#AmaiLyricsPage')` in the DynamicBG painters) — "is this
element inside the page" is not "is the page present".

PageView.Open coalesces concurrent calls into one open promise. Destroy advances a
page generation before its first await, invalidates any pending open, and serializes
removal so a newer navigation cannot be cleared by an older teardown. PageManager
keeps its own navigation generation and only the latest route continuation may
update the active button.

## Lifecycle

The owner of one extension injection's disposable work and lifetime currency.
`disposeAll` advances the lifecycle generation before running disposers, so async
work captured under `captureGeneration` can reject post-teardown commits through
`isCurrentGeneration`. App composition captures a generation after registering the
global teardown handle and rechecks it after initialization awaits and dynamic
imports; a stale initializer cannot mount surfaces, start loops, or install
settings. SongChangeManager applies the same lifetime check after readiness
sleeps and dynamic imports, so an already-running song-change continuation cannot
fan out after dispose. Spotify readiness polling is lifecycle-owned; teardown
cancels the scheduled task and rejects the old wait rather than leaving it
pending. First-run cache invalidation is awaited before
`__amaiCoreInitialized` is latched, so a concurrent fetch cannot read the snapshot
being cleared and a failed invalidation remains retryable.

## NowBarOverlay

The track-information panel on the lyrics page: the artwork, carried as a vinyl
whose spin is the play state, the title and artists, and the page's action
buttons - the container its own close and fullscreen controls dock into. Lives
in src/components/NowBar/NowBar.ts. Production callers cross it through
Session_OpenNowBar, OpenNowBar, UpdateNowBar, InvalidateNowBar,
Session_NowBar_SetSide, and DeregisterNowBarBtn. The mounted panel owns its
resource lifetime, while a fresh page uses Session_OpenNowBar to clear the
teardown latch before opening. Fullscreen swaps the plain title and artists for
fuller artist and album blocks, and adds playback controls and a seekable
timeline; exiting fullscreen retains the normal panel.
Opening an already-open panel does not create a second lifetime. Closing or
removing the page cancels its pending display updates and releases its
resources. Playback commands may appear immediately, but player observations
remain authoritative.

## LyricsDocument

The single shape the lyrics pipeline carries once it leaves ingest: the track's
lyrics as one ordered list of lines plus the display metadata that travels with
them (type, raw line text, info/credits, styles). Built in
src/utils/Lyrics/processing.ts (`buildDocument`), which is also where a
'Syllable' response is normalized to line-synced lines. Every stage downstream
of it — cache, snapshot, publish, render, translate — crosses this shape and
never the wire payload's `Type`/`Content`/`Lines` form. That form stops at
ingest: `api.ts` validates it, then `buildDocument` is the only downstream
reader and normalizer. Callers cross it through `processAndEnhanceLyrics`, the
pipeline's `enhancePreparedLyrics`, the cache's
`cacheLyrics`/`getLyricsFromCache`, the snapshot's
`writeSnapshot`/`readSnapshot`, `publishInitialLyrics`/`publishEnhancedLyrics`,
`renderLyrics`, and the enhancement's `enhanceLyrics`.

Each line is a `LineView`: `text`, `translation?`, `raw?`, `start?`, `end?`,
`oppositeAligned?`. Times are seconds, matching the wire unit. A line carries no
discriminant: the document states the kind, `start`/`end` are present on the
line-synced rows, and that per-line presence is what a reader that needs timing
filters on. `raw` is the line as prepared, captured before enhancement and
phonetics overwrite `text`;
it is what decides whether a translation adds information the line does not
already carry. Enhancement mutates the document's line objects in place — they
are the objects the renderer registered, so the update path picks the result up
without anything being handed across, and nothing may clone the document on the
way to enhancement.

`enhancementStatus` is `pending` on a freshly prepared document and `complete`
once EnhancementPolicy settles for the current settings. `enhancementConfigRevision`
identifies the configuration that completion belongs to. A missing status or
revision is a legacy or unknown document and is enhanced once; completion from
an older revision is re-enhanced even if an invalidated write repopulates cache.

`LYRICS_DOCUMENT_VERSION` stamps the stored form (cache and snapshot).
`toDocument` is the single decode point: a value written by an older version
decodes to null, so a stale cache or snapshot entry reads as a miss and
re-fetches instead of rendering blank.

The pipeline's other outcome — the typed `NO_LYRICS` sentinel — lives in the
same module and travels the same roads. `id` presence is the persistence rule:
a sentinel carrying the track id is the API's verdict, and `publishNoLyrics`
keeps it in the snapshot so re-visits don't re-fetch; an id-less sentinel is an
ephemeral failure — the page transitions run, nothing is persisted, and a
transient outage never reads as "this track has no lyrics".

## LyricsPipeline

The single place that turns a track change into painted lyrics: request
currency, cache and storage reads, lyrics API fetch, enhancement, publication,
and apply. Lives in src/utils/Lyrics/fetchLyrics.ts (composition) with
publish.ts owning currency and publication. `publish` is a true leaf: it
imports only snapshot, trackId, the event bus, and type-only shapes, never
ui or LyricsRenderer, so page-visible effects are not inside publication.
Callers cross it through
loadAndApplyLyrics, refreshLyrics, and invalidateLyrics - never through cache,
api, processing, publish, ui, or the Global Applyer directly.
SongChangeManager is a thin caller that fans out to this seam plus artwork,
buttons and the page's track metadata.

- Every result — snapshot hit, cache hit, joined fetch, fresh fetch — crosses
  `applyLoadedLyrics` once (fetchLyrics.ts): it publishes and runs the
  page-visible transitions, then returns the outcome. Loader teardown
  (`HideLoaderContainer`) is a page-visible effect run by `applyLoadedLyrics`
  after `publishInitialLyrics` succeeds; the in-place translation update
  (`updateLyricTranslations`) is run by `processing` before
  `publishEnhancedLyrics`, preserving update -> snapshot -> bus order. A positive result that is
  not enhancement-complete also starts enhancement behind the same request;
  the processing indicator is shown for that request and hidden only by the
  latest token. Fresh processing only prepares and caches, so joined requests
  no longer repeat a special enhancement path. The producers stay pure: api,
  cache, and snapshot return typed outcomes and never touch the page — api.ts
  validates the wire response and hands back a document or the typed sentinel,
  importing neither `ui` nor any DOM path. A negative's transitions run only for
  the request that still belongs to the current player track
  (isCurrentLyricsRequest), so an id-less failure for track A cannot clear track
  B after the player has moved on. A joined fetch still runs them once, not once
  per waiter.
- A request clears the rendered container and resets LyricsRegistry in the same
  turn, before its first read or fetch. The highlight tick therefore never keeps
  painting rows that the container clear detached. `flush` bypasses both the
  snapshot and disk-cache reads as well as in-flight dedupe; a freshness request
  cannot be answered by durable state or a predecessor.
- `invalidateLyrics({ all | trackId }, { reload })` is the invalidation entry:
  config changes (translation language, romaji, translations off, API key) and
  first startup say what is stale and whether to reload; eviction and
  snapshot-clearing stay inside. It opens a new request token synchronously and
  advances the enhancement configuration revision before awaiting cache
  destruction, so an older in-flight producer cannot repopulate the cache or
  publish after invalidation begins. Handlers must write the new setting to
  storage before calling it with reload, so the re-fetch sees the new value. The
  reload re-fetches with `flush`. The default `fetchLyrics` export is internal to
  the composition (only loadAndApplyLyrics calls it) and the `{ trackId }` branch
  currently has no callers (all use `{ all: true }`).
- `publishNoLyrics(token, id)` in publish.ts is the negative result's
  publication: it persists the typed sentinel through LyricsSnapshot and
  fires the same snapshot-updated notification (`SNAPSHOT_UPDATED_EVENT`) as
  the positive path; the playbar overlay re-reads through LyricsSnapshot, so
  it clears instead of freezing on the previous track's line. ui.noLyricsMessage owns the
  page-visible transitions, and with them the registry reset: it empties the
  container first, which detaches the painted rows without telling the
  registry, then resets it, so the highlight tick is never left writing
  statuses into elements that are no longer in the page.

## LyricsSnapshot

The single owner of the published-lyrics snapshot (the
`StorageKeys.CURRENT_LYRICS_DATA` key): its serialized format, the document
version stamp, the legacy plain-string `NO_LYRICS:<id>` form, the sentinel
rule, the track gate, and the seconds→ms scaling. Lives in
src/utils/Lyrics/snapshot.ts. Callers cross it through writeSnapshot (the only
writer of a payload, used behind publish's currency check; returns the
serialized payload for the publisher to carry on the bus),
clearSnapshot (the refresh/invalidate clear — it notifies on its own, because
its callers are not publishers), readSnapshot (the track-gated typed view the
pipeline reads), publishedTimedLines (the ms-scaled view the playbar overlay
ticks through), isPublishedNoLyrics (the ungated boolean
the fullscreen exit checks), and invalidateSnapshotCache (what the playbar
listener calls when the notification fires) - never through the raw storage
key. The stored payload is the `LyricsDocument` stamped with
`LYRICS_DOCUMENT_VERSION`, so decoding a stored value back into a document is
`toDocument`'s job alone; an entry from an older version is a miss rather than
a decode. The parse memo reads storage on every read and skips re-parsing only
while the stored string is unchanged, so an unseen write self-heals on the
next read. `SNAPSHOT_UPDATED_EVENT` is a pure "the snapshot changed"
notification; snapshot exports the constant, and publish and the playbar
listener cross it instead of spelling the wire name.

## EnhancementPolicy

The single place that turns prepared lyrics into enhanced lyrics: backend
selection, fallback order, prompt construction, mutation, and the user-visible
error message. Lives in src/utils/Lyrics/ai/index.ts, and sits behind the
LyricsPipeline seam. Callers cross it through `enhanceLyrics` - never through
the Gemini/Amai providers directly, which nothing outside this module imports.
The four provider slots it fans out to are overridable per slot, so a test
substitutes fakes for live backends while still exercising selection and the
fallback order. Provider phases resolve into temporary results; the shared
document is mutated only after both settle and the request is still current,
so a stale phonetic response cannot alter lines a newer request is rendering.

## EnhancementConfig

The single owner of the persisted revision that identifies which enhancement
settings a completed document belongs to. Lives in
src/utils/Lyrics/enhancementConfig.ts. Callers cross it through
getEnhancementConfigRevision, bumpEnhancementConfigRevision, and
isEnhancementComplete. Invalidation and refresh advance the revision before
asynchronous storage work; completion is accepted only for the current
revision. The revision stores no API key or other setting value.

## HoverTooltip

The single place that replaces Spotify's native hover and focus labels with
Amai's lightweight labels while preserving navigation, activation, and
third-party tooltip ownership. Lives in src/utils/hoverTooltip/, crossed
through `installHoverTooltips` — the app's start-up is the only production
caller, while tests import the seam directly to inject adapters and own
teardown. It owns trigger recognition, label reconstruction, dwell, one-bubble
ownership, and teardown behind one seam.
Suppression works by answering the native hover and focus events before
Spotify does, so hiding the native label and painting the replacement are one
decision, not two coordinated ones — no caller suppresses or replaces on its
own. "Third-party" means a bubble someone registered directly rather than
through this seam, including this extension's own plainly-labeled buttons: those
are left standing, and the seam recognizes them instead of taking them over.

The Tippy adapter module behind it (src/utils/hoverTooltip/tippy.ts) also owns
the shared recipe for those plainly-labeled bubbles: `AMAI_BUBBLE_PROPS` (the
theme, animation, and arrow every Amai bubble uses), `AMAI_BUBBLE_SHOW_DELAY_MS`
(the dwell the presenter matches), and `createAmaiBubble(adapter, element,
content, placement)`. The page controls, the playbar button, and the presenter
take the appearance from there; HoverTooltip's trigger policy stays behind
`installHoverTooltips`, and tests inject a fake adapter into the factory.

## FullscreenMode

Whether the lyrics page is presented fullscreen. Lives in
src/components/Utils/Fullscreen.ts, which is also the only writer of the
`.Fullscreen` class on `#AmaiLyricsPage` — the class is the mode, and it is
deliberately not derived from `document.fullscreenElement`, because a refused
`requestFullscreen()` keeps the same presentation (see AppBackground's host
resolution). Callers cross it through `isPageFullscreen()` (synchronous, for
render and teardown paths), `subscribe(cb)` (transition-only notifications),
and the `enter`/`leave`/`toggle` requests — never by reading a flag, writing the
class, or querying `document.fullscreenElement` themselves. The module owns the
document listeners that notice the browser leaving fullscreen behind it, and
`leave()` clears the mode and notifies even when the page node is already gone,
so no reader can be left seeing a mode that is no longer presented.

## BoundedCache

The single place that knows how a disk cache stays bounded: expiry stamping
on write and TTL-on-read, recency-of-write key order with cap eviction,
hot-reload persistence of that order on window, corrupt-entry-as-miss, and
destroy.
Lives in src/utils/BoundedCache.ts. Callers cross it through
`createBoundedCache` (cache name, max entries, TTL, window namespace) and the
returned `get`/`set`/`remove`/`destroy` — never through a SpikyCache instance,
a key-order array, or an expiry field of their own. Each value is wrapped in
the module's own envelope; a value written in any other shape reads as a miss
and is evicted, so a format change never needs a dual-read branch. TTL-on-read
lives here because the Cache API `match` path does not honor SpikyCache's
`max-age` header.

Two adapters sit at the seam, and value encoding stays with them: the lyrics
disk cache (src/utils/Lyrics/cache.ts) keeps the document version stamp and
the NO_LYRICS sentinel rule; SpicyFetch (src/utils/API/SpicyFetch.ts) keeps
md5 keys, pako compression, and the inflate size guards. Bounding and expiry
never leave this module.

The lyrics adapter serializes writes per track and tags them with the opaque
pipeline request token. An older request cannot overwrite a newer document;
single-track eviction waits for that track's queued writes, and cache destroy
waits for every queued write before clearing the store. The request-token map and
write queues are window-persisted so a hot reload cannot introduce a second,
unordered writer.

## StorageKeys

The single registry of the storage key suffixes the product writes: settings,
the enhancement configuration revision, the published lyrics snapshot, and the
NowBar's open/side state. Lives in
src/utils/storageKeys.ts. The storage adapter (src/utils/storage.ts) owns the
`AmaiLyrics-` prefix and the legacy `SpicyLyrics-` fallback; the registry owns
the suffix vocabulary. SettingsValues maps each setting to its key,
LyricsSnapshot uses `CURRENT_LYRICS_DATA`, and NowBarOverlay uses
`IS_NOW_BAR_OPEN` / `NOW_BAR_SIDE`. Those two keep their original casing
because a rename would orphan stored user state. New keys join the table here,
never as call-site literals.

## SettingsValues

The single place that knows how a user setting is stored and what it means when
unset: which StorageKeys entry it uses, the encoding, and the default. Lives in
src/utils/settingsValues.ts. Callers cross it through `get` and `set` with the
setting's name — never through `storage.get` plus a comparison, which let two
readers of one key disagree about what unset means.

The values are written by the settings UI (src/utils/settings.ts), which also
seeds each vendored field from the same `get`, so the panel cannot show a
different value than the engine reads — the API key is the one field it seeds
empty rather than from the stored value. The vendored field store in
spcr-settings is that UI's own persistence and stays behind the wiring; this
seam owns only what the product reads. A boolean decodes to its default when the
stored value is neither `'true'` nor `'false'`, so a corrupted entry cannot
invent an encoding — but the default is per setting, and playbar lyrics
defaults to on, so a corrupted entry there reads as on. The two theme presets
decode through ThemeOptions, so an unrecognised stored value reads as
`normal` and ThemeSettings never re-validates. A text setting has no such
rule: whatever is stored is what the reader gets.

## ThemeOptions

The vocabulary of the Amai Theme presets: the intensity and motion values,
their user-facing labels, their defaults, and the guards that recognise each
value. Lives in src/utils/themeOptions.ts. SettingsValues decodes both stored
presets through it, ThemeSettings keys its numeric preset tables by its types,
and the settings UI builds its dropdowns from its tables. The numeric presets
stay in ThemeSettings; this module owns only the vocabulary.

## ThemeSettings

The owner of what the Amai Theme appearance settings mean on screen: the
background intensity and background motion presets, their scale factors, and
the DOM they publish. Lives in src/utils/ThemeSettings.ts. The option
vocabulary and types live in ThemeOptions; this module keys its preset tables
off them and reads already-validated values. Callers cross it through
`applyThemeSettings` (idempotent — startup and every settings handler
re-runs it) and, for the WebGL2 canvas, `getGlIntensity` and
`getGlMotionSpeed`.

It deliberately knows no per-surface numbers: sweet-dynamic-bg.css keeps its
hand-tuned values and wraps each in `calc(value * var(--amai-bg-*-scale, 1))`,
so one preset reaches the sidebar, lyrics-page and app-frame canvases at once.
The CSS animation freeze for motion Off rides the `amai-bg-motion-off` class
(constant in identity.ts, like the other background markers); the GL canvas
ignores that class and freezes through `AppBackground`'s forwarders
(`applyIntensitySetting` / `applyMotionSetting` on the shared singleton)
instead. The "Amai - Theme" settings section leads the settings UI and hosts
the "Enable Amai Theme" toggle itself; its four option rows render only while
that toggle is on (per-field visibility in the vendored renderer, seeded from
the stored value and flipped live by the toggle handler in settings.ts).
Accent pinning is not part of this seam — ArtworkColors owns publishing and
checks the `accentColorMode` / `customAccentColor` settings inside
`publishArtworkAccents` before its per-artwork dedup guard.
