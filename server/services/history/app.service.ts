import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

export type AppLogAction = 'add' | 'expire' | 'delete' | 'duplicate'

interface RawAppLogLine {
  level?: number
  time?: number
  pid?: number
  hostname?: string
  deviceId?: number | string | null
  vendor?: string | null
  addressId?: number | string | null
  userId?: number | string | null
  recordId?: number | string | null
  action?: string | null
  carNumber?: string | null
  hours?: number | null
  comment?: string | null
  status?: number | null
  error?: string | null
  stack?: string | null
  msg?: string | null
  [key: string]: unknown
}

export interface AppHistoryItem {
  id: string
  time: number
  formattedTime: string
  level: number
  levelLabel: 'INFO' | 'WARN' | 'ERROR'
  action: AppLogAction | 'other'
  actionLabel: string
  deviceId: number | string | null
  vendor: string | null
  addressId: number | string | null
  userId: number | string | null
  recordId: number | string | null
  carNumber: string | null
  hours: number | null
  comment: string | null
  error: string | null
  stack: string | null
  msg: string
  raw: RawAppLogLine
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

function getLevelLabel(level: number): 'INFO' | 'WARN' | 'ERROR' {
  if (level >= 50) return 'ERROR'
  if (level >= 40) return 'WARN'
  return 'INFO'
}

function parseAppLine(entry: RawAppLogLine, index: number): AppHistoryItem | null {
  const rawAction = String(entry.action ?? '').trim()
  const rawMsg = String(entry.msg ?? '').trim()
  const rawError = entry.error ? String(entry.error) : null

  if (!rawAction && !rawMsg && !rawError && entry.deviceId === undefined) {
    return null
  }

  const time = Number(entry.time || Date.now())
  const level = Number(entry.level ?? 30)

  let action: AppHistoryItem['action'] = 'other'
  let actionLabel = 'Событие'

  if (rawAction === 'add') {
    action = 'add'
    actionLabel = 'Добавление'
  } else if (rawAction === 'expire') {
    action = 'expire'
    actionLabel = 'Истечение'
  } else if (rawAction === 'delete') {
    action = 'delete'
    actionLabel = 'Удаление'
  } else if (rawAction === 'duplicate') {
    action = 'duplicate'
    actionLabel = 'Дубликат'
  }

  return {
    id: `${time}_${index}`,
    time,
    formattedTime: formatDateTime(time),
    level,
    levelLabel: getLevelLabel(level),
    action,
    actionLabel,
    deviceId: entry.deviceId !== undefined && entry.deviceId !== null && entry.deviceId !== ''
      ? entry.deviceId
      : null,
    vendor: entry.vendor ? String(entry.vendor) : null,
    addressId: entry.addressId !== undefined && entry.addressId !== null && entry.addressId !== ''
      ? entry.addressId
      : null,
    userId: entry.userId !== undefined && entry.userId !== null && entry.userId !== ''
      ? entry.userId
      : null,
    recordId: entry.recordId !== undefined && entry.recordId !== null && entry.recordId !== ''
      ? entry.recordId
      : null,
    carNumber: entry.carNumber ? String(entry.carNumber) : null,
    hours: typeof entry.hours === 'number' ? entry.hours : null,
    comment: entry.comment ? String(entry.comment) : null,
    error: rawError,
    stack: entry.stack ? String(entry.stack) : null,
    msg: rawError || rawMsg || actionLabel,
    raw: entry
  }
}

export const appHistoryService = {
  async getAppHistory(): Promise<AppHistoryItem[]> {
    const logsDir = path.resolve(process.cwd(), 'logs')
    if (!fs.existsSync(logsDir)) {
      return []
    }

    const logFiles = fs.readdirSync(logsDir)
      .filter(file => file === 'app' || file.startsWith('app.'))
      .map(file => path.join(logsDir, file))

    const items: AppHistoryItem[] = []
    let index = 0

    for (const filePath of logFiles) {
      if (!fs.statSync(filePath).isFile()) continue

      const fileStream = fs.createReadStream(filePath)
      const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity })

      for await (const line of rl) {
        try {
          if (!line.trim()) continue
          const parsed = JSON.parse(line) as RawAppLogLine
          const item = parseAppLine(parsed, index++)
          if (item) {
            items.push(item)
          }
        } catch {
          // Игнорируем повреждённые строки
        }
      }
    }

    return items.sort((a, b) => b.time - a.time)
  }
}
