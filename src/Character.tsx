import { theme } from './themes/workshop/theme.ts'

/** A round elf face in the character's color, with its symbol big on the front. */
export function Character({ character, label }: { character: number; label: string }) {
  const look = theme.characters[character]
  if (!look) return null
  return (
    <svg
      className="character"
      viewBox="0 0 100 100"
      // Without a label it is decoration inside something that has one.
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <circle cx="50" cy="50" r="49" fill={look.color} />
      <g fill={theme.colors.ink}>
        <circle cx="37" cy="21" r="5" />
        <circle cx="63" cy="21" r="5" />
        <path fillRule="evenodd" transform="translate(23 33) scale(0.54)" d={look.symbol} />
      </g>
    </svg>
  )
}
