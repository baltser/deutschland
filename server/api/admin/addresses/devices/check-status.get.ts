import { deviceRepository } from '#server/repositories/prisma/device.repository'
import { deviceService } from '#server/services/devices/device.service' // Проверь точный путь до deviceService

export default defineEventHandler(async () => {
  const devices = await deviceRepository.findAll()
  const statuses: Record<number, { status: number | null; vendor?: string; error?: string }> = {}

  await Promise.all(
    devices.map(async (device) => {
      const res = await deviceService.pingDevice(device.device_id)
      statuses[device.device_id] = {
        status: res.status,
        vendor: res.vendor,
        ...(res.error ? { error: String(res.error) } : {})
      }
    })
  )

  return statuses
})
