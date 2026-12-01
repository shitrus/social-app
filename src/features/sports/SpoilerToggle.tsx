import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useLabelerSubscriptionMutation} from '#/state/queries/labeler'
import {
  usePreferencesQuery,
  useSetContentLabelMutation,
} from '#/state/queries/preferences'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as SegmentedControl from '#/components/forms/SegmentedControl'
import {
  Eye_Stroke2_Corner0_Rounded as EyeIcon,
  EyeSlash_Stroke2_Corner0_Rounded as EyeSlashIcon,
} from '#/components/icons/Eye'
import * as Menu from '#/components/Menu'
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
/** Spoiler mode state and the one way to change it, shared by the Sports panel switch and the column's menu. */
export function useSpoilerMode() {
  const {hasSession} = useSession()
  const {data: preferences} = usePreferencesQuery()
  const subscribe = useLabelerSubscriptionMutation()
  const setLabel = useSetContentLabelMutation()
  const settings = useSpoilerSettings()
  const save = useSaveSpoilerSettings()
  const labeler = preferences?.moderationPrefs.labelers.find(
    x => x.did === SPOILER_LABELER_DID,
  )
  const active = !!labeler && (labeler.labels[LABEL] ?? 'warn') !== 'ignore'
  const mode: SpoilerMode = active ? settings.mode : 'off'
  const busy = subscribe.isPending || setLabel.isPending
  const setMode = async (next: SpoilerMode) => {
    if (busy) return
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
      // the controls fall back to the saved setting
    }
  }
  return {available: hasSession && !!preferences, mode, busy, setMode}
}

/**
 * Spoiler mode: off / my teams / all games (Cyrus 2026-12-01). The mode lives in the account's
 * com.professorbutts.sports.spoilers record; this app covers posts per game from it. Bluesky's own setting
 * for the labeler's "any league" label follows along (off = show, else warn), so other apps roughly agree.
 */
export function SpoilerToggle() {
  const t = useTheme()
  const {t: l} = useLingui()
  const {available, mode, setMode} = useSpoilerMode()
  if (!available) return null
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
        onChange={v => void setMode(v)}>
        <SegmentedControl.Item value="off" label={l`Off`}>
          <SegmentedControl.ItemText numberOfLines={1} style={[a.text_sm]}>
            {l`Off`}
          </SegmentedControl.ItemText>
        </SegmentedControl.Item>
        <SegmentedControl.Item value="myTeams" label={l`My teams`}>
          <SegmentedControl.ItemText numberOfLines={1} style={[a.text_sm]}>
            {l`My teams`}
          </SegmentedControl.ItemText>
        </SegmentedControl.Item>
        <SegmentedControl.Item value="all" label={l`All games`}>
          <SegmentedControl.ItemText numberOfLines={1} style={[a.text_sm]}>
            {l`All`}
          </SegmentedControl.ItemText>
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

/** Compact spoiler mode row for the Sports panel: title, one line of what it does, and the mode menu. */
export function SpoilerRow() {
  const t = useTheme()
  const {t: l} = useLingui()
  const {available, mode} = useSpoilerMode()
  if (!available) return null
  return (
    <View style={[a.flex_row, a.align_center, a.gap_sm]}>
      <View style={[a.flex_1, a.gap_2xs]}>
        <Text style={[a.text_sm, a.font_semi_bold]}>{l`Spoiler mode`}</Text>
        <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
          {mode === 'off'
            ? l`Scores show normally.`
            : mode === 'myTeams'
              ? l`Your teams' scores are covered until you tap.`
              : l`All scores are covered until you tap.`}
        </Text>
      </View>
      <SpoilerModeMenu withLabel />
    </View>
  )
}

/** The same choice as a small eye button with a menu, for the Sports column header (withLabel: shows the mode). */
export function SpoilerModeMenu({withLabel = false}: {withLabel?: boolean}) {
  const {t: l} = useLingui()
  const {available, mode, setMode} = useSpoilerMode()
  if (!available) return null
  const names: Record<SpoilerMode, string> = {
    off: l`Off`,
    myTeams: l`My teams`,
    all: l`All games`,
  }
  return (
    <Menu.Root>
      <Menu.Trigger
        label={l`Spoiler mode: ${names[mode]}`}
        hint={l`Choose which games' scores are covered`}>
        {({props}) => (
          <Button
            {...props}
            label={props.accessibilityLabel}
            size={withLabel ? 'tiny' : 'small'}
            variant={withLabel ? 'outline' : 'ghost'}
            color={mode === 'off' ? 'secondary' : 'primary'}
            shape={withLabel ? 'rectangular' : 'round'}>
            <ButtonIcon icon={mode === 'off' ? EyeIcon : EyeSlashIcon} />
            {withLabel ? <ButtonText>{names[mode]}</ButtonText> : null}
          </Button>
        )}
      </Menu.Trigger>
      <Menu.Outer>
        <Menu.LabelText>{l`Spoiler mode`}</Menu.LabelText>
        <Menu.Group>
          {(['off', 'myTeams', 'all'] as const).map(key => (
            <Menu.Item
              key={key}
              label={names[key]}
              onPress={() => void setMode(key)}>
              <Menu.ItemText>{names[key]}</Menu.ItemText>
              <Menu.ItemRadio selected={mode === key} />
            </Menu.Item>
          ))}
        </Menu.Group>
      </Menu.Outer>
    </Menu.Root>
  )
}
