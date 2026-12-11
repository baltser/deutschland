import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

interface RawQueueLogLine {
  level?: number
  time?: number
  pid?: number
  hostname?: string
  recordId?: number | string | null
  deviceId?: number | string | null
  carNumber?: string | null
  vendor?: string | null
  error?: string | null
  stack?: string | null
  msg?: string | null
  [key: string]: unknown
}

export interface QueueHistoryItem {
  id: string
  time: number
  formattedTime: string
  level: number
  levelLabel: 'INFO' | 'WARN' | 'ERROR'
  recordId: string | null
  deviceId: number | string | null
  carNumber: string | null
  vendor: string | null
  error: string | null
  stack: string | null
  msg: string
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

function extractCarNumber(entry: RawQueueLogLine, msg: string): string | null {
  if (entry.carNumber && String(entry.carNumber).trim()) {
    return String(entry.carNumber).trim()
  }

  const match = msg.match(
    /(?:задачи для|номера|удалено:|номер)\s+([A-ZА-ЯЁ0-9]+)/i
  )
  return match?.[1] ? match[1].trim() : null
}

function parseQueueLine(entry: RawQueueLogLine, index: number): QueueHistoryItem | null {
  const rawMsg = String(entry.msg ?? '').trim()
  const rawError = entry.error ? String(entry.error).trim() : null

  if (!rawMsg && !rawError && entry.recordId === undefined && entry.deviceId === undefined) {
    return null
  }

  const time = Number(entry.time || Date.now())
  const level = Number(entry.level ?? 30)
  const msg = rawMsg || rawError || 'Событие очереди'

  return {
    id: `${time}_${index}`,
    time,
    formattedTime: formatDateTime(time),
    level,
    levelLabel: getLevelLabel(level),
    recordId: entry.recordId !== undefined && entry.recordId !== null && entry.recordId !== ''
      ? String(entry.recordId)
      : null,
    deviceId: entry.deviceId !== undefined && entry.deviceId !== null && entry.deviceId !== ''
      ? entry.deviceId
      : null,
    carNumber: extractCarNumber(entry, msg),
    vendor: entry.vendor ? String(entry.vendor) : null,
    error: rawError,
    stack: entry.stack ? String(entry.stack) : null,
    msg
  }
}

export const queueHistoryService = {
  async getQueueHistory(): Promise<QueueHistoryItem[]> {
    const logsDir = path.resolve(process.cwd(), 'logs')
    if (!fs.existsSync(logsDir)) {
      return []
    }

    const logFiles = fs.readdirSync(logsDir)
      .filter(file => file === 'queue' || file.startsWith('queue.'))
      .map(file => path.join(logsDir, file))

    const items: QueueHistoryItem[] = []
    let index = 0

    for (const filePath of logFiles) {
      if (!fs.statSync(filePath).isFile()) continue

      const fileStream = fs.createReadStream(filePath)
      const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity })

      for await (const line of rl) {
        try {
          if (!line.trim()) continue
          const parsed = JSON.parse(line) as RawQueueLogLine
          const item = parseQueueLine(parsed, index++)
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
