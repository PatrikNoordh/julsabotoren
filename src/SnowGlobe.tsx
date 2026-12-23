import { theme } from './themes/workshop/theme.ts'

/** The button every phone has at work. Drawn, as there is no snow globe among the emoji. */
export function SnowGlobe() {
  const { glass, snow, tree, base } = theme.globeColors
  return (
    <svg className="snow-globe" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="44" r="40" fill={glass} stroke={snow} strokeWidth="5" />
      <path d="M50 24 66 48H58L72 68H28L42 48H34Z" fill={tree} />
      <path d="M18 68Q50 56 82 68Q68 82 50 82Q32 82 18 68Z" fill={snow} />
      <g fill={snow}>
        <circle cx="28" cy="32" r="4" />
        <circle cx="70" cy="26" r="4" />
        <circle cx="76" cy="50" r="3" />
        <circle cx="24" cy="52" r="3" />
        <circle cx="50" cy="13" r="3" />
      </g>
      <path d="M22 78H78L86 96H14Z" fill={base} stroke={snow} strokeWidth="3" />
    </svg>
  )
}
