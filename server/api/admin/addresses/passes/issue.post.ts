import {z} from 'zod'
import {passIssueService} from '#server/services/passes/pass-issue.service'

const issueSchema = z.object({
  carNumber: z.string().min(2, 'Введите госномер'),
  totalHours: z.number().positive('Время действия должно быть больше 0'),
  comment: z.string().optional().nullable(),
  deviceIds: z.array(z.number()).min(1, 'Выберите хотя бы одно устройство')
})

export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, (b) => issueSchema.parse(b))
  const currentUser = event.context.user

  return await passIssueService.issuePasses(currentUser.user_id, body)
})
