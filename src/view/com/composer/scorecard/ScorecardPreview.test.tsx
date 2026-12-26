import {render, screen} from '@testing-library/react-native'

import {type ScorecardAttachment} from '#/lib/scorecard'
import {ScorecardPreview} from './ScorecardPreview'

let mockCanRead = true

jest.mock('expo-image', () => ({
  Image: () => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="picture" />
  },
}))
jest.mock('#/view/com/composer/ExternalEmbedRemoveBtn', () => ({
  ExternalEmbedRemoveBtn: () => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="remove" />
  },
}))
jest.mock('#/components/Post/Embed/Scoreboard', () => ({
  ScoreboardEmbed: ({fallback}: {fallback: React.ReactNode}) => {
    const {View} = require('react-native') as typeof import('react-native')
    return mockCanRead ? <View testID="scoreboard" /> : fallback
  },
}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  useTheme: () => ({atoms: new Proxy({}, {get: () => ({})})}),
}))

const scorecard = {
  external: {
    uri: 'https://scores.professorbutts.com/g/x/nba-1',
    title: 'MINN at UCF',
    description: '',
  },
  imageUrl: '/scorecard-api/image/x.png',
  scoreboard: {
    $type: 'com.professorbutts.sports.scoreboard',
    game: 'at://did:plc:bot/com.professorbutts.sports.game/cfb-1',
    snapshot: {status: 'scheduled', homeScore: 0, awayScore: 0},
    alt: 'Scoreboard',
  },
} satisfies ScorecardAttachment

it.each([
  ['the scoreboard', 'scoreboard', scorecard, true],
  ['the picture while the game cannot be read', 'picture', scorecard, false],
  [
    'the picture for a card the app cannot draw',
    'picture',
    {...scorecard, scoreboard: {...scorecard.scoreboard, game: 'at://new'}},
    true,
  ],
])('has one remove button with %s', (_, shown, card, canRead) => {
  mockCanRead = canRead
  render(<ScorecardPreview scorecard={card} onRemove={jest.fn()} />)

  expect(screen.getByTestId(shown)).toBeTruthy()
  expect(screen.getAllByTestId('remove')).toHaveLength(1)
})
