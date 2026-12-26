import {View} from 'react-native'
import {act, render} from '@testing-library/react-native'

let see: (isIntersecting: boolean) => void
const disconnect = jest.fn()

beforeAll(() => {
  Object.defineProperty(globalThis, 'IntersectionObserver', {
    configurable: true,
    value: class {
      disconnect = disconnect
      constructor(callback: (entries: {isIntersecting: boolean}[]) => void) {
        see = isIntersecting => callback([{isIntersecting}])
      }
      observe() {}
    },
  })
})
afterAll(() => {
  Reflect.deleteProperty(globalThis, 'IntersectionObserver')
})

it('follows a row in and out of the screen', () => {
  const {useOnScreen} =
    require('../useOnScreen') as typeof import('../useOnScreen')
  const seen: boolean[] = []
  function Row() {
    const {ref, isOnScreen} = useOnScreen()
    seen.push(isOnScreen)
    return <View ref={ref} />
  }
  const {unmount} = render(<Row />)
  act(() => see(true))
  act(() => see(false))
  expect(seen).toEqual([false, true, false])
  unmount()
  expect(disconnect).toHaveBeenCalled()
})
