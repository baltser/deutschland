import bcrypt from 'bcryptjs'
import { userRepository } from '#server/repositories/prisma/user.repository'
import { authLogger } from '#server/services/logger/auth' // 💡 Подключаем новый доменный логгер

export const authService = {
  /**
   * Аутентификация пользователя по телефону и паролю
   */
  async login(phone: string, passwordPlain: string) {
    const cleanPhone = phone.trim()

    const user = await userRepository.findByPhone(cleanPhone)

    if (!user || !user.password) {
      authLogger.warn(`⚠️ Попытка входа с несуществующим номером: ${cleanPhone}`, { phone: cleanPhone, action: 'failed_login' })
      throw createError({
        statusCode: 401,
        message: 'Неверный номер телефона или пароль'
      })
    }

    const isPasswordValid = await bcrypt.compare(passwordPlain, user.password)
    if (!isPasswordValid) {
      authLogger.warn(`⚠️ Неверный пароль для пользователя ID: ${user.user_id} (${cleanPhone})`, { userId: user.user_id, phone: cleanPhone, action: 'failed_login' })
      throw createError({
        statusCode: 401,
        message: 'Неверный номер телефона или пароль'
      })
    }

    // 💡 Фиксируем успешный вход
    authLogger.info(`🔑 Успешный вход пользователя ID: ${user.user_id} (${cleanPhone})`, {
      userId: user.user_id,
      role: user.role_name,
      phone: cleanPhone,
      action: 'login'
    })

    return {
      user_id: user.user_id,
      role_name: user.role_name,
      user_name: user.user_name || null,
      avatar_path: user.avatar_path || null
    }
  }
}
