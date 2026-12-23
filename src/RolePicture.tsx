import type { Role } from './game/view.ts'
import { theme } from './themes/workshop/theme.ts'

/**
 * The same elf in the same colors for both roles, so that the light from the screen tells
 * nothing. The nice one smiles under a star, the mischievous one winks and sticks out its
 * tongue under a snowflake.
 */
export function RolePicture({ role, label }: { role: Role; label: string }) {
  const { card, hat, face, line, trim } = theme.roleColors
  const naughty = role === 'saboteur'
  return (
    <svg className="role-picture" viewBox="0 0 100 100" role="img" aria-label={label}>
      <rect width="100" height="100" rx="12" fill={card} />
      <path d="M16 58 3 40 24 46ZM84 58 97 40 76 46Z" fill={face} />
      <circle cx="50" cy="62" r="30" fill={face} />
      <path d="M21 46Q30 6 62 8Q80 10 86 28L72 24Q78 34 79 46Z" fill={hat} />
      <rect x="20" y="40" width="60" height="9" rx="4" fill={trim} />
      <circle cx="87" cy="29" r="6" fill={trim} />
      <text x="50" y="35" textAnchor="middle" fontSize="20" fill={trim}>
        {naughty ? '❄' : '★'}
      </text>
      <g fill="none" stroke={line} strokeWidth="3.5" strokeLinecap="round">
        {naughty ? (
          <>
            <path d="M32 54 45 60M68 54 55 60" />
            <path d="M58 66q5-4 10 0" />
            <path d="M34 74Q52 88 68 70" />
          </>
        ) : (
          <>
            <path d="M33 57q6-5 12 0M55 57q6-5 12 0" />
            <path d="M34 72Q50 90 66 72" />
          </>
        )}
      </g>
      <g fill={line}>
        <circle cx="39" cy="65" r="4" />
        {!naughty && <circle cx="61" cy="65" r="4" />}
      </g>
      {naughty && <path d="M52 80q4 12 11 7q3-4 0-10Z" fill={hat} stroke={line} strokeWidth="2" />}
    </svg>
  )
}
