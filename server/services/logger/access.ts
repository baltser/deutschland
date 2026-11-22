import { createDomainLogger } from '#server/services/logger/factory'

const accessBaseLogger = createDomainLogger('access')

export interface AccessEventRecord {
  userId: number | string
  carNumber: string
  deviceId: number
  addressId?: number | null
  action: string
  status: string
  label: string
  comment?: string | null
  recordId?: string | number | null
  error?: string
}

export const accessLogger = {
  logEvent: (record: AccessEventRecord) => {
    accessBaseLogger.info(
      {
        userId: Number(record.userId),
        carNumber: String(record.carNumber).toUpperCase(),
        deviceId: Number(record.deviceId),
        addressId: record.addressId ? Number(record.addressId) : null,
        action: record.action,
        status: record.status,
        label: record.label,
        comment: record.comment || null,
        recordId: record.recordId ?? null,
        ...(record.error && { error: record.error })
      },
      `Access event: ${record.action} for ${record.carNumber}`
    )
  }
}
