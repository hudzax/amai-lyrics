/**
 * Single owner of lyrics-request currency and snapshot publication.
 *
 * The fetch pipeline used to guard staleness in three places (an `isCurrent`
 * flag threaded through api/processing, a `latestUri` field in
 * SongChangeManager, and track-id re-checks in the applyer) and performed the
 * same display epilogue twice (cache path vs enhancement path — the cache path
 * even forgot the `lyrics:data-updated` evoke, leaving the playbar overlay
 * stale after cache hits). Every publication now flows through this module
 * behind a request token: stale requests resolve their data but never touch
 * the page, storage, or the event bus.
 *
 * Currency state is window-persisted so a hot-reload orphan (a fetch started
 * by the previous injection) can never publish over the new instance.
 *
 * Track-id parsing lives in the leaf `trackId` module (zero imports, no
 * cycle): callers import `parseTrackId` / `liveTrackId` from there directly.
 *
 * NOTE on imports: this module is a true leaf. It does not import
 * fetchLyrics, api, processing, ui, or LyricsRenderer — it shares nothing but
 * the `snapshot` leaf (LyricsSnapshot), `trackId`, the event bus, and type-only
 * shapes, so the pipeline keeps a single direction
 * (fetchLyrics -> api -> processing -> publish). Page-visible effects
 * (loader teardown, in-place translation update) are run by callers, not here:
 * `HideLoaderContainer` crosses `applyLoadedLyrics`, `updateLyricTranslations`
 * crosses `processing`, so `publish` stays pure currency + snapshot + bus.
 * This module owns currency, the snapshot write, and the bus notification.
 */

import Event from '../EventManager';
import { writeSnapshot, SNAPSHOT_UPDATED_EVENT } from './snapshot';
import { liveTrackId } from './trackId';
import type { LyricsDocument } from './conversion';
import type { NoLyricsResult } from './conversion';

/** Opaque handle for one lyrics request (fetch or refresh). */
export type LyricsRequestToken = number;

// SAFETY: window augmentation for hot-reload persistence; __amaiLyricsRequest is our isolated namespace
const windowRef = window as unknown as {
  __amaiLyricsRequest?: { token: LyricsRequestToken; uri: string };
};
const sharedRequest = (windowRef.__amaiLyricsRequest ??= { token: 0, uri: '' });

/** Live track URI straight from the player — the ground truth for currency. */
export function liveLyricsUri(): string | null {
  try {
    const uri = Spicetify?.Player?.data?.item?.uri;
    return typeof uri === 'string' && uri.includes(':') ? uri : null;
  } catch {
    return null;
  }
}

/**
 * Opens a lyrics request for `uri` and marks every earlier request stale.
 * Call once per user-visible load (song change, page open, refresh, retry).
 */
export function beginLyricsRequest(uri: string): LyricsRequestToken {
  sharedRequest.token += 1;
  sharedRequest.uri = uri;
  return sharedRequest.token;
}

/**
 * True while `token` is still the latest request AND the player hasn't moved
 * to a different track without opening a new request (e.g. podcast with no
 * lyrics). Async continuations check this before publishing anything.
 */
export function isCurrentLyricsRequest(token: LyricsRequestToken): boolean {
  if (sharedRequest.token !== token) return false;
  return liveLyricsUri() === sharedRequest.uri;
}

/**
 * True while no newer request has been opened, ignoring player movement.
 *
 * Deliberately narrower than isCurrentLyricsRequest: the pipeline's render
 * guard must yield only to a *newer request*, which now owns the page. A
 * mid-flight track change is what the pipeline's single retry exists for, and
 * swallowing that case here would drop the retry.
 */
export function isLatestLyricsRequest(token: LyricsRequestToken | null): boolean {
  return token !== null && sharedRequest.token === token;
}

/**
 * Publishes the negative result: persists the typed NO_LYRICS sentinel and
 * fires the same bus notification as the positive path. Without this, the
 * playbar overlay kept rendering the previous track's line after a track with
 * no lyrics — it syncs off the bus event, not the snapshot. Returns false
 * without touching anything when the request went stale.
 */
export function publishNoLyrics(token: LyricsRequestToken, trackId: string): boolean {
  if (!isCurrentLyricsRequest(token)) return false;
  const sentinel: NoLyricsResult = { status: 'NO_LYRICS', id: trackId };
  const serialized = writeSnapshot(sentinel);
  Event.evoke(SNAPSHOT_UPDATED_EVENT, serialized);
  return true;
}

/**
 * Publishes freshly loaded lyrics (cache, storage, or first API paint):
 * domain state, persisted snapshot, bus notification. Loader teardown is not
 * publication's business — the caller runs `HideLoaderContainer` after this
 * returns. The paint's container clear is not publication's business either —
 * renderLyrics empties the container as its own first act. Returns false
 * without touching anything when the request went stale.
 */
export function publishInitialLyrics(token: LyricsRequestToken, document: LyricsDocument): boolean {
  if (!isCurrentLyricsRequest(token)) return false;
  const serialized = writeSnapshot(document);
  Event.evoke(SNAPSHOT_UPDATED_EVENT, serialized);
  return true;
}

/**
 * Publishes the async AI enhancement (phonetics + translations) snapshot +
 * bus notification. The in-place DOM update (`updateLyricTranslations`) is not
 * publication's business — the caller runs it first, preserving order, and
 * enhancement mutated those same line objects the renderer already painted.
 * Returns false without touching anything when the request went stale.
 */
export function publishEnhancedLyrics(
  token: LyricsRequestToken,
  trackId: string,
  document: LyricsDocument,
): boolean {
  if (!isCurrentLyricsRequest(token)) return false;
  if (liveTrackId() !== trackId) return false;
  const serialized = writeSnapshot(document);
  Event.evoke(SNAPSHOT_UPDATED_EVENT, serialized);
  return true;
}
