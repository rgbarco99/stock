/* The card that leaves the pile and lands on the ticket. It is a copy: the real one stays. */

import { reducedMotion } from './spring'

export function fly(oFrom: HTMLElement, fnTarget: () => HTMLElement | null): void {
  if (reducedMotion()) return
  const oStart = oFrom.getBoundingClientRect()
  const oCopy = oFrom.cloneNode(true) as HTMLElement
  Object.assign(oCopy.style, { position: 'fixed', left: `${oStart.left}px`, top: `${oStart.top}px`, width: `${oStart.width}px`, height: `${oStart.height}px`, margin: '0', zIndex: '15', pointerEvents: 'none', transformOrigin: 'center', boxShadow: '0 16px 32px -12px rgb(23 27 33 / 0.5)' })
  oCopy.setAttribute('aria-hidden', 'true')
  document.body.append(oCopy)
  // The ticket may be appearing right now: its place is known in the next frame
  requestAnimationFrame(() => {
    const oTarget = fnTarget()
    const oEnd = oTarget?.getBoundingClientRect()
    if (!oTarget || !oEnd?.width) return oCopy.remove()
    const fX = oEnd.left + oEnd.width / 2 - (oStart.left + oStart.width / 2)
    const fY = oEnd.top + oEnd.height / 2 - (oStart.top + oStart.height / 2)
    const fScale = oEnd.width / oStart.width
    const oFlight = oCopy.animate(
      [
        { transform: 'none', easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
        { transform: `translate(${fX * 0.12}px, ${Math.min(-14, fY * 0.02)}px) rotate(-3deg) scale(1.03)`, offset: 0.24, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' },
        { transform: `translate(${fX}px, ${fY}px) rotate(0) scale(${fScale})` },
      ],
      { duration: 460 },
    )
    const land = (): void => {
      oCopy.remove()
      oTarget.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' })
    }
    oFlight.onfinish = land
    oFlight.oncancel = () => oCopy.remove()
  })
}
