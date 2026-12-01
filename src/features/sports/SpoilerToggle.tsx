import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useLabelerSubscriptionMutation} from '#/state/queries/labeler'
import {
  usePreferencesQuery,
  useSetContentLabelMutation,
} from '#/state/queries/preferences'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import * as SegmentedControl from '#/components/forms/SegmentedControl'
import {Text} from '#/components/Typography'
import {SPOILER_LABELER_DID} from './spoilerLabels'
import {useSaveSpoilerSettings} from './spoilers'
import {type SpoilerMode, useSpoilerSettings} from './state'

const LABEL = 'score-spoiler'

/**
 * Spoiler mode: off / my teams / all games (Cyrus 2026-12-01). The mode lives in the account's
 * com.professorbutts.sports.spoilers record; this app covers posts per game from it. Bluesky's own setting
 * for the labeler's "any league" label follows along (off = show, else warn), so other apps roughly agree.
 */
export function SpoilerToggle() {
  const t = useTheme()
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const {data: preferences} = usePreferencesQuery()
  const subscribe = useLabelerSubscriptionMutation()
  const setLabel = useSetContentLabelMutation()
  const settings = useSpoilerSettings()
  const save = useSaveSpoilerSettings()
  if (!hasSession || !preferences) return null

  const labeler = preferences.moderationPrefs.labelers.find(
    x => x.did === SPOILER_LABELER_DID,
  )
  const active = !!labeler && (labeler.labels[LABEL] ?? 'warn') !== 'ignore'
  const mode: SpoilerMode = active ? settings.mode : 'off'
  const busy = subscribe.isPending || setLabel.isPending

  const onChange = async (next: SpoilerMode) => {
    try {
      if (next !== 'off' && !labeler) {
        await subscribe.mutateAsync({did: SPOILER_LABELER_DID, subscribe: true})
      }
      if ((next === 'off') !== !active) {
        await setLabel.mutateAsync({
          label: LABEL,
          visibility: next === 'off' ? 'ignore' : 'warn',
          labelerDid: SPOILER_LABELER_DID,
        })
      }
      if (next !== 'off') await save({...settings, mode: next})
    } catch {
      // the control falls back to the saved setting
    }
  }

  return (
    <View
      style={[
        a.gap_sm,
        a.w_full,
        a.p_md,
        a.rounded_md,
        t.atoms.bg_contrast_25,
      ]}>
      <View style={[a.gap_2xs]}>
        <Text style={[a.text_md, a.font_semi_bold]}>{l`Spoiler mode`}</Text>
        <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
          {mode === 'off'
            ? l`Scores show normally.`
            : mode === 'myTeams'
              ? l`Posts with scores from your teams' games are covered until you tap.`
              : l`Posts with scores from any game are covered until you tap.`}
        </Text>
      </View>
      <SegmentedControl.Root
        label={l`Spoiler mode`}
        type="radio"
        size="small"
        value={mode}
        onChange={v => {
          if (!busy) void onChange(v)
        }}>
        <SegmentedControl.Item value="off" label={l`Off`}>
          <SegmentedControl.ItemText>{l`Off`}</SegmentedControl.ItemText>
        </SegmentedControl.Item>
        <SegmentedControl.Item value="myTeams" label={l`My teams`}>
          <SegmentedControl.ItemText>{l`My teams`}</SegmentedControl.ItemText>
        </SegmentedControl.Item>
        <SegmentedControl.Item value="all" label={l`All games`}>
          <SegmentedControl.ItemText>{l`All games`}</SegmentedControl.ItemText>
        </SegmentedControl.Item>
      </SegmentedControl.Root>
      {mode !== 'off' && (
        <Text style={[a.text_xs, t.atoms.text_contrast_low]}>
          {l`Tap the eye on any game below to cover or show just that game.`}
        </Text>
      )}
    </View>
  )
}
