import {useEffect, useRef, useState} from 'react'
import {type View} from 'react-native'

const isSupported = typeof IntersectionObserver !== 'undefined'

/** Whether a view is on screen, for questions that are only worth asking then. Always true off the web. */
export function useOnScreen() {
  const ref = useRef<React.ComponentRef<typeof View>>(null)
  const [isOnScreen, setIsOnScreen] = useState(!isSupported)
  useEffect(() => {
    // On the web a View's ref is its element
    const element = ref.current as unknown as Element | null
    if (!isSupported || !element) return
    const observer = new IntersectionObserver(entries =>
      setIsOnScreen(!!entries.at(-1)?.isIntersecting),
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return {ref, isOnScreen}
}
