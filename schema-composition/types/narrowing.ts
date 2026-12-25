// Orval が生成した型を使い、kind の分岐で型が絞れることを確かめる
import type { Venue } from '../.tmp/api/venue'

export function describeVenue(venue: Venue): string {
  // この中では OnlineVenue になるので、url が読める
  if (venue.kind === 'online') return venue.url
  // ここでは OnsiteVenue になるので、address が読める
  return venue.address
}
