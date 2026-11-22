import { createDomainLogger } from '#server/services/logger/factory'

const queueBaseLogger = createDomainLogger('queue')

export const queueLogger = {
  info: (message: string, meta?: Record<string, unknown>) => {
    queueBaseLogger.info(meta || {}, message)
  },

  warn: (message: string, meta?: Record<string, unknown>) => {
    queueBaseLogger.warn(meta || {}, message)
  },

  error: (message: string, error?: Error | string, meta?: Record<string, unknown>) => {
    const errorMeta = {
      ...meta,
      ...(error && { error: error instanceof Error ? error.message : error }),
      ...(error instanceof Error && error.stack && { stack: error.stack })
    }
    queueBaseLogger.error(errorMeta, message)
  },

  debug: (message: string, meta?: Record<string, unknown>) => {
    queueBaseLogger.debug(meta || {}, message)
  }
}
