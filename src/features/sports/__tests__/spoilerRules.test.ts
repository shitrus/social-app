import {
  favoriteKeys,
  isGameCovered,
  teamKey,
  toggledGame,
} from '../spoilerRules'
import {type SpoilerSettings} from '../state'

const G = 'at://did:plc:bot/com.professorbutts.sports.game/nfl-1'
const favs = favoriteKeys([{league: 'nfl', team: 'CIN', name: 'Bengals'}])
const s = (
  mode: SpoilerSettings['mode'],
  games: SpoilerSettings['games'] = [],
) => ({mode, games})

describe('spoiler rules', () => {
  it('builds team keys like the game records', () => {
    expect(teamKey('nfl', 'CIN')).toBe('nfl-cin')
  })
  it('my teams covers only games with a favorite team', () => {
    expect(isGameCovered(G, ['nfl-cin', 'nfl-pit'], s('myTeams'), favs)).toBe(
      true,
    )
    expect(isGameCovered(G, ['nfl-tb', 'nfl-car'], s('myTeams'), favs)).toBe(
      false,
    )
  })
  it('all covers everything, off nothing', () => {
    expect(isGameCovered(G, ['nfl-tb'], s('all'), favs)).toBe(true)
    expect(isGameCovered(G, ['nfl-cin'], s('off'), favs)).toBe(false)
  })
  it('a per-game setting wins over the mode', () => {
    expect(
      isGameCovered(
        G,
        ['nfl-tb'],
        s('myTeams', [{game: G, cover: true}]),
        favs,
      ),
    ).toBe(true)
    expect(
      isGameCovered(
        G,
        ['nfl-cin'],
        s('myTeams', [{game: G, cover: false}]),
        favs,
      ),
    ).toBe(false)
  })
  it('toggling adds an exception, toggling back removes it', () => {
    const once = toggledGame(s('myTeams'), G, false, false)
    expect(once.games).toEqual([{game: G, cover: true}])
    const back = toggledGame(once, G, true, false)
    expect(back.games).toEqual([])
  })
})
