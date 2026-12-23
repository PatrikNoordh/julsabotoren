import type { ReactNode } from 'react'

/** A full-screen message: the picture carries it, the text is a complement. */
export function Notice(props: { picture: string; text: string; children?: ReactNode }) {
  return (
    <div className="notice" role="status">
      <span className="picture" role="img" aria-label={props.text}>
        {props.picture}
      </span>
      <p>{props.text}</p>
      {props.children}
    </div>
  )
}
