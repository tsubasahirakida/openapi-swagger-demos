// 生成した MSW のハンドラと fetch のクライアントを、つないで動かす
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest'
import { getEvent } from '../src/gen/fetch/events/events'
import {
  getEventsMock,
  getGetEventMockHandler,
} from '../src/gen/fetch/events/events.msw'

// 引数なしで作ったハンドラは、仕様ファイルから作った適当な値を返す
const server = setupServer(...getEventsMock())

// MSW 3 で、この指定の名前は onUnhandledRequest から onUnhandledFrame に変わった
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

test('引数なしのハンドラは、200 と適当な値を返す', async () => {
  const res = await getEvent('evt_1')
  if (res.status !== 200) throw new Error('200 ではない')
  expect(res.data.capacity).toBeGreaterThanOrEqual(1)
  // id の pattern は ^evt_[0-9]+$ だが、^ と $ が値にそのまま入る
  expect(res.data.id).toMatch(/^\^evt_\d+\$$/)
})

test('テストで使う値は、引数で差し替える', async () => {
  server.use(
    getGetEventMockHandler({
      id: 'evt_1',
      title: 'API 設計の勉強会',
      capacity: 20,
      reservedCount: 20,
      startsAt: '2027-02-10T19:00:00+09:00',
      venue: { kind: 'onsite', address: '東京' },
    }),
  )
  const res = await getEvent('evt_1')
  if (res.status !== 200) throw new Error('200 ではない')
  expect(res.data.capacity - res.data.reservedCount).toBe(0)
})
