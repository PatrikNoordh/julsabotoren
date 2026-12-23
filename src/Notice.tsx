/** A full-screen message: the picture carries it, the text is a complement. */
export function Notice({ picture, text }: { picture: string; text: string }) {
  return (
    <div className="notice" role="status">
      <span className="picture" role="img" aria-label={text}>
        {picture}
      </span>
      <p>{text}</p>
    </div>
  )
}
