import {describe, expect, it} from '@jest/globals'

import {type Game} from './types'
import {
  applySnapshot,
  getAltText,
  getLastPlay,
  getLogoUri,
  getRefreshInterval,
  getScoreboardAttachment,
  getSituationLabel,
  hasChangedSinceSnapshot,
  isRedZone,
} from './utils'

const GAME_URI =
  'at://did:plc:kh6nd4blegayjjicfmda2ra6/com.professorbutts.sports.game/nfl-2026-11-09-cin-pit'

const game: Game = {
  sport: 'football',
  league: 'NFL',
  startsAt: '2026-11-09T18:00:00Z',
  updatedAt: '2026-11-09T19:30:00Z',
  status: 'live',
  away: {name: 'Bengals', abbreviation: 'CIN', score: 17, record: '6-3'},
  home: {name: 'Steelers', abbreviation: 'PIT', score: 14, record: '5-4'},
  period: {number: 3, label: 'Q3'},
  clock: '4:32',
  situation: {possession: 'away', down: 3, distance: 7, yardLine: 'PIT 42'},
}

const snapshot = {
  capturedAt: '2026-11-09T19:00:00Z',
  status: 'live',
  homeScore: 7,
  awayScore: 10,
  period: {number: 2, label: 'Q2'},
  clock: '1:10',
}

describe('getScoreboardAttachment', () => {
  it('reads a valid attachment', () => {
    const a = getScoreboardAttachment({
      text: '',
      'com.professorbutts.sports.attachment': {game: GAME_URI, snapshot},
    })
    expect(a?.game).toBe(GAME_URI)
  })

  it('reads the new field name, preferring it over the old one', () => {
    const a = getScoreboardAttachment({
      'com.professorbutts.sports.scoreboard': {
        game: GAME_URI,
        snapshot: {...snapshot, homeScore: 1},
      },
      'com.professorbutts.sports.attachment': {game: GAME_URI, snapshot},
    })
    expect(a?.kind === 'game' && a.snapshot.homeScore).toBe(1)
  })

  it('ignores posts without one', () => {
    expect(getScoreboardAttachment({text: 'hi'})).toBeUndefined()
  })

  it('rejects other collections and bad snapshots', () => {
    expect(
      getScoreboardAttachment({
        'com.professorbutts.sports.attachment': {
          game: 'at://did:plc:abc/app.bsky.feed.post/123',
          snapshot,
        },
      }),
    ).toBeUndefined()
    expect(
      getScoreboardAttachment({
        'com.professorbutts.sports.attachment': {
          game: GAME_URI,
          snapshot: {status: 'live'},
        },
      }),
    ).toBeUndefined()
  })
})

describe('snapshot', () => {
  it('lays the posted score over the live game', () => {
    const v = applySnapshot(game, snapshot)
    expect(v.home.score).toBe(7)
    expect(v.away.score).toBe(10)
    expect(v.home.name).toBe('Steelers')
    expect(v.isSnapshot).toBe(true)
    expect(hasChangedSinceSnapshot(game, snapshot)).toBe(true)
  })

  it('reports no change when the game matches', () => {
    expect(
      hasChangedSinceSnapshot(game, {
        ...snapshot,
        homeScore: 14,
        awayScore: 17,
        period: game.period,
        clock: game.clock,
      }),
    ).toBe(false)
  })
})

describe('getAltText', () => {
  it('describes the whole live card', () => {
    expect(getAltText({...game, isSnapshot: false})).toBe(
      'Scoreboard. NFL. Bengals (6-3) at Steelers (5-4). Live. Bengals 17, Steelers 14. 3rd quarter, 4:32 left. Bengals ball, 3rd and 7 at the PIT 42. Live score.',
    )
  })

  it('describes a final', () => {
    expect(getAltText({...game, status: 'final', isSnapshot: true})).toContain(
      'Final. Bengals 17, Steelers 14. Score when posted.',
    )
  })
})

describe('baseball and hockey situations', () => {
  it('labels the count, outs and runners', () => {
    expect(
      getSituationLabel({
        ...game,
        sport: 'baseball',
        situation: {
          balls: 2,
          strikes: 1,
          outs: 1,
          onFirst: true,
          onThird: true,
        },
      }),
    ).toBe('2-1, 1 out, on 1st & 3rd')
  })
  it('labels a power play and empty net', () => {
    expect(
      getSituationLabel({
        ...game,
        sport: 'hockey',
        situation: {powerPlay: 'home', emptyNet: 'away'},
      }),
    ).toBe('Power play PIT, CIN empty net')
  })
})

