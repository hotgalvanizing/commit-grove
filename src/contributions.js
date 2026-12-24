// Public contribution counts via https://github.com/grubersjoe/github-contributions-api
// Files are parsed locally. Only fetchContributions makes a network request.
const endpoint = 'https://github-contributions-api.jogruber.de/v4/'

function checkYear(year) {
  if (!/^[1-9]\d{3}$/.test(String(year))) throw new Error('请指定四位年份。')
}

function jsonRows(text, year) {
  let root
  try {
    root = JSON.parse(text)
  } catch {
    throw new Error('JSON 格式有误，请检查文件是否完整。')
  }
  if (root?.error || root?.errors?.length) {
    throw new Error('JSON 中包含查询错误，请重新导出贡献日历。')
  }
  if (Array.isArray(root)) return root
  if (Array.isArray(root?.contributions)) return root.contributions
  // The v4 API also offers ?format=nested grouping by year, month and day.
  if (root?.contributions && typeof root.contributions === 'object') {
    return Object.values(root.contributions[year] ?? {}).flatMap(month => Object.values(month ?? {}))
  }

  // Accept a GraphQL response, a contributionsCollection or the calendar itself.
  const data = root?.data ?? root
  const account = data?.user ?? data?.viewer ?? data
  const collection = account?.contributionsCollection ?? account
  const weeks = (collection?.contributionCalendar ?? collection)?.weeks
  if (!Array.isArray(weeks)) {
    throw new Error('未找到贡献日历，请导入贡献 API 的 JSON 或 GitHub GraphQL 的 contributionCalendar。')
  }
  return weeks.flatMap(week => {
    if (!Array.isArray(week?.contributionDays)) throw new Error('日历缺少 contributionDays。')
    return week.contributionDays
  })
}

function csvRows(text) {
  // Both columns contain scalar dates or numbers, so embedded commas are invalid.
  const fields = line => line.split(',').map(s => s.trim().replace(/^"([^"]*)"$/, '$1').trim())
  const lines = text.split(/\r\n?|\n/)
  const header = fields(lines[0])
  const key = header[1]
  if (header.length !== 2 || header[0] !== 'date' || !['count', 'height_mm'].includes(key)) {
    throw new Error('CSV 表头应为 date,count 或 date,height_mm。')
  }
  const rows = []
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    const row = fields(lines[i])
    if (row.length !== 2 || !/^\d+(?:\.\d+)?$/.test(row[1])) {
      throw new Error(`CSV 第 ${i + 1} 行应包含日期和一个非负数。`)
    }
    rows.push({ date: row[0], [key]: Number(row[1]) })
  }
  return rows
}

/** Keep zero-count days distinct from missing dates. Never infer missing days. */
export function parseContributions(text, year) {
  checkYear(year)
  if (typeof text !== 'string' || !text.trim()) throw new Error('没有可读取的贡献数据。')
  if (text.length > 4 * 1024 * 1024) throw new Error('数据过大，请仅导出所需年份。')
  const source = text.trim()
  const rows = /^[\[{]/.test(source) ? jsonRows(source, year) : csvRows(source)
  const days = new Map()
  let kind
  for (const row of rows) {
    const date = row?.date
    const time = typeof date === 'string' ? Date.parse(date) : NaN
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) {
      throw new Error('发现无效日期，请使用 YYYY-MM-DD 格式并检查实际天数。')
    }
    if (!date.startsWith(`${year}-`)) continue
    if (days.has(date)) throw new Error(`${date} 的记录重复，请检查文件。`)
    const key = 'height_mm' in row ? 'height_mm' : 'count'
    if ((kind && kind !== key) || (key === 'height_mm' && ('count' in row || 'contributionCount' in row))) {
      throw new Error('请分别导入贡献数和柱高数据。')
    }
    kind = key
    const value = key === 'count' ? row.count ?? row.contributionCount : row.height_mm
    if (key === 'count' && (!Number.isSafeInteger(value) || value < 0)) {
      throw new Error(`${date} 的贡献数必须是非负整数。`)
    }
    if (key === 'height_mm' && (!Number.isFinite(value) || value < 0.2 || value > 100)) {
      throw new Error(`${date} 的柱高需在 0.2 至 100 mm 之间。`)
    }
    days.set(date, { date, [key]: value })
  }
  if (!days.size) throw new Error(`未找到 ${year} 年的日历数据，请检查年份。`)
  return Array.from(days.values()).sort((a, b) => a.date.localeCompare(b.date))
}

/** Queries only the selected year. No GitHub token, credentials or local file data. */
export async function fetchContributions(username, year, { signal } = {}) {
  checkYear(year)
  const name = String(username ?? '').trim()
  if (name.length > 39 || !/^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/.test(name)) {
    throw new Error('请填写有效的 GitHub 用户名，限 1 至 39 位字母、数字，单个连字符可放在中间。')
  }
  signal?.throwIfAborted()
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(cancel, 15000)
  let response, text
  try {
    response = await fetch(`${endpoint}${name}?y=${year}`, {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal
    })
    if (response.ok) text = await response.text()
  } catch {
    signal?.throwIfAborted()
    if (controller.signal.aborted) throw new Error('读取贡献数据超时，请稍后再试或导入本地文件。')
    throw new Error('无法连接贡献数据服务，请检查网络或导入本地文件。')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
  if (response.status === 404) throw new Error('找不到该用户的公开贡献日历，请检查 GitHub 用户名。')
  if (response.status === 429) throw new Error('请求过于频繁，请等待 10 秒再试。')
  if (response.status === 400) throw new Error('贡献查询无效，请检查用户名和年份。')
  if (!response.ok) throw new Error(`贡献数据服务暂不可用（${response.status}），请稍后再试或导入本地文件。`)
  if (!text.trimStart().startsWith('{')) throw new Error('贡献数据服务返回异常，请稍后再试或导入本地文件。')
  return parseContributions(text, year)
}
