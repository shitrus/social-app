import {View} from 'react-native'
import {Image} from 'expo-image'

import {atoms as a, useTheme} from '#/alf'

/**
 * League logos (ESPN, like the team logos): light version, plus a dark one when it differs. Same data as the
 * league records' logoUrl / logoUrlDark (score-bot lib/league-logos.json, 2026-11-30). Where ESPN has none, the
 * logo comes from Wikimedia Commons, served by the card service (rugby competitions and NASCAR series, 2026-12-19;
 * credits at https://scores.professorbutts.com/logos/credits); those have no dark version, so they get the light
 * tile. College has no league logo (ESPN only has a generic ball): college games and standings use their
 * conference's logo instead.
 */
type Logo = {logoUrl: string; logoUrlDark?: string}
const BY_KEY: Record<string, Logo> = {
  bund: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/10.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/10.png',
  },
  ccc: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2298.png',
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
  pwhl: {
    logoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/pwhl.png',
    logoUrlDark:
      'https://a.espncdn.com/i/teamlogos/leagues/500-dark/pwhl.png',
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
  nascar: {
    logoUrl:
      'https://scores.professorbutts.com/logos/commons/league-nascar.png',
  },
  oreilly: {
    logoUrl:
      'https://scores.professorbutts.com/logos/commons/league-oreilly.png',
  },
  rnc: {
    logoUrl:
      'https://scores.professorbutts.com/logos/commons/league-rnc.png',
  },
  rwc: {
    logoUrl:
      'https://scores.professorbutts.com/logos/commons/league-rwc.png',
  },
  trc: {
    logoUrl:
      'https://scores.professorbutts.com/logos/commons/league-trc.png',
  },
  truck: {
    logoUrl:
      'https://scores.professorbutts.com/logos/commons/league-truck.png',
  },
  aleague: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1308.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/1308.png',
  },
  aleaguew: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2402.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2402.png',
  },
  arg: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/1.png',
  },
  brasileirao: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/85.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/85.png',
  },
  bundtwo: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/97.png',
  },
  carabao: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/41.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/41.png',
  },
  cdf: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/182.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/182.png',
  },
  champs: {
    logoUrl: 'https://a.espncdn.com/combiner/i?img=/i/espn/teamlogos/500/pga_champions_tour.png',
  },
  cnl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2406.png',
  },
  copadelrey: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/80.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/80.png',
  },
  copalib: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/58.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/58.png',
  },
  copasud: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1208.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/1208.png',
  },
  coppa: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2192.png',
  },
  dpwt: {
    logoUrl: 'https://a.espncdn.com/combiner/i?img=/i/espn/teamlogos/500/european_tour.png',
  },
  euroq: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/56.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/56.png',
  },
  facup: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/40.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/40.png',
  },
  friendly: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/53.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/53.png',
  },
  jleague: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2199.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2199.png',
  },
  laligatwo: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/107.png',
  },
  leagueone: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/25.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/25.png',
  },
  leaguescup: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2410.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2410.png',
  },
  leaguetwo: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/26.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/26.png',
  },
  liguetwo: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/96.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/96.png',
  },
  liv: {
    logoUrl: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500/livgolf.png',
    logoUrlDark: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500-dark/livgolf.png',
  },
  opencup: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/69.png',
  },
  pokal: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2061.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2061.png',
  },
  saudi: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2488.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2488.png',
  },
  serieb: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/99.png',
  },
  unl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2395.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2395.png',
  },
  uwcl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2408.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2408.png',
  },
  wcqaf: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/63.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/63.png',
  },
  wcqas: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/62.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/62.png',
  },
  wcqeu: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/67.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/67.png',
  },
  wcqna: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/64.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/64.png',
  },
  wcqoc: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/66.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/66.png',
  },
  wcqsa: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/65.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/65.png',
  },
  wfriendly: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/70.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/70.png',
  },
  wsl: {
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2314.png',
    logoUrlDark: 'https://a.espncdn.com/i/leaguelogos/soccer/500-dark/2314.png',
  },
}
/** League names the records show ("NFL", "NCAAF") -> league key */
const BY_NAME: Record<string, string> = {
  Bundesliga: 'bund',
  CONCACAF: 'ccc',
  'Champions League': 'ucl',
  Championship: 'champ',
  'Conference League': 'uecl',
  EPL: 'epl',
  Eredivisie: 'ered',
  'Europa League': 'uel',
  F1: 'f1',
  IndyCar: 'indycar',
  LPGA: 'lpga',
  'La Liga': 'laliga',
  LaLiga: 'laliga',
  'Liga MX': 'ligamx',
  'Ligue 1': 'ligue',
  MLB: 'mlb',
  MLS: 'mls',
  NBA: 'nba',
  NFL: 'nfl',
  NHL: 'nhl',
  NWSL: 'nwsl',
  PGA: 'pga',
  PWHL: 'pwhl',
  'Premier League': 'epl',
  'Primeira Liga': 'ligap',
  'Scottish Prem': 'spfl',
  'Serie A': 'seriea',
  UCL: 'ucl',
  UECL: 'uecl',
  UEL: 'uel',
  USL: 'usl',
  WNBA: 'wnba',
  NASCAR: 'nascar',
  "NASCAR O'Reilly": 'oreilly',
  'NASCAR Truck': 'truck',
  'Nations Championship': 'rnc',
  'Rugby Championship': 'trc',
  'Rugby World Cup': 'rwc',
  '2. Bundesliga': 'bundtwo',
  'A-League Men': 'aleague',
  'A-League Women': 'aleaguew',
  'Brasileirão': 'brasileirao',
  'CONCACAF Nations League': 'cnl',
  'Carabao Cup': 'carabao',
  'Champions Tour': 'champs',
  'Copa del Rey': 'copadelrey',
  'Coppa Italia': 'coppa',
  'Coupe de France': 'cdf',
  'DFB-Pokal': 'pokal',
  'DP World Tour': 'dpwt',
  'Euro Qualifying': 'euroq',
  'FA Cup': 'facup',
  'International Friendly': 'friendly',
  'J1 League': 'jleague',
  'LIV Golf': 'liv',
  'LaLiga 2': 'laligatwo',
  'League One': 'leagueone',
  'League Two': 'leaguetwo',
  'Leagues Cup': 'leaguescup',
  'Libertadores': 'copalib',
  'Liga Profesional': 'arg',
  'Ligue 2': 'liguetwo',
  'NASCAR Cup': 'nascar',
  'NASCAR Cup Series': 'nascar',
  "NASCAR O'Reilly Auto Parts Series": 'oreilly',
  'NASCAR Truck Series': 'truck',
  'Nations League': 'unl',
  'Saudi Pro League': 'saudi',
  'Serie B': 'serieb',
  'Sudamericana': 'copasud',
  'The Rugby Championship': 'trc',
  'U.S. Open Cup': 'opencup',
  'WC Qualifying AFC': 'wcqas',
  'WC Qualifying CAF': 'wcqaf',
  'WC Qualifying CONCACAF': 'wcqna',
  'WC Qualifying CONMEBOL': 'wcqsa',
  'WC Qualifying OFC': 'wcqoc',
  'WC Qualifying UEFA': 'wcqeu',
  'WSL': 'wsl',
  "Women's Champions League": 'uwcl',
  "Women's International Friendly": 'wfriendly',
}
/** College conferences (ESPN groups: name, short name, abbreviation) -> logo. College leagues have no league logo. */
const CONFERENCES: Record<string, string> = {
  A10: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/atlantic_10.png',
  ACC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/acc.png',
  ASUN: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/atlantic_sun.png',
  'Am. East':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/america_east.png',
  'America East':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/america_east.png',
  'America East Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/america_east.png',
  American: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/american.png',
  'American Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/american.png',
  'Atlantic 10':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/atlantic_10.png',
  'Atlantic 10 Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/atlantic_10.png',
  'Atlantic Coast Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/acc.png',
  'Atlantic Sun':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/atlantic_sun.png',
  'Atlantic Sun Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/atlantic_sun.png',
  'Big 12': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_12.png',
  'Big 12 Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_12.png',
  'Big East': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_east.png',
  'Big East Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_east.png',
  'Big Sky': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_sky.png',
  'Big Sky Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_sky.png',
  'Big South': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_south.png',
  'Big South Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_south.png',
  'Big Ten': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_ten.png',
  'Big Ten Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_ten.png',
  'Big West': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_west.png',
  'Big West Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_west.png',
  CAA: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/caa.png',
  CUSA: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/conference_usa.png',
  Coastal: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/coastal.png',
  'Coastal Athletic Association':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/caa.png',
  'Conference USA':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/conference_usa.png',
  'FBS Indep.':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/fbs_independents.png',
  'FBS Independents':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/fbs_independents.png',
  'FCS Indep.':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/fcs_independents.png',
  'FCS Independents':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/fcs_independents.png',
  Horizon: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/horizon.png',
  'Horizon League':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/horizon.png',
  Ivy: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ivy.png',
  'Ivy League': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ivy.png',
  MAC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/mid_american.png',
  MEAC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/meac.png',
  MVC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/missouri_valley.png',
  MVFC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/missouri_valley.png',
  Metro: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/metro.png',
  'Metro Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/metro.png',
  'Mid-American':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/mid_american.png',
  'Mid-American Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/mid_american.png',
  'Mid-Eastern Athletic Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/meac.png',
  'Missouri Valley':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/missouri_valley.png',
  'Missouri Valley Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/missouri_valley.png',
  'Missouri Valley Football Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/missouri_valley.png',
  'Mountain West':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/mountain_west.png',
  'Mountain West Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/mountain_west.png',
  NEC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/northeast.png',
  Northeast: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/northeast.png',
  'Northeast Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/northeast.png',
  OVC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ovc.png',
  'Ohio Valley':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ohio_valley.png',
  'Ohio Valley Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ovc.png',
  'Pac-12': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/pac_12.png',
  'Pac-12 Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/pac_12.png',
  Patriot: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/patriot_league.png',
  'Patriot League':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/patriot_league.png',
  Pioneer: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/pioneer.png',
  'Pioneer Football League':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/pioneer.png',
  SEC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/sec.png',
  SWAC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/swac.png',
  SoCon: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/southern.png',
  'Southeastern Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/sec.png',
  Southern: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/southern.png',
  'Southern Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/southern.png',
  Southland: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/southland.png',
  'Southland Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/southland.png',
  'Southwestern Athletic Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/swac.png',
  Summit: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/summit_league.png',
  'Summit League':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/summit_league.png',
  'Sun Belt': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/sun_belt.png',
  'Sun Belt Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/sun_belt.png',
  UAC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/uac.png',
  'United Athletic Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/uac.png',
  WCC: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/west_coast.png',
  'West Coast':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/west_coast.png',
  'West Coast Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/west_coast.png',
  acc: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/acc.png',
  aeast: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/america_east.png',
  atl10: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/atlantic_10.png',
  belt: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/sun_belt.png',
  big10: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_ten.png',
  big12: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_12.png',
  bige: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_east.png',
  bigw: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_west.png',
  bsky: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_sky.png',
  bsou: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_south.png',
  caa: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/caa.png',
  col: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/coastal.png',
  hor: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/horizon.png',
  ind: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/fbs_independents.png',
  indaa: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/fcs_independents.png',
  ivy: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ivy.png',
  land: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/southland.png',
  meac: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/meac.png',
  midam: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/mid_american.png',
  mvc: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/missouri_valley.png',
  mvfc: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/missouri_valley.png',
  mwest: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/mountain_west.png',
  neast: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/northeast.png',
  ovc: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ohio_valley.png',
  pac12: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/pac_12.png',
  pat: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/patriot_league.png',
  pfl: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/pioneer.png',
  sec: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/sec.png',
  south: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/southern.png',
  summ: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/summit_league.png',
  swac: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/swac.png',
  usa: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/conference_usa.png',
  wcc: 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/west_coast.png',
  'ECAC Hockey':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ecac_hockey.png',
  'East Coast Athletic Conference':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/ecac_hockey.png',
  'Sun Belt - East':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/sun_belt.png',
  'Sun Belt - West':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/sun_belt.png',
  'Southwestern Athletic - East':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/swac.png',
  'Southwestern Athletic - West':
    'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/swac.png',
  'Big 10': 'https://a.espncdn.com/i/teamlogos/ncaa_conf/500/big_ten.png',
}

const COLLEGE = new Set(['NCAAF', 'NCAAM', 'NCAAW', 'CFB', 'FBS', 'FCS'])
export const isCollegeLeague = (name?: string) => !!name && COLLEGE.has(name)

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
  conference,
  size = 16,
}: {
  league?: string
  name?: string
  /** a college conference ("SEC", "Big Ten"): its logo wins over the league's */
  conference?: string
  size?: number
}) {
  const t = useTheme()
  const conf = conference ? CONFERENCES[conference] : undefined
  const logo = conf ? {logoUrl: conf} : leagueLogo({key: league, name})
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
