import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

export interface LogEntry {
  time?: string | number
  formattedTime?: string
  level?: number | string
  msg?: string
  action?: string
  status?: string
  error?: string
  comment?: string
  carNumber?: string
  phone?: string
  role?: string
  deviceId?: number | string
  addressId?: number | string
  userId?: number | string
  recordId?: string | number
  [key: string]: unknown
}

// Белый список разрешенных доменов логов для безопасности
const ALLOWED_DOMAINS = ['app', 'access', 'queue', 'auth', 'devices']

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const domain = (typeof query.domain === 'string' ? query.domain : 'app').toLowerCase()
  const search = (typeof query.search === 'string' ? query.search : '').toLowerCase()
  const limit = Number(query.limit) || 100

  if (!ALLOWED_DOMAINS.includes(domain)) {
    throw createError({ statusCode: 400, message: 'Недопустимый домен логов' })
  }

  const logsDir = path.resolve(process.cwd(), 'logs')
  if (!fs.existsSync(logsDir)) {
    return { logs: [], total: 0 }
  }

  const logFiles = fs.readdirSync(logsDir)
    .filter(file => file === domain || file.startsWith(`${domain}.`))
    .map(file => path.join(logsDir, file))

  const logs: LogEntry[] = []

  for (const filePath of logFiles) {
    if (!fs.statSync(filePath).isFile()) continue

    const fileStream = fs.createReadStream(filePath)
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    })

    for await (const line of rl) {
      if (!line.trim()) continue
      try {
        const parsed = JSON.parse(line) as LogEntry
        const logObj: LogEntry = { ...parsed }

        if (logObj.time) {
          logObj.formattedTime = new Date(logObj.time).toLocaleString('ru-RU')
        }

        if (search) {
          const lineStr = JSON.stringify(logObj).toLowerCase()
          if (!lineStr.includes(search)) continue
        }

        logs.push(logObj)
      } catch {
        // Игнорируем поврежденные строки
      }
    }
  }

  const sortedLogs = logs.reverse()
  const paginatedLogs = sortedLogs.slice(0, limit)

  return {
    domain,
    logs: paginatedLogs,
    total: logs.length
  }
})
