import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

interface RawAccessLogEntry {
  level?: number
  time?: number
  pid?: number
  hostname?: string
  userId?: number | string | null
  carNumber?: string
  deviceId?: number | string
  addressId?: number | string | null
  action?: string
  status?: string
  label?: string
  comment?: string | null
  recordId?: number | string
  error?: string | null
  msg?: string
  [key: string]: unknown
}

export interface AdminAccessDeviceStatus {
  status: string
  label: string
  action?: string
  error?: string | null
  time: number
}

export interface AdminAccessSessionItem {
  sessionKey: string
  time: number
  createdAt: number
  expiresAt: number
  carNumber: string
  comment: string | null
  addressId: number | null
  userId: number | string | null
  devicesStatus: Record<string, AdminAccessDeviceStatus>
  hasErrors: boolean
}

function resolveBaseRecordId(recordId: number | string | undefined, fallbackTime: number): number {
  if (recordId === undefined || recordId === null || recordId === '') {
    return fallbackTime
  }
  const rawStr = String(recordId)
  const basePart = rawStr.includes('_') ? rawStr.split('_')[0] : rawStr
  const parsed = Number(basePart)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackTime
}

function getAccessLogFiles(logsDir: string): string[] {
  if (!fs.existsSync(logsDir)) {
    return []
  }

  return fs.readdirSync(logsDir)
    .filter(file => file === 'access' || file.startsWith('access.'))
    .map(file => path.join(logsDir, file))
    .filter((filePath) => {
      try {
        return fs.statSync(filePath).isFile()
      } catch {
        return false
      }
    })
}

export const adminAccessLogService = {
  async getAllAccessSessions(logsDir = path.resolve(process.cwd(), 'logs')): Promise<AdminAccessSessionItem[]> {
    const logFiles = getAccessLogFiles(logsDir)
    if (logFiles.length === 0) {
      return []
    }

    const rawEvents: Array<{
      time: number
      carNumber: string
      deviceId: number
      addressId: number | null
      action: string
      status: string
      label: string
      comment: string | null
      error: string | null
      recordId?: number | string
      userId: number | string | null
    }> = []

    for (const filePath of logFiles) {
      const fileStream = fs.createReadStream(filePath)
      const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity })

      for await (const line of rl) {
        if (!line.trim()) continue

        try {
          const entry = JSON.parse(line) as RawAccessLogEntry
          if (!entry.msg?.includes('Access event')) continue

          const carNumber = String(entry.carNumber || '').trim()
          const deviceId = Number(entry.deviceId || 0)
          if (!carNumber || !deviceId) continue

          const time = Number(entry.time || Date.now())
          const userId = entry.userId !== undefined && entry.userId !== null && entry.userId !== ''
            ? entry.userId
            : null
          const addressId = entry.addressId !== undefined && entry.addressId !== null && entry.addressId !== ''
            ? Number(entry.addressId)
            : null

          rawEvents.push({
            time,
            carNumber,
            deviceId,
            addressId,
            action: String(entry.action || ''),
            status: String(entry.status || 'success'),
            label: String(entry.label || 'Обработано'),
            comment: entry.comment ? String(entry.comment) : null,
            error: entry.error ? String(entry.error) : null,
            recordId: entry.recordId,
            userId
          })
        } catch {
          // Пропускаем повреждённые или невалидные JSON-строки
        }
      }
    }

    rawEvents.sort((a, b) => a.time - b.time)

    const sessionsMap = new Map<string, AdminAccessSessionItem>()

    for (const ev of rawEvents) {
      const baseRecordId = resolveBaseRecordId(ev.recordId, ev.time)
      const timeBucket = Math.floor(baseRecordId / 60000)
      const sessionKey = `${ev.carNumber}_${timeBucket}`

      if (!sessionsMap.has(sessionKey)) {
        sessionsMap.set(sessionKey, {
          sessionKey,
          time: ev.time,
          createdAt: baseRecordId,
          expiresAt: ev.time,
          carNumber: ev.carNumber,
          comment: ev.comment,
          addressId: ev.addressId,
          userId: ev.userId,
          devicesStatus: {},
          hasErrors: false
        })
      }

      const session = sessionsMap.get(sessionKey)!

      if ((session.userId === null || session.userId === '') && ev.userId !== null && ev.userId !== '') {
        session.userId = ev.userId
      }
      if (session.addressId === null && ev.addressId !== null) {
        session.addressId = ev.addressId
      }
      if (!session.comment && ev.comment) {
        session.comment = ev.comment
      }
      if (ev.time > session.expiresAt) {
        session.expiresAt = ev.time
      }
      if (ev.time > session.time) {
        session.time = ev.time
      }

      session.devicesStatus[String(ev.deviceId)] = {
        status: ev.status,
        label: ev.label,
        action: ev.action || undefined,
        error: ev.error,
        time: ev.time
      }

      session.hasErrors = Object.values(session.devicesStatus).some(d => d.status === 'error')
    }

    return Array.from(sessionsMap.values()).sort((a, b) => b.time - a.time)
  }
}
