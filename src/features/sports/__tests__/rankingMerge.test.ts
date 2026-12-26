import {mergeRanking} from '../rankingMerge'

/** 'osu uga:note' */
const list = (text: string) =>
  text
    .split(' ')
    .filter(Boolean)
    .map(x => ({subject: x.split(':')[0], note: x.split(':')[1] ?? ''}))

it.each([
  [
    'nothing was known of the list',
    '',
    'cin',
    'osu uga tex',
    'osu uga tex cin',
  ],
  ['nor of its order and notes', '', 'uga osu:b', 'osu:a uga:c', 'uga:c osu:b'],
  ['a team was removed here', 'osu uga', 'osu', 'osu uga tex', 'osu tex'],
  ['a team was removed there', 'osu uga', 'uga osu', 'osu', 'osu'],
  ['both added the same team', 'osu', 'osu cin', 'cin osu', 'cin osu'],
  [
    'both added a team',
    'osu uga',
    'osu cin uga',
    'tex osu uga',
    'tex osu cin uga',
  ],
  ['the order was changed here', 'a b c', 'c a b', 'a b x c', 'c a b x'],
  ['the order was changed there', 'a b c', 'a b c d', 'c b a', 'c d b a'],
  ['a team was put first here', 'a b', 'x a b', 'a b c', 'x a b c'],
  ['both changed notes', 'a:1 b:1', 'a:2 b:1', 'a:1 b:3', 'a:2 b:3'],
  ['a note was removed here', 'a:1', 'a', 'a:1 b', 'a b'],
])('keeps both when %s', (_, base, draft, saved, expected) => {
  expect(mergeRanking(list(base), list(draft), list(saved))).toEqual(
    list(expected),
  )
})
