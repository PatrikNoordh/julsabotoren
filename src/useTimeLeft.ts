import { useEffect, useState } from 'react'
import { countDown } from './countDown.ts'

/** Counts down from what the TV last said was left. Each new view from it starts over. */
export function useTimeLeft(view: object, ms: number | null): number | null {
  const [counted, setCounted] = useState<{ view: object; left: number } | null>(null)
  useEffect(() => {
    if (!ms) return
    return countDown(ms, (left) => setCounted({ view, left }))
  }, [view, ms])
  return counted?.view === view ? counted.left : ms
}
