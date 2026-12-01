import {useState} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'

import {useTheme, web} from '#/alf'

/** ESPN's dark-background version of a team logo URL (…/teamlogos/nfl/500/… -> …/500-dark/…), if it is one. */
export function darkTeamLogoUrl(uri: string): string | undefined {
  const m =
    /^(https:\/\/a\.espncdn\.com\/i\/teamlogos\/(?!leagues\/|ncaa_conf\/)[a-z]+)\/500\/(.+\.png)$/.exec(
      uri,
    )
  return m ? `${m[1]}/500-dark/${m[2]}` : undefined
}

/**
 * A team logo that holds up on dark backgrounds (Cyrus 2026-12-01): in the dim and dark themes it uses ESPN's
 * dark version (falling back to the normal one where ESPN has none, e.g. NHL and MLB) and adds a faint light
 * outline so dark marks (black, navy, maroon) stay visible on pitch black.
 */
export function TeamLogo({
  uri,
  size,
  alt,
}: {
  uri?: string
  size: number
  alt?: string
}) {
  const t = useTheme()
  const dark = t.name !== 'light'
  const darkUri = dark && uri ? darkTeamLogoUrl(uri) : undefined
  const [failed, setFailed] = useState<string | null>(null)
  if (!uri) return <View style={{width: size, height: size}} />
  const src = darkUri && failed !== darkUri ? darkUri : uri
  return (
    <Image
      source={{uri: src}}
      style={[
        {width: size, height: size},
        dark
          ? web({filter: 'drop-shadow(0 0 1px rgba(255,255,255,0.45))'})
          : null,
      ]}
      contentFit="contain"
      onError={() => {
        if (darkUri && src === darkUri) setFailed(darkUri)
      }}
      accessibilityIgnoresInvertColors
      accessible={!!alt}
      alt={alt}
    />
  )
}
