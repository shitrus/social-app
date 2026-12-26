/*
 * Compact "who's watching" row for a game: up to five overlapping avatars,
 * "N watching" and the rooting split ("4 CIN · 1 PIT"). Fans come from our
 * own check-ins and Sideline's watching records (sports-index getGameWatchers).
 * Renders nothing while loading, on error, or when nobody is watching.
 */
import {createContext, useContext} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {type GameWatchers, useGameWatchers} from './api'

const AVATAR = 20
const MAX_AVATARS = 5

/** True inside the sports column's feed, so post cards there show watchers. */
export const InSportsColumnContext = createContext(false)
export function useInSportsColumn() {
  return useContext(InSportsColumnContext)
}

type Watcher = GameWatchers['watchers'][number]

function fanName(w: Watcher) {
  return w.displayName || w.handle || 'a fan'
}

function teamShort(r: {abbr: string | null; name: string | null}) {
  return r.abbr || r.name || '?'
}

export function WatchersRow({
  uri,
  live = false,
  enabled = true,
  over = false,
}: {
  uri: string | undefined
  live?: boolean
  enabled?: boolean
  /** The game is over: they were watching it. */
  over?: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  // sports-index is only reachable same-origin on web (Caddy proxy).
  const {data} = useGameWatchers(uri, {enabled: enabled && IS_WEB, live})
  if (!data || !data.total) return null

  const shown = data.watchers.slice(0, MAX_AVATARS)
  const split = data.rooting.map(r => `${r.count} ${teamShort(r)}`)
  const total = over ? l`${data.total} watched` : l`${data.total} watching`
  const label = [
    total,
    ...data.rooting.map(r =>
      r.count === 1
        ? l`1 ${r.name || teamShort(r)} fan`
        : l`${r.count} ${r.name || teamShort(r)} fans`,
    ),
    data.neutral ? l`${data.neutral} neutral` : '',
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      accessibilityHint=""
      style={[a.flex_row, a.align_center, a.gap_xs, {minHeight: AVATAR}]}>
      <View style={[a.flex_row]}>
        {shown.map((w, i) => {
          const name = fanName(w)
          const alt = w.handle
            ? l`Avatar of ${name} (@${w.handle})`
            : l`Avatar of ${name}`
          const style = [
            {
              width: AVATAR,
              height: AVATAR,
              borderRadius: AVATAR / 2,
              marginLeft: i ? -6 : 0,
              borderWidth: 1.5,
              borderColor: t.atoms.bg.backgroundColor,
              zIndex: MAX_AVATARS - i,
            },
            t.atoms.bg_contrast_100,
          ]
          return w.avatar ? (
            <Image
              key={w.did}
              source={{uri: w.avatar}}
              style={style}
              accessibilityLabel={alt}
              accessibilityHint=""
              alt={alt}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View
              key={w.did}
              accessibilityLabel={alt}
              accessibilityHint=""
              style={[style, a.align_center, a.justify_center]}>
              <Text style={[{fontSize: 10}, a.font_semi_bold]}>
                {name[0]?.toUpperCase() ?? '?'}
              </Text>
            </View>
          )
        })}
      </View>
      <Text
        numberOfLines={1}
        style={[a.flex_1, a.text_xs, t.atoms.text_contrast_medium]}>
        <Text style={[a.text_xs, a.font_semi_bold, t.atoms.text]}>{total}</Text>
        {split.length ? ` · ${split.join(' · ')}` : ''}
      </Text>
    </View>
  )
}
