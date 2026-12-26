import {describe, expect, it} from '@jest/globals'

import {
  getLiveRefreshInterval,
  getRecordRefreshInterval,
  isLiveEntry,
  isLiveExpected,
  isRecordBehind,
  LIVE_POLL,
  type LiveEntry,
  liveUrl,
  mergeLive,
  mergePost,
  RECORD_POLL_WITH_LIVE,
} from './live'
import {type Game, type Snapshot} from './types'

/** The record as of the last milestone write. */
const game: Game = {
  sport: 'football',
  league: 'NFL',
  venue: 'Acrisure Stadium',
  startsAt: '2026-12-20T18:00:00Z',
  updatedAt: '2026-12-20T19:30:00.000Z',
  status: 'live',
  away: {name: 'Bengals', abbreviation: 'CIN', score: 17, record: '9-5'},
  home: {name: 'Steelers', abbreviation: 'PIT', score: 14, record: '8-6'},
  period: {number: 3, label: 'Q3'},
  clock: '8:10',
  situation: {possession: 'away', down: 1, distance: 10, yardLine: 'CIN 25'},
  lastPlay: 'J.Burrow pass short right to J.Chase for 6 yards',
}

/** What the card service answers three minutes later. */
const entry: LiveEntry = {
  status: 'live',
  away: {score: 20},
  home: {score: 14},
  period: {number: 3, label: 'Q3'},
  clock: '4:32',
  situation: {possession: 'home', down: 2, distance: 7, yardLine: 'PIT 31'},
  lastPlay: 'E.McPherson 44 yard field goal is GOOD',
  updatedAt: '2026-12-20T19:33:00.000Z',
  recordAt: '2026-12-20T19:30:00.000Z',
  ageMs: 12_000,
}

