import { z } from 'zod'
import { deviceService } from '#server/services/devices/device.service'

const pingQuerySchema = z.object({
  addressId: z.coerce.number().int().positive().optional()
})

export default defineEventHandler(async (event) => {
  const user = event.context.user
  const query = await getValidatedQuery(event, pingQuerySchema.parse)

  const statuses = await deviceService.pingDevices(
    user.user_id,
    user.role_name === 'admin',
    query.addressId
  )

  return { statuses }
})
