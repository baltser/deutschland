import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

interface RawAuthLogLine {
  level?: number
  time?: number
  pid?: number
  hostname?: string
  userId?: number | string | null
  role?: string | null
  phone?: string | null
  action?: string | null
  msg?: string | null
  [key: string]: unknown
}

export interface AuthHistoryItem {
  id: string
  time: number
  formattedTime: string
  level: number
  action: 'login' | 'failed_login' | 'register' | 'other'
  outcomeLabel: string
  reasonLabel: string | null
  userId: number | string | null
  role: string | null
  phone: string | null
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

function parseAuthLine(entry: RawAuthLogLine, index: number): AuthHistoryItem | null {
  const rawAction = String(entry.action ?? '').trim()
  const rawMsg = String(entry.msg ?? '').trim()

  if (!rawAction && !rawMsg) return null

  const time = Number(entry.time || Date.now())
  const level = Number(entry.level ?? 30)

  let action: AuthHistoryItem['action'] = 'other'
  let outcomeLabel = 'Событие авторизации'
  let reasonLabel: string | null = null

  if (rawAction === 'login') {
    action = 'login'
    outcomeLabel = 'Успешный вход'
  } else if (rawAction === 'failed_login') {
    action = 'failed_login'
    outcomeLabel = 'Ошибка входа'
    const lowerMsg = rawMsg.toLowerCase()
    if (lowerMsg.includes('несуществующим номером')) {
      reasonLabel = 'Номер не найден'
    } else if (lowerMsg.includes('неверный пароль')) {
      reasonLabel = 'Неверный пароль'
    } else {
      reasonLabel = 'Отклонено'
    }
  } else if (rawAction === 'register') {
    action = 'register'
    outcomeLabel = 'Регистрация'
  }

  return {
    id: `${time}_${index}`,
    time,
    formattedTime: formatDateTime(time),
    level,
    action,
    outcomeLabel,
    reasonLabel,
    userId: entry.userId !== undefined && entry.userId !== null && entry.userId !== ''
      ? entry.userId
      : null,
    role: entry.role ? String(entry.role) : null,
    phone: entry.phone ? String(entry.phone) : null,
    msg: rawMsg || outcomeLabel
  }
}

export const authHistoryService = {
  async getAuthHistory(): Promise<AuthHistoryItem[]> {
    const logsDir = path.resolve(process.cwd(), 'logs')
    if (!fs.existsSync(logsDir)) {
      return []
    }

    const logFiles = fs.readdirSync(logsDir)
      .filter(file => file === 'auth' || file.startsWith('auth.'))
      .map(file => path.join(logsDir, file))

    const items: AuthHistoryItem[] = []
    let index = 0

    for (const filePath of logFiles) {
      if (!fs.statSync(filePath).isFile()) continue

      const fileStream = fs.createReadStream(filePath)
      const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity })

      for await (const line of rl) {
        try {
          if (!line.trim()) continue
          const parsed = JSON.parse(line) as RawAuthLogLine
          const item = parseAuthLine(parsed, index++)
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