describe('mergeLive', () => {
  it('lays a newer entry over the record', () => {
    const merged = mergeLive(game, entry)
    expect(merged).toEqual({
      ...game,
      away: {...game.away, score: 20},
      clock: '4:32',
      situation: entry.situation,
      lastPlay: entry.lastPlay,
      updatedAt: entry.updatedAt,
    })
    // teams, records and venue still come from the record
    expect(merged.away.name).toBe('Bengals')
    expect(merged.home.record).toBe('8-6')
    expect(merged.venue).toBe('Acrisure Stadium')
  })

  it('keeps the record when the entry is older or the same age', () => {
    expect(
      mergeLive(game, {...entry, updatedAt: '2026-12-20T19:29:00.000Z'}),
    ).toBe(game)
    expect(mergeLive(game, {...entry, updatedAt: game.updatedAt})).toBe(game)
  })

  it('keeps the record once it says the game is over', () => {
    for (const status of ['final', 'postponed', 'canceled']) {
      const done = {...game, status}
      expect(mergeLive(done, entry)).toBe(done)
    }
  })

  it('takes a final from the entry before the record has it', () => {
    const merged = mergeLive(game, {
      status: 'final',
      away: {score: 23},
      home: {score: 21},
      period: {number: 4, label: 'Q4'},
      updatedAt: '2026-12-20T21:05:00.000Z',
      ageMs: 5_000,
    })
    expect(merged.status).toBe('final')
    expect([merged.away.score, merged.home.score]).toEqual([23, 21])
  })

  it('ignores an entry over two minutes old', () => {
    expect(mergeLive(game, {...entry, ageMs: 120_001})).toBe(game)
    expect(mergeLive(game, {...entry, ageMs: 120_000}).clock).toBe('4:32')
  })

  it('drops what the entry lacks', () => {
    const merged = mergeLive(game, {
      status: 'halftime',
      away: {score: 20},
      home: {score: 14},
      period: {number: 2},
      updatedAt: entry.updatedAt,
      ageMs: 1_000,
    })
    expect(merged.status).toBe('halftime')
    expect(merged.period).toEqual({number: 2})
    expect(merged.clock).toBeUndefined()
    expect(merged.situation).toBeUndefined()
    expect(merged.lastPlay).toBeUndefined()
  })

  it('takes a stop, and the sets of a tennis match', () => {
    for (const status of ['delayed', 'suspended', 'interval', 'odd-word']) {
      expect(isLiveEntry({...entry, status})).toBe(true)
      expect(mergeLive(game, {...entry, status}).status).toBe(status)
    }
    const merged = mergeLive(game, {
      ...entry,
      home: {score: 1, scoreDisplay: '6 3'},
      away: {score: 0, scoreDisplay: '4 2'},
    })
    expect(merged.home).toEqual({
      ...game.home,
      score: 1,
      scoreDisplay: '6 3',
    })
    // why it stands still goes with it, and is gone once the game goes on
    const rain = {...entry, status: 'delayed', statusReason: 'Rain'}
    expect(mergeLive(game, rain).statusReason).toBe('Rain')
    const held = {...game, status: 'delayed', statusReason: 'Rain'}
    expect(mergeLive(held, entry).statusReason).toBeUndefined()
    expect(mergeLive(held, {...entry, status: 'delayed'}).statusReason).toBe(
      'Rain',
    )
    // the line score of an entry takes the place of the record's, and its text
    const sets = (home: number, away: number) => ({
      $type: 'com.professorbutts.sports.defs#lineScore',
      periods: [{label: 'Set 1', home, away}],
    })
    const match: Game = {
      ...game,
      sport: 'tennis',
      home: {...game.home, scoreDisplay: '3'},
      away: {...game.away, scoreDisplay: '2'},
      stats: [sets(3, 2), {$type: 'other'}],
    }
    const later = mergeLive(match, {...entry, stats: [sets(5, 4)]})
    expect(later.stats).toEqual([sets(5, 4), {$type: 'other'}])
    expect(later.home.scoreDisplay).toBeUndefined()
    // an entry without them leaves the record's
    const kept = {...game, home: {...game.home, scoreDisplay: '6'}}
    expect(mergeLive(kept, entry).home.scoreDisplay).toBe('6')
  })

  it('skips fields of the wrong type', () => {
    const merged = mergeLive(game, {
      ...entry,
      period: {number: 2.5, label: 'Q3'},
      clock: 432,
      situation: 'red zone',
      lastPlay: ['field goal'],
    } as unknown as LiveEntry)
    expect(merged.away.score).toBe(20)
    expect(merged.period).toBeUndefined()
    expect(merged.clock).toBeUndefined()
    expect(merged.situation).toBeUndefined()
    expect(merged.lastPlay).toBeUndefined()
  })

  it('keeps the record without a usable entry', () => {
    expect(mergeLive(game, null)).toBe(game)
    expect(mergeLive(game, undefined)).toBe(game)
    expect(mergeLive(game, {...entry, home: {score: -1}})).toBe(game)
    expect(mergeLive({...game, updatedAt: 'soon'}, entry).clock).toBe('8:10')
  })
})

describe('mergePost', () => {
  const post: Snapshot = {
    capturedAt: new Date(Date.parse(game.updatedAt) + 60_000).toISOString(),
    status: 'live',
    homeScore: 14,
    awayScore: 20,
    period: {number: 3, label: 'Q3'},
    clock: '7:30',
  }

  it('takes the state of a post the record is behind', () => {
    expect(mergePost(game, post)).toMatchObject({
      clock: '7:30',
      away: {name: 'Bengals', score: 20},
    })
    expect(mergePost(game, {...post, capturedAt: game.updatedAt})).toBe(game)
  })

  it('stands when the post says the same', () => {
    expect(mergePost(game, {...post, awayScore: 17, clock: '8:10'})).toBe(game)
  })

  it('believes no post from the future', () => {
    expect(mergePost(game, {...post, capturedAt: '2099-01-01T00:00:00Z'})).toBe(
      game,
    )
  })

  it('never lays one over a game that is held up or over', () => {
    for (const status of ['suspended', 'delayed', 'final']) {
      const stopped = {...game, status}
      expect(mergePost(stopped, post)).toBe(stopped)
    }
  })
})

describe('isLiveExpected', () => {
  it('is for games that are on or about to start', () => {
    const at = (status: string, minutes = 0) =>
      isLiveExpected(
        {...game, status},
        Date.parse(game.startsAt) + minutes * 60_000,
      )
    expect(['live', 'halftime', 'delayed'].map(s => at(s))).toEqual([
      true,
      true,
      true,
    ])
    expect(['final', 'postponed', 'suspended'].map(s => at(s))).toEqual([
      false,
      false,
      false,
    ])
    expect([-90, -30, 30].map(m => at('scheduled', m))).toEqual([
      false,
      true,
      true,
    ])
  })
})

