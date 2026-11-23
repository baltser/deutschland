import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

// Белый список разрешенных доменов логов для безопасности
const ALLOWED_DOMAINS = ['app', 'access', 'queue', 'auth', 'devices']

export default defineEventHandler(async (event) => {
  // 1. Получаем имя домена/файла из query-параметров (по умолчанию 'app')
  const query = getQuery(event)
  const domain = (query.domain as string || 'app').toLowerCase()
  const search = (query.search as string || '').toLowerCase()
  const limit = Number(query.limit) || 100

  // Проверяем, разрешен ли такой домен
  if (!ALLOWED_DOMAINS.includes(domain)) {
    throw createError({ statusCode: 400, message: 'Недопустимый домен логов' })
  }

  const logsDir = path.resolve(process.cwd(), 'logs')
  if (!fs.existsSync(logsDir)) {
    return { logs: [], total: 0 }
  }

  // 2. Ищем все файлы, относящиеся к выбранному домену (например, app, app.1.log, app.2.log)
  const logFiles = fs.readdirSync(logsDir)
    .filter(file => file === domain || file.startsWith(`${domain}.`))
    .map(file => path.join(logsDir, file))

  const logs: any[] = []

  for (const filePath of logFiles) {
    if (!fs.statSync(filePath).isFile()) continue

    const fileStream = fs.createReadStream(filePath)
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    })

    for await (const line of rl) {
      if (!line.trim()) continue
      try {
        const logObj = JSON.parse(line)

        if (logObj.time) {
          logObj.formattedTime = new Date(logObj.time).toLocaleString('ru-RU')
        }

        if (search) {
          const lineStr = JSON.stringify(logObj).toLowerCase()
          if (!lineStr.includes(search)) continue
        }

        logs.push(logObj)
      } catch {
        // Игнорируем поврежденные строки
      }
    }
  }

  // Сортируем: новые сверху, и отдаем с лимитом
  const sortedLogs = logs.reverse()
  const paginatedLogs = sortedLogs.slice(0, limit)

  return {
    domain,
    logs: paginatedLogs,
    total: logs.length
  }
})
