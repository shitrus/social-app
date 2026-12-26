/*
 * The spoiler cover on screens that don't use the rule for lists. Home and
 * profiles cover a labeled post by it (`contentList`); Search, Saved and others
 * use the one for a post somebody opened (`contentView`), which only puts a tag
 * on it. This is about our labeler alone, everybody else's labels stay with the
 * screen's own rule.
 */

import {
  type ModerationCause,
  type ModerationDecision,
  type ModerationUI,
} from '@bsky/sdk/moderation'

import {SPOILER_LABELER_DID} from './spoilerLabels'

const isOurs = (cause: ModerationCause) =>
  cause.type === 'label' && cause.label.src === SPOILER_LABELER_DID

/** Our cover for a post and nothing else, if a list would show it with one. */
export function getSpoilerCover(
  decision: ModerationDecision,
): ModerationUI | undefined {
  const ui = decision.ui('contentList')
  ui.blurs = ui.blurs.filter(isOurs)
  // What can't be shown anyway stays with the rule that says so
  if (!ui.blurs.length || ui.noOverride) return
  ui.filters = []
  ui.alerts = []
  ui.informs = []
  return ui
}

/** The rule for an opened post, with our cover on top. */
export function contentViewWithSpoilerCover(decision: ModerationDecision) {
  const ui = decision.ui('contentView')
  const cover = getSpoilerCover(decision)
  if (cover) {
    ui.blurs.push(...cover.blurs)
    // Covered, it doesn't need the tag as well
    ui.alerts = ui.alerts.filter(c => !isOurs(c))
    ui.informs = ui.informs.filter(c => !isOurs(c))
  }
  return ui
}