describe('isLiveEntry', () => {
  it('accepts what the card service answers', () => {
    expect(isLiveEntry({...entry, rkey: 'nfl-401772977', startsAt: 'x'})).toBe(
      true,
    )
    expect(
      isLiveEntry({
        status: 'scheduled',
        away: {score: 0},
        home: {score: 0},
        updatedAt: '2026-12-20T17:20:00.000Z',
        ageMs: 0,
      }),
    ).toBe(true)
  })

  it('rejects junk', () => {
    for (const bad of [
      null,
      'live',
      [entry],
      {...entry, status: ''},
      {...entry, status: '<b>live</b>'},
      {...entry, status: undefined},
      {...entry, home: {score: -3}},
      {...entry, away: {score: 1.5}},
      {...entry, away: {score: '20'}},
      {...entry, home: undefined},
      {...entry, updatedAt: 'not a date'},
      {...entry, updatedAt: undefined},
      {...entry, ageMs: undefined},
      {...entry, ageMs: -1},
      {error: 'NotFound'},
    ]) {
      expect(isLiveEntry(bad)).toBe(false)
    }
  })
})

describe('getLiveRefreshInterval', () => {
  it('polls until the entry says the game is over', () => {
    expect(getLiveRefreshInterval(undefined)).toBe(LIVE_POLL)
    expect(getLiveRefreshInterval(null)).toBe(LIVE_POLL)
    expect(getLiveRefreshInterval(entry)).toBe(LIVE_POLL)
    expect(getLiveRefreshInterval({...entry, status: 'halftime'})).toBe(
      LIVE_POLL,
    )
    for (const status of ['final', 'postponed', 'canceled']) {
      expect(getLiveRefreshInterval({...entry, status})).toBe(false)
    }
  })
})

describe('getRecordRefreshInterval', () => {
  const now = Date.parse('2026-12-20T17:30:00Z')
  it('reads the record once a minute while live entries come in', () => {
    expect(getRecordRefreshInterval(game, true, now)).toBe(
      RECORD_POLL_WITH_LIVE,
    )
    expect(
      getRecordRefreshInterval({...game, status: 'halftime'}, true, now),
    ).toBe(RECORD_POLL_WITH_LIVE)
  })

  it('keeps the usual cadence otherwise', () => {
    expect(getRecordRefreshInterval(game, false, now)).toBe(15_000)
    const soon = {...game, status: 'scheduled'}
    expect(getRecordRefreshInterval(soon, true, now)).toBe(30_000)
    expect(
      getRecordRefreshInterval({...game, status: 'final'}, true, now),
    ).toBe(false)
  })
})

describe('isRecordBehind', () => {
  it('is true once the bot has written a newer record', () => {
    expect(
      isRecordBehind(game, {...entry, recordAt: '2026-12-20T19:32:30.000Z'}),
    ).toBe(true)
  })

  it('is true when the entry says the game is over first', () => {
    expect(isRecordBehind(game, {...entry, status: 'final'})).toBe(true)
    expect(
      isRecordBehind(
        {...game, status: 'scheduled'},
        {...entry, status: 'postponed'},
      ),
    ).toBe(true)
  })

  it('is false while the record is current', () => {
    expect(isRecordBehind(game, entry)).toBe(false)
    expect(isRecordBehind(game, {...entry, recordAt: undefined})).toBe(false)
    expect(
      isRecordBehind({...game, status: 'final'}, {...entry, status: 'final'}),
    ).toBe(false)
  })
})

describe('liveUrl', () => {
  it('points at the card service', () => {
    expect(liveUrl('did:plc:kh6nd4blegayjjicfmda2ra6', 'nfl-401772977')).toBe(
      'https://scores.professorbutts.com/live/did%3Aplc%3Akh6nd4blegayjjicfmda2ra6/nfl-401772977.json',
    )
    expect(liveUrl('did:plc:x', '../panel/live')).toBe(
      'https://scores.professorbutts.com/live/did%3Aplc%3Ax/..%2Fpanel%2Flive.json',
    )
  })
})
