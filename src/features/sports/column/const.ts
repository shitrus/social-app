/*
 * Layout constants for the Sports feed column: a second feed column on wide
 * desktop web, between the center column and the right sidebar. No imports,
 * so shell and Layout files can use it without import cycles.
 *
 * The desktop shell centers everything on the window: the center column is
 * centered in the page flow, and the left nav, right nav and center borders
 * are `position: fixed` at `left: 50%`. To make room, the column sets two CSS
 * variables on <html> while it's showing, and those fixed pieces read them:
 *
 * - SHIFT_VAR: how far the whole layout moves left, so the four columns stay
 *   centered together. The page flow moves with it via padding-right on the
 *   app's #root element.
 * - PUSH_VAR: how far the right nav moves right, past the sports column.
 *
 * With the variables unset (column hidden, or native) everything falls back
 * to 0px, which is the stock layout.
 */

/** Same width as the center column (Cyrus 2026-12-01: the two feed panels match). */
export const SPORTS_COLUMN_WIDTH = 600
/**
 * Left nav (280) + center column (602 with borders) + sports column (601) +
 * right nav (280): about 1763px, plus a little air. The two sidebars are the same width.
 */
export const SPORTS_COLUMN_MIN_WINDOW_WIDTH = 1780
/** Half of (sports column + right nav - left nav), to keep it all centered. */
export const SPORTS_COLUMN_SHIFT = 300

export const SHIFT_VAR = '--sports-column-shift'
export const PUSH_VAR = '--sports-column-push'

/** `left` for fixed pieces that sit on the center line (left nav, borders). */
export const SHIFTED_CENTER = `calc(50% - var(${SHIFT_VAR}, 0px))`
/** `left` for the right nav: the center line plus the sports column. */
export const SHIFTED_RIGHT =
  `calc(50% - var(${SHIFT_VAR}, 0px) + ` + `var(${PUSH_VAR}, 0px))`
/** The center line as a calc() term, for offsets written against 50vw. */
export const SHIFTED_50VW = `(50vw - var(${SHIFT_VAR}, 0px))`

/** Sets or clears the layout variables. Web only; a no-op elsewhere. */
export function applySportsColumnLayout(on: boolean) {
  if (typeof document === 'undefined' || !document.documentElement) return
  const root = document.documentElement
  // the app's mount point; its page flow (center column, headers) centers in
  // what's left after the padding. border-box keeps it from growing wider
  // than the window.
  const app = document.getElementById('root')
  if (on) {
    root.style.setProperty(SHIFT_VAR, `${SPORTS_COLUMN_SHIFT}px`)
    root.style.setProperty(PUSH_VAR, `${SPORTS_COLUMN_WIDTH + 1}px`)
    if (app) {
      app.style.boxSizing = 'border-box'
      app.style.paddingRight = `${SPORTS_COLUMN_SHIFT * 2}px`
    }
  } else {
    root.style.removeProperty(SHIFT_VAR)
    root.style.removeProperty(PUSH_VAR)
    if (app) {
      app.style.boxSizing = ''
      app.style.paddingRight = ''
    }
  }
}
