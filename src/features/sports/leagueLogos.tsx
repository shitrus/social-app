import {View} from 'react-native'
import {Image} from 'expo-image'

import {atoms as a, useTheme} from '#/alf'

/**
 * League logos (ESPN, like the team logos): light version, plus a dark one when it differs. Same data as the
 * league records' logoUrl / logoUrlDark (score-bot lib/league-logos.json, 2026-11-30). Leagues without a real
 * logo (rugby, NASCAR) are left out and keep their emoji / text.
 */
type Logo = {logoUrl: string; logoUrlDark?: string}
const BY_KEY: Record<string, Logo> = {
  bund: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/10.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/10.png',
  },
  ccc: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2298.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2298.png',
  },
  cfb: {
    logoUrl:
      'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_Football.png',
  },
  'cfb-d2': {
    logoUrl:
      'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_Football.png',
  },
  'cfb-d3': {
    logoUrl:
      'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_Football.png',
  },
  'cfb-fbs': {
    logoUrl:
      'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_Football.png',
  },
  'cfb-fcs': {
    logoUrl:
      'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_Football.png',
  },
  champ: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/24.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/24.png',
  },
  epl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/23.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/23.png',
  },
  ered: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/11.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/11.png',
  },
  f1: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/f1.png',
  },
  indycar: {
    logoUrl: 'https://a.espncdn.com/i/espn/teamlogos/500/indycar_series.png',
  },
  laliga: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/15.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/15.png',
  },
  ligamx: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/22.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/22.png',
  },
  ligap: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/14.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/14.png',
  },
  ligue: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/9.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/9.png',
  },
  lpga: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/lpga.png',
    logoUrlDark: 'https://a.espncdn.com/i/teamlogos/leagues/500-dark/lpga.png',
  },
  mlb: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/mlb.png',
    logoUrlDark: 'https://a.espncdn.com/i/teamlogos/leagues/500-dark/mlb.png',
  },
  mls: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/19.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/19.png',
  },
  nba: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png',
    logoUrlDark: 'https://a.espncdn.com/i/teamlogos/leagues/500-dark/nba.png',
  },
  ncaam: {
    logoUrl:
      'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_MensBasketball.png',
  },
  ncaaw: {
    logoUrl:
      'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_WomensBasketball.png',
  },
  nfl: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png',
    logoUrlDark: 'https://a.espncdn.com/i/teamlogos/leagues/500-dark/nfl.png',
  },
  nhl: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/nhl.png',
    logoUrlDark: 'https://a.espncdn.com/i/teamlogos/leagues/500-dark/nhl.png',
  },
  nwsl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2323.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2323.png',
  },
  pga: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/pgatour.png',
    logoUrlDark:
      'https://a.espncdn.com/i/teamlogos/leagues/500-dark/pgatour.png',
  },
  seriea: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/12.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/12.png',
  },
  spfl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/45.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/45.png',
  },
  ucl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2.png',
  },
  uecl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/20296.png',
    logoUrlDark:
      'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/20296.png',
  },
  uel: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2310.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2310.png',
  },
  usl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2292.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2292.png',
  },
  wnba: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png',
    logoUrlDark: 'https://a.espncdn.com/i/teamlogos/leagues/500-dark/wnba.png',
  },
}
/** League names the records show ("NFL", "NCAAF") -> league key */
const BY_NAME: Record<string, string> = {
  Bundesliga: 'bund',
  CFB: 'cfb',
  CONCACAF: 'ccc',
  'Champions League': 'ucl',
  Championship: 'champ',
  'Conference League': 'uecl',
  D2: 'cfb-d2',
  D3: 'cfb-d3',
  EPL: 'epl',
  Eredivisie: 'ered',
  'Europa League': 'uel',
  F1: 'f1',
  FBS: 'cfb-fbs',
  FCS: 'cfb-fcs',
  IndyCar: 'indycar',
  LPGA: 'lpga',
  'La Liga': 'laliga',
  LaLiga: 'laliga',
  'Liga MX': 'ligamx',
  'Ligue 1': 'ligue',
  MLB: 'mlb',
  MLS: 'mls',
  NBA: 'nba',
  NCAAF: 'cfb',
  NCAAM: 'ncaam',
  NCAAW: 'ncaaw',
  NFL: 'nfl',
  NHL: 'nhl',
  NWSL: 'nwsl',
  PGA: 'pga',
  'Premier League': 'epl',
  'Primeira Liga': 'ligap',
  'Scottish Prem': 'spfl',
  'Serie A': 'seriea',
  UCL: 'ucl',
  UECL: 'uecl',
  UEL: 'uel',
  USL: 'usl',
  WNBA: 'wnba',
}

export function leagueLogo(opts: {
  key?: string
  name?: string
}): Logo | undefined {
  return (
    (opts.key ? BY_KEY[opts.key] : undefined) ??
    (opts.name ? BY_KEY[BY_NAME[opts.name]] : undefined)
  )
}

/** A small league logo; nothing when the league has none. Logos without a dark version get a light tile in dark themes. */
export function LeagueLogo({
  league,
  name,
  size = 16,
}: {
  league?: string
  name?: string
  size?: number
}) {
  const t = useTheme()
  const logo = leagueLogo({key: league, name})
  if (!logo) return null
  const dark = t.name !== 'light'
  const uri = dark ? (logo.logoUrlDark ?? logo.logoUrl) : logo.logoUrl
  const tile = dark && !logo.logoUrlDark
  return (
    <View
      style={[
        a.align_center,
        a.justify_center,
        {width: size + 4, height: size + 4, borderRadius: 4},
        tile && {backgroundColor: '#e2e8f0'},
      ]}>
      <Image
        source={{uri}}
        style={{width: size, height: size}}
        contentFit="contain"
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    </View>
  )
}

/** "🏈 NFL" -> "NFL" when a logo stands in for the emoji. */
export function labelWithoutEmoji(label: string, league?: string) {
  return league && leagueLogo({key: league})
    ? label.replace(/^[^\p{L}\p{N}]+\s*/u, '')
    : label
}
