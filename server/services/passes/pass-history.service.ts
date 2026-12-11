import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

interface RawLogEvent {
  time: number
  carNumber: string
  deviceId: number
  addressId?: number
  action?: string
  status?: string
  label?: string
  comment?: string | null
  recordId?: number | string
  userId?: number | string | null
}

interface ParsedLogLine {
  time?: number
  carNumber?: string
  deviceId?: number
  addressId?: number
  action?: string
  status?: string
  label?: string
  comment?: string | null
  recordId?: number | string
  userId?: number | string | null
  msg?: string
  [key: string]: unknown
}

export interface SessionItem {
  time: number
  createdAt: number
  expiresAt: number
  carNumber: string
  comment: string | null
  addressId: number | null
  userId: number | string | null
  devicesStatus: Record<string, { status: string; label: string }>
}

export const passHistoryService = {
  async getClientPassHistory(userId: number, isAdmin: boolean): Promise<SessionItem[]> {
    const logsDir = path.resolve(process.cwd(), 'logs')
    if (!fs.existsSync(logsDir)) {
      return []
    }

    // Чистый поиск только по новому домену access
    const logFiles = fs.readdirSync(logsDir)
      .filter(file => file.startsWith('access'))
      .map(file => path.join(logsDir, file))

    const rawEvents: RawLogEvent[] = []

    for (const filePath of logFiles) {
      if (!fs.statSync(filePath).isFile()) continue

      const fileStream = fs.createReadStream(filePath)
      const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity })

      for await (const line of rl) {
        try {
          if (!line.trim()) continue
          const entry = JSON.parse(line) as ParsedLogLine

          // Проверяем сообщение от нашего нового accessLogger
          const isAccessEvent = entry.msg?.includes('Access event')
          if (!isAccessEvent) continue

          const targetUserId = entry.userId

          if (isAdmin || (targetUserId !== undefined && targetUserId !== null && Number(targetUserId) === Number(userId))) {
            rawEvents.push({
              time: Number(entry.time || Date.now()),
              carNumber: String(entry.carNumber || ''),
              deviceId: Number(entry.deviceId || 0),
              addressId: entry.addressId ? Number(entry.addressId) : undefined,
              action: String(entry.action || ''),
              status: String(entry.status || ''),
              label: String(entry.label || ''),
              comment: (entry.comment || null) as string | null,
              recordId: entry.recordId,
              userId: targetUserId ?? null
            })
          }
        } catch {
          // Игнорируем невалидные строки
        }
      }
    }

    const sessionsMap = new Map<string, SessionItem>()
    rawEvents.sort((a, b) => a.time - b.time)

    for (const ev of rawEvents) {
      const carNum = ev.carNumber
      const deviceId = ev.deviceId
      if (!carNum || !deviceId) continue

      let rawRecordId = ev.recordId || ev.time || undefined
      if (typeof rawRecordId === 'string' && rawRecordId.includes('_')) {
        rawRecordId = rawRecordId.split('_')[0]
      }

      const timeBucket = Math.floor(Number(rawRecordId) / 60000)
      const sessionKey = `${carNum}_${timeBucket}`

      if (!sessionsMap.has(sessionKey)) {
        const baseRecordId = String(rawRecordId)
        const createdAt = Number(baseRecordId.split('_')[0]) || ev.time

        sessionsMap.set(sessionKey, {
          time: ev.time,
          createdAt,
          expiresAt: ev.time,
          carNumber: carNum,
          comment: ev.comment || null,
          addressId: ev.addressId ? Number(ev.addressId) : null,
          userId: ev.userId ?? null,
          devicesStatus: {}
        })
      }

      const currentSession = sessionsMap.get(sessionKey)!

      // Не затираем найденный userId пустым значением, но подхватываем если раньше не было
      if (
        (currentSession.userId === null || currentSession.userId === undefined || currentSession.userId === '') &&
        ev.userId !== null &&
        ev.userId !== undefined &&
        ev.userId !== ''
      ) {
        currentSession.userId = ev.userId
      }

      if (ev.time > currentSession.expiresAt) {
        currentSession.expiresAt = ev.time
      }
      if (ev.time > currentSession.time) {
        currentSession.time = ev.time
      }

      currentSession.devicesStatus[deviceId] = {
        status: ev.status || 'success',
        label: ev.label || 'Обработано'
      }
    }

    return Array.from(sessionsMap.values()).sort((a, b) => b.time - a.time)
  }
}
