import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as SegmentedControl from '#/components/forms/SegmentedControl'
import {ArrowRotateCounterClockwise_Stroke2_Corner0_Rounded as RetryIcon} from '#/components/icons/ArrowRotate'
import {
  Eye_Stroke2_Corner0_Rounded as EyeIcon,
  EyeSlash_Stroke2_Corner0_Rounded as EyeSlashIcon,
} from '#/components/icons/Eye'
import * as Menu from '#/components/Menu'
import {Text} from '#/components/Typography'
import {useSpoilerMode} from './spoilers'
import {type SpoilerMode} from './state'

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
  const {available, mode, ready, failed} = useSpoilerMode()
  if (!available) return null
  return (
    <View style={[a.flex_row, a.align_center, a.gap_sm]}>
      <View style={[a.flex_1, a.gap_2xs]}>
        <Text style={[a.text_sm, a.font_semi_bold]}>{l`Spoiler mode`}</Text>
        <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
          {failed
            ? l`Your setting couldn't be loaded.`
            : !ready
              ? l`Loading…`
              : mode === 'off'
                ? l`Scores show normally.`
                : mode === 'myTeams'
                  ? l`Scores of your teams' games are covered here and in posts until you tap.`
                  : l`Scores of all games are covered here and in posts until you tap.`}
        </Text>
      </View>
      <SpoilerModeMenu withLabel />
    </View>
  )
}

/** The same choice as a small eye button with a menu, for the Sports column header (withLabel: shows the mode). */
export function SpoilerModeMenu({withLabel = false}: {withLabel?: boolean}) {
  const {t: l} = useLingui()
  const {available, mode, ready, failed, retry, setMode} = useSpoilerMode()
  if (!available) return null
  if (failed) {
    return (
      <Button
        label={l`Your spoiler setting couldn't be loaded. Try again`}
        size={withLabel ? 'tiny' : 'small'}
        variant={withLabel ? 'outline' : 'ghost'}
        color="secondary"
        shape={withLabel ? 'rectangular' : 'round'}
        onPress={retry}>
        <ButtonIcon icon={RetryIcon} />
        {withLabel ? <ButtonText>{l`Try again`}</ButtonText> : null}
      </Button>
    )
  }
  const names: Record<SpoilerMode, string> = {
    off: l`Off`,
    myTeams: l`My teams`,
    all: l`All games`,
  }
  return (
    <Menu.Root>
      <Menu.Trigger
        label={ready ? l`Spoiler mode: ${names[mode]}` : l`Spoiler mode`}
        hint={l`Choose which games' scores are covered`}>
        {({props}) => (
          <Button
            {...props}
            label={props.accessibilityLabel}
            disabled={!ready}
            size={withLabel ? 'tiny' : 'small'}
            variant={withLabel ? 'outline' : 'ghost'}
            color={mode === 'off' ? 'secondary' : 'primary'}
            shape={withLabel ? 'rectangular' : 'round'}>
            <ButtonIcon icon={mode === 'off' ? EyeIcon : EyeSlashIcon} />
            {withLabel && ready ? <ButtonText>{names[mode]}</ButtonText> : null}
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
