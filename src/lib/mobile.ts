import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { useApp } from './store'

// Mobile browsers disagree on whether the keyboard shrinks the layout or just
// the visual viewport. Read the visible bounds without turning off pinch zoom.
export function useMobileViewport() {
  useEffect(() => {
    const root = document.documentElement,
      view = window.visualViewport
    let frame = 0,
      timer = 0
    let wasEditing = false
    let restingHeight = innerHeight,
      restingWidth = innerWidth
    function measure() {
      const active = document.activeElement
      const editing =
        active instanceof HTMLTextAreaElement ||
        (active instanceof HTMLInputElement &&
          /^(text|search|url|email|tel|number|password)$/.test(active.type))
      if (view && Math.abs(view.scale - 1) > 0.02) return
      const height = view?.height || innerHeight
      root.style.setProperty('--visible-height', height + 'px')
      root.style.setProperty('--visible-top', (view?.offsetTop || 0) + 'px')
      if (!editing || Math.abs(innerWidth - restingWidth) > 70) {
        restingHeight = innerHeight
        restingWidth = innerWidth
      }
      const keyboard = editing && Math.max(innerHeight, restingHeight) - height > 90
      root.classList.toggle('typing', keyboard)
      if ((editing && !wasEditing) || (editing && document.body.classList.contains('locked'))) {
        clearTimeout(timer)
        timer = window.setTimeout(() => {
          const sheet = active?.closest<HTMLElement>('.sheet')
          if (active !== document.activeElement || !sheet) return
          const top =
            sheet.getBoundingClientRect().top + (sheet.querySelector('.sheet-top')?.clientHeight ?? 0) + 10
          const bottom = sheet.getBoundingClientRect().bottom - 14
          const box = active.getBoundingClientRect()
          if (box.bottom > bottom || box.top < top) sheet.scrollTop += box.top - top
        }, 150)
      }
      wasEditing = editing
    }
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    view?.addEventListener('resize', schedule)
    view?.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    window.addEventListener('focusin', schedule)
    window.addEventListener('focusout', schedule)
    return () => {
      view?.removeEventListener('resize', schedule)
      view?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('focusin', schedule)
      window.removeEventListener('focusout', schedule)
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [])
}

// Keep one browser history boundary for the active workspace. Back returns
// through nested panels one step at a time, then home, then the previous site.
export function usePhoneBack() {
  const { stack, tab, pop, navigate } = useApp()
  const current = useRef({ stack, tab, pop, navigate })
  current.current = { stack, tab, pop, navigate }
  const engaged = !!stack.length || tab !== 'home'
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return
    function anchor() {
      if (!history.state?.heartnest) history.pushState({ heartnest: true }, '', location.href)
    }
    if (engaged) anchor()
    function onBack() {
      const { stack, tab, pop, navigate } = current.current
      if (location.hash || history.state?.heartnest) return
      if (stack.length) {
        if (stack.length > 1 || tab !== 'home') anchor()
        pop()
      } else if (tab !== 'home') navigate('home')
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [engaged])
}
