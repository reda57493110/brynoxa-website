import { useEffect } from 'react'
import { at } from '@/i18n/admin'

/**
 * Admin edit screens (product form, "Complete your setup", Settings): while there are unsaved
 * changes, closing / reloading the tab asks first (the browser's own box), and so does clicking a
 * link inside the site — the side menu, a breadcrumb… (the app uses <Routes>, so React Router's
 * blocker is not available). New tabs, other websites and links to the same page are not stopped.
 */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      if (!window.confirm(at('common.leaveUnsaved'))) {
        // Caught before the app's own click handler: the link does not open
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty])
}
