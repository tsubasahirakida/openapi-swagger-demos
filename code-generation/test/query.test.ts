// 404 が返ったとき、TanStack Query がエラーとして扱うかを比べる
import { QueryClient } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { getGetEventQueryOptions } from '../src/gen/query/events/events'
import { getGetEventQueryOptions as getThrowingOptions } from '../src/gen/query-throw/events/events'

const server = setupServer(
  http.get('*/events/:eventId', () =>
    HttpResponse.json(
      { type: 'about:blank', title: 'Not Found', status: 404 },
      { status: 404 },
    ),
  ),
)

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

const client = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } })

test('既定の設定では、404 が成功として返る', async () => {
  const data = await client().fetchQuery(getGetEventQueryOptions('evt_9'))
  expect(data.status).toBe(404)
})

test('forceSuccessResponse を足すと、404 は例外になる', async () => {
  const promise = client().fetchQuery(getThrowingOptions('evt_9'))
  await expect(promise).rejects.toMatchObject({
    status: 404,
    info: { title: 'Not Found' },
  })
})
