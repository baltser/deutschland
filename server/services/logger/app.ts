import { createDomainLogger } from '#server/services/logger/factory'

// Создаем инстанс pino через нашу фабрику для домена 'app'
const baseLogger = createDomainLogger('app')

export interface AuditMeta {
  userId?: number | string | null
  recordId?: number | string | null
  deviceId?: number | null
  addressId?: number | null
  carNumber?: string | null
  comment?: string | null
  hours?: number
  [key: string]: unknown
}

export const logger = {
  audit: (action: 'add' | 'delete' | 'expire' | 'system', message: string, meta: AuditMeta) => {
    baseLogger.info(
      {
        action,
        userId: meta.userId != null ? Number(meta.userId) : undefined,
        recordId: meta.recordId != null ? meta.recordId : undefined,
        deviceId: meta.deviceId != null ? Number(meta.deviceId) : undefined,
        addressId: meta.addressId != null ? Number(meta.addressId) : undefined,
        carNumber: meta.carNumber ? String(meta.carNumber).toUpperCase() : undefined,
        comment: meta.comment || undefined,
        ...meta
      },
      message
    )
  },

  info: (message: string, meta?: AuditMeta) => {
    baseLogger.info(meta || {}, message)
  },

  warn: (message: string, meta?: AuditMeta) => {
    baseLogger.warn(meta || {}, message)
  },

  debug: (message: string, meta?: AuditMeta) => {
    baseLogger.debug(meta || {}, message)
  },

  error: (message: string, error?: Error | string, meta?: AuditMeta) => {
    const errorMeta = {
      ...meta,
      ...(error && { error: error instanceof Error ? error.message : error }),
      ...(error instanceof Error && error.stack && { stack: error.stack })
    }
    baseLogger.error(errorMeta, message)
  },

  withTag: (tag: string) => {
    const child = baseLogger.child({ tag })
    return {
      info: (msg: string, meta?: AuditMeta) => child.info(meta || {}, msg),
      warn: (msg: string, meta?: AuditMeta) => child.warn(meta || {}, msg),
      debug: (msg: string, meta?: AuditMeta) => child.debug(meta || {}, msg),
      error: (msg: string, error?: Error | string, meta?: AuditMeta) => {
        const errorMeta = {
          ...meta,
          ...(error && { error: error instanceof Error ? error.message : error }),
          ...(error instanceof Error && error.stack && { stack: error.stack })
        }
        child.error(errorMeta, msg)
      }
    }
  }
}
