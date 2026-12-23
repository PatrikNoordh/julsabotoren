// Counts down from what the TV said was left. Phone clocks differ, so no clock time is compared.

const everyMs = 200

export function countDown(
  timeLeftMs: number,
  show: (left: number) => void,
  now: () => number = () => performance.now(),
): () => void {
  const end = now() + timeLeftMs
  const timer = setInterval(() => show(Math.max(0, end - now())), everyMs)
  return () => clearInterval(timer)
}
