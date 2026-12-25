// 予約 API を呼ぶ小さなクライアント
// 呼び先は API_BASE_URL で切り替える（実装前はモック、できたら本物）
const baseUrl = process.env.API_BASE_URL ?? 'http://127.0.0.1:4010'
const token = process.env.API_TOKEN ?? 'example-token'

// prefer はモックに返し方を指定する値。本物のサーバーを呼ぶときは指定しない
async function call(path, { prefer, headers, ...init } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { ...headers, ...(prefer && { Prefer: prefer }) },
  })
  return { status: res.status, body: await res.json() }
}

const events = await call('/events', { prefer: process.env.PREFER_EVENTS })
if (events.status !== 200) {
  console.log(`一覧を取得できない: ${events.body.title}`)
  process.exit(1)
}
console.log(events.body.length === 0 ? '勉強会はまだありません' : `勉強会: ${events.body.length}件`)
for (const event of events.body) {
  console.log(`- ${event.title}（残り ${event.capacity - event.reservedCount} 席）`)
}

const reservation = await call('/events/evt_1/reservations', {
  method: 'POST',
  prefer: process.env.PREFER_RESERVATION,
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ attendeeName: '山田花子' }),
})
if (reservation.status === 201) {
  console.log(`予約しました: ${reservation.body.id}`)
} else if (reservation.body.type?.endsWith('/event-full')) {
  console.log('満席のため予約できません')
} else if (reservation.body.type?.endsWith('/already-reserved')) {
  console.log('すでに予約しています')
} else {
  console.log(`予約できません: ${reservation.body.title}`)
}
