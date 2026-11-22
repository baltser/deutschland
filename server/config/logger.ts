import { join } from 'node:path'

export const LOG_CONFIG = {
  dir: join(process.cwd(), 'logs'),
  maxSize: '5m',       // Максимальный размер одного файла лога — 5 МБ
  maxFiles: 10,        // Хранить до 10 ротированных файлов
  translateTime: 'SYS:standard',
  ignoreFields: 'pid,hostname',
} as const

export type LogDomain = 'auth' | 'access' | 'devices' | 'queue' | 'app'
