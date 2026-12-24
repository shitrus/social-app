import {hasSportsPanel, sportsButtonOpens} from '../column/layout'

jest.mock('#/env', () => ({IS_WEB: true}))

const at = (
  routeName: string,
  {rightNavVisible = true, columnFits = false, columnOpen = true} = {},
) => sportsButtonOpens({routeName, rightNavVisible, columnFits, columnOpen})

describe('the Sports button in the left menu', () => {
  it('opens the panel where there is a side panel', () => {
    expect(at('Home')).toBe('panel')
    expect(at('Notifications', {columnFits: true})).toBe('panel')
  })

  it('opens the Sports screen where there is none', () => {
    expect(at('Home', {rightNavVisible: false})).toBe('screen')
    expect(at('Messages')).toBe('screen')
    expect(at('MessagesConversation', {columnFits: true})).toBe('screen')
  })

  it('opens the closed column again when it fits', () => {
    const wide = {columnFits: true, columnOpen: false}
    expect(at('Home', wide)).toBe('column')
    expect(at('Settings', wide)).toBe('column')
    expect(at('Home', {...wide, columnFits: false})).toBe('panel')
  })

  it('stays on the Sports screen, which has no panel beside it', () => {
    expect(at('Sports')).toBe('screen')
    expect(at('Sports', {columnFits: true, columnOpen: false})).toBe('screen')
    expect(hasSportsPanel('Sports', true)).toBe(false)
  })
})
