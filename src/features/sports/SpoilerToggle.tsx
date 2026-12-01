import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useLabelerSubscriptionMutation} from '#/state/queries/labeler'
import {
  usePreferencesQuery,
  useSetContentLabelMutation,
} from '#/state/queries/preferences'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import * as Toggle from '#/components/forms/Toggle'
import {Text} from '#/components/Typography'
import {SPOILER_LABELER_DID} from './spoilerLabels'

const LABEL = 'score-spoiler'

/**
 * One-tap spoiler mode. It is Bluesky's own moderation setting for our
 * labeler's "Score spoiler" label (warn = on, ignore = off), so it stays in
 * sync with Settings > Moderation and the official app. Turning it on
 * subscribes to @spoilers.professorbutts.com first if needed.
 */
export function SpoilerToggle() {
  const t = useTheme()
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const {data: preferences} = usePreferencesQuery()
  const subscribe = useLabelerSubscriptionMutation()
  const setLabel = useSetContentLabelMutation()
  if (!hasSession || !preferences) return null

  const labeler = preferences.moderationPrefs.labelers.find(
    x => x.did === SPOILER_LABELER_DID,
  )
  const saved = !!labeler && (labeler.labels[LABEL] ?? 'warn') !== 'ignore'
  const busy = subscribe.isPending || setLabel.isPending
  // show the switch where it is heading while the change saves
  const on =
    busy && setLabel.variables
      ? setLabel.variables.visibility !== 'ignore'
      : saved

  const onChange = async (value: boolean) => {
    try {
      if (value && !labeler) {
        await subscribe.mutateAsync({did: SPOILER_LABELER_DID, subscribe: true})
      }
      await setLabel.mutateAsync({
        label: LABEL,
        visibility: value ? 'warn' : 'ignore',
        labelerDid: SPOILER_LABELER_DID,
      })
    } catch {
      // the switch falls back to the saved setting
    }
  }

  return (
    <Toggle.Item
      type="checkbox"
      name="sportsSpoilerMode"
      label={l`Spoiler mode`}
      value={on}
      disabled={busy}
      onChange={value => void onChange(value)}>
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.gap_md,
          a.w_full,
          a.p_md,
          a.rounded_md,
          t.atoms.bg_contrast_25,
        ]}>
        <View style={[a.flex_1, a.gap_2xs]}>
          <Text style={[a.text_md, a.font_semi_bold]}>
            <Trans>Spoiler mode</Trans>
          </Text>
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {on ? (
              <Trans>Posts with scores are covered until you tap.</Trans>
            ) : (
              <Trans>Scores show normally.</Trans>
            )}
          </Text>
        </View>
        <Toggle.Platform />
      </View>
    </Toggle.Item>
  )
}
