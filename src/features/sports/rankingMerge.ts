import {type RankedTeam} from './state'

/** The teams of `x` that are in `y` too, as one string, to compare two orders. */
const order = (x: RankedTeam[], y: RankedTeam[]) =>
  x
    .filter(e => y.some(o => o.subject === e.subject))
    .map(e => e.subject)
    .join()

/**
 * A draft on top of a list that was saved anew since: only what the person
 * changed (`base` to `draft`) is changed in `saved`. A team they didn't remove
 * stays, and one that was removed elsewhere stays away.
 */
export function mergeRanking(
  base: RankedTeam[],
  draft: RankedTeam[],
  saved: RankedTeam[],
): RankedTeam[] {
  const find = (list: RankedTeam[], e: RankedTeam) =>
    list.find(x => x.subject === e.subject)
  const isKept = (e: RankedTeam) =>
    find(base, e) ? !!find(draft, e) && !!find(saved, e) : true
  const isReordered =
    order(draft, base) !== order(base, draft) ||
    // Nothing is known of the order it started from, so theirs counts
    (!base.length && order(draft, saved) !== order(saved, draft))
  const [first, second] = isReordered ? [draft, saved] : [saved, draft]

  const merged = first.filter(isKept)
  const others = second.filter(isKept)
  others.forEach((e, i) => {
    if (find(merged, e)) return
    // Next to the team it was next to: the one above it, else the one below
    const above = others.slice(0, i).findLast(x => find(merged, x))
    const below = others.slice(i).find(x => find(merged, x))
    const at = above
      ? merged.findIndex(x => x.subject === above.subject) + 1
      : below
        ? merged.findIndex(x => x.subject === below.subject)
        : merged.length
    merged.splice(at, 0, e)
  })
  return merged.map(e => {
    const mine = find(draft, e)
    const theirs = find(saved, e)
    if (!mine || !theirs) return e
    const before = find(base, e)
    const note = before
      ? mine.note === before.note
        ? theirs.note
        : mine.note
      : mine.note || theirs.note
    return {...mine, note}
  })
}
