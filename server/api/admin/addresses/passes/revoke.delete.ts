import { z } from 'zod'
import { passRevokeService } from '#server/services/passes/pass-revoke.service.ts'

const revokeSchema = z.object({
  recordIds: z.array(z.union([z.string(), z.number()])).min(1, 'Укажите ID для удаления')
})

export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, (b) => revokeSchema.parse(b))
  const currentUser = event.context.user

  const results = []
  for (const rawId of body.recordIds) {
    const res = await passRevokeService.revokePass(String(rawId), currentUser.user_id, true)
    results.push(res)
  }

  return { success: true, results }
})