describe('getRefreshInterval', () => {
  const now = Date.parse('2026-11-09T17:30:00Z')
  it('polls live games and games about to start', () => {
    expect(getRefreshInterval(game, now)).toBe(15_000)
    expect(getRefreshInterval({...game, status: 'scheduled'}, now)).toBe(30_000)
  })
  it('stops for finals and far-off games', () => {
    expect(getRefreshInterval({...game, status: 'final'}, now)).toBe(false)
    expect(
      getRefreshInterval(
        {...game, status: 'scheduled'},
        now - 24 * 60 * 60_000,
      ),
    ).toBe(false)
  })
})

describe('getLogoUri', () => {
  it('only allows https logo URLs', () => {
    const repo = {did: 'did:plc:x'}
    expect(
      getLogoUri({...game.home, logoUrl: 'http://evil.test/a.png'}, repo),
    ).toBeUndefined()
    expect(
      getLogoUri({...game.home, logoUrl: 'https://a.espncdn.com/x.png'}, repo),
    ).toBe('https://a.espncdn.com/x.png')
  })
})

describe('key moments', () => {
  const live: Game = {
    ...game,
    status: 'live',
    situation: {possession: 'home', down: 1, distance: 0, isRedZone: true},
    lastPlay: '  Shotgun  rush for 1 yard. ',
  }

  it('reads the red zone and last play while live', () => {
    expect(isRedZone(live)).toBe(true)
    expect(getLastPlay(live)).toBe('Shotgun rush for 1 yard.')
    const alt = getAltText({...live, isSnapshot: false})
    expect(alt).toContain('In the red zone.')
    expect(alt).toContain('Last play: Shotgun rush for 1 yard.')
  })

  it('ignores them when not live or missing', () => {
    expect(isRedZone({...live, status: 'final'})).toBe(false)
    expect(getLastPlay({...live, status: 'final'})).toBeUndefined()
    expect(getLastPlay({...live, lastPlay: undefined})).toBeUndefined()
    expect(
      getLastPlay({...live, lastPlay: 5 as unknown as string}),
    ).toBeUndefined()
    expect(isRedZone({...live, situation: undefined})).toBe(false)
  })

  it('freezes the last play in a snapshot', () => {
    const v = applySnapshot(live, {...snapshot, lastPlay: 'Then'})
    expect(v.lastPlay).toBe('Then')
    expect(applySnapshot(live, snapshot).lastPlay).toBeUndefined()
  })
})

describe('rugby', () => {
  const base = {
    $type: 'com.professorbutts.sports.game',
    sport: 'rugby',
    league: 'Nations Championship',
    startsAt: '2026-11-07T16:40:00Z',
    updatedAt: '2026-11-07T17:40:00Z',
    status: 'live',
    period: {number: 2, label: 'H2'},
    clock: "58'",
    home: {name: 'Scotland', abbreviation: 'SCO', score: 21},
    away: {name: 'New Zealand', abbreviation: 'NZL', score: 43},
    situation: {homeSinBin: 1, homeRedCards: 1},
  } as Game
  it('labels the sin bin and red cards', () => {
    const label = getSituationLabel(base)
    expect(label).toContain('SCO 1 in sin bin')
    expect(label).toContain('\u{1F7E5}')
  })
  it('says the minute, not time left', () => {
    const alt = getAltText({...base, isSnapshot: false})
    expect(alt).toContain('minute 58')
    expect(alt).not.toContain("58' left")
    expect(alt).toContain('Scotland have a player in the sin bin.')
  })
})

describe('nba', () => {
  const base = {
    $type: 'com.professorbutts.sports.game',
    sport: 'basketball',
    league: 'NBA',
    startsAt: '2026-11-07T22:00:00Z',
    updatedAt: '2026-11-07T23:00:00Z',
    status: 'live',
    period: {number: 3, label: 'Q3'},
    clock: '8:12',
    home: {name: 'Pacers', abbreviation: 'IND', score: 41},
    away: {name: 'Nuggets', abbreviation: 'DEN', score: 64},
    situation: {
      homeTimeouts: 4,
      awayTimeouts: 5,
      homeFouls: 5,
      awayFouls: 2,
      bonus: 'away',
    },
  } as Game
  it('labels timeouts, fouls and the bonus', () => {
    expect(getSituationLabel(base)).toBe(
      'DEN 5 TO, 2 fouls · IND 4 TO, 5 fouls · DEN bonus',
    )
  })
  it('says them in the alt text', () => {
    const alt = getAltText({...base, isSnapshot: false})
    expect(alt).toContain('Nuggets 5 timeouts left, Pacers 4 timeouts left.')
    expect(alt).toContain('Nuggets in the bonus.')
  })
})
