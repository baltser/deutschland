import { createDomainLogger } from '#server/services/logger/factory'

const authBaseLogger = createDomainLogger('auth')

export const authLogger = {
  info: (message: string, meta?: Record<string, unknown>) => {
    authBaseLogger.info(meta || {}, message)
  },
  warn: (message: string, meta?: Record<string, unknown>) => {
    authBaseLogger.warn(meta || {}, message)
  },
  error: (message: string, error?: Error | string, meta?: Record<string, unknown>) => {
    const errorMeta = {
      ...meta,
      ...(error && { error: error instanceof Error ? error.message : error }),
      ...(error instanceof Error && error.stack && { stack: error.stack })
    }
    authBaseLogger.error(errorMeta, message)
  }
}
