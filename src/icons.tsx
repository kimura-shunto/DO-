export function Basketball({ size = 24 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8.75"/>
    <path d="M3.25 12h17.5M12 3.25v17.5M6 5.65c4.55 3.3 4.55 9.4 0 12.7m12-12.7c-4.55 3.3-4.55 9.4 0 12.7" transform="rotate(25 12 12)"/>
  </svg>
}

export function OpenBook({ size = 24 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 6.4C9.5 4.5 6.5 4.2 3.5 5.2v12.7c3-1 6-.7 8.5 1.2 2.5-1.9 5.5-2.2 8.5-1.2V5.2c-3-1-6-.7-8.5 1.2Zm0 0v12.7"/>
    <path d="M6.5 8.8c1.1-.1 2.1 0 3 .4m5 0c.9-.4 1.9-.5 3-.4"/>
  </svg>
}

export function ClubMark() {
  return <img className="club-mark-image" src={iconImage} alt="" aria-hidden="true" />
}

import iconImage from './assets/basudo-icon.png'

