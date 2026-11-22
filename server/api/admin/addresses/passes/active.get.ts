import { passQueryService } from '#server/services/passes/pass-query.service' // Или аналогичный метод из репозитория

export default defineEventHandler(async () => {

  return await passQueryService.getActivePassesGrouped()

})
