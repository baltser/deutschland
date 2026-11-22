import fs from 'node:fs'
import { join } from 'node:path'
import pino from 'pino'
import { LOG_CONFIG, type LogDomain } from '#server/config/logger'

// Убеждаемся, что директория logs существует
if (!fs.existsSync(LOG_CONFIG.dir)) {
  fs.mkdirSync(LOG_CONFIG.dir, { recursive: true })
}

const isDev = process.env.NODE_ENV === 'development'
const logLevel = isDev ? 'debug' : 'info'

/**
 * Фабрика для создания изолированного логгера под конкретный домен
 */
export function createDomainLogger(domain: LogDomain) {
  const targets: pino.TransportTargetOptions[] = []

  // В режиме разработки выводим красивые логи в консоль
  if (isDev) {
    targets.push({
      target: 'pino-pretty',
      level: logLevel,
      options: {
        colorize: true,
        translateTime: LOG_CONFIG.translateTime,
        ignore: LOG_CONFIG.ignoreFields,
      },
    })
  }

  // Основной транспорт с ротацией (pino-roll) для файла домена
  targets.push({
    target: 'pino-roll',
    level: logLevel,
    options: {
      file: join(LOG_CONFIG.dir, domain),
      size: LOG_CONFIG.maxSize,
      mkdir: true,
      limit: { count: LOG_CONFIG.maxFiles },
    },
  })

  const transport = pino.transport({ targets })

  return pino({ level: logLevel }, transport)
}
