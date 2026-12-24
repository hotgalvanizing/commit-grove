import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchContributions, parseContributions } from '../src/contributions.js'

const week = [
  { date: '2023-12-31', count: 8 },
  { date: '2024-01-01', count: 0 },
  { date: '2024-01-02', count: 2 }
]
const expected = week.slice(1)
const response = { contributions: week.slice().reverse() }

test('v4 flat or nested JSON, sorted by date, with zero-count days preserved', () => {
  const nested = { contributions: { 2024: { 1: { 1: week[1], 2: week[2] } } } }
  for (const input of [response, nested, week]) {
    assert.deepEqual(parseContributions(JSON.stringify(input), '2024'), expected)
  }
})

test('GitHub GraphQL calendar or complete response with adjacent year dates', () => {
  const contributionDays = week.map(({ date, count }) => ({ date, contributionCount: count }))
  const calendar = { weeks: [{ contributionDays }] }
  const account = { contributionsCollection: { contributionCalendar: calendar } }
  for (const input of [calendar, { data: { user: account } }, { data: { viewer: account } }]) {
    assert.deepEqual(parseContributions(JSON.stringify(input), 2024), expected)
  }
})

test('CSV accepts BOM, quotes, CRLF, leap days, counts or exact heights', () => {
  const counts = '\uFEFF"date", "count"\r\n"2024-01-02",2\r\n2024-01-01,0\r\n'
  assert.deepEqual(parseContributions(counts, 2024), expected)
  assert.deepEqual(parseContributions('date,height_mm\n2024-02-29,1.65', 2024),
    [{ date: '2024-02-29', height_mm: 1.65 }])
})

test('rejects malformed, incomplete, ambiguous, or out-of-range data', () => {
  const cases = [
    ['', /没有/], ['{', /JSON/], ['{"errors":[{}]}', /错误/], ['[]', /2024/],
    ['date,count\n2023-01-01,4', /2024/],
    ['date,count\n2024-01-01,4\n2024-01-01,5', /重复/],
    ['date,count\n2024-02-30,0', /日期/],
    ['date,count\n2024-02-01,', /第 2 行/],
    ['date,count\n2024-02-01,1.1', /整数/],
    ['date,height_mm\n2024-02-01,0.1', /柱高/],
    ['[{"date":"2024-01-02","count":null}]', /整数/],
    ['[{"date":"2024-01-02","count":1,"height_mm":2}]', /分别/],
  ]
  for (const [input, error] of cases) assert.throws(() => parseContributions(input, 2024), error)
})

test('public query sends one year with credentials omitted, rejects invalid input before fetch', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(response))
  for (const name of ['', 'bad--name', 'path/name', 'a'.repeat(40)]) {
    await assert.rejects(fetchContributions(name, 2024), /用户名/)
  }
  await assert.rejects(fetchContributions('octocat', '2024&y=2025'), /年份/)
  await assert.rejects(fetchContributions('octocat', 2024, { signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.deepEqual(await fetchContributions('octocat', 2024), expected)
  assert.equal(request.mock.callCount(), 1)
  const [url, options] = request.mock.calls[0].arguments
  assert.equal(url, 'https://github-contributions-api.jogruber.de/v4/octocat?y=2024')
  assert.equal(options.credentials, 'omit')
  assert.equal(options.referrerPolicy, 'no-referrer')
})

test('network, invalid API content, rate limits and missing user give readable errors', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError() })
  await assert.rejects(fetchContributions('octocat', 2024), /网络/)
  for (const [status, reason] of [[200, /返回异常/], [404, /用户名/], [429, /频繁/], [503, /暂不可用/]]) {
    request.mock.mockImplementation(async () => new Response('<html>', { status }))
    await assert.rejects(fetchContributions('octocat', 2024), reason)
  }
})
