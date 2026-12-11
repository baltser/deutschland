import bcrypt from 'bcryptjs'
import { userRepository } from '#server/repositories/prisma/user.repository'
import { tokenRepository } from '#server/repositories/redis/token.repository'
import { normalizeAndValidatePhone } from '#server/utils/phone'
import { authLogger } from '#server/services/logger/auth' // 💡 Подключаем новый доменный логгер

export const registrationService = {
  /** Инициализация звонка подтверждения через uCaller   */
  async initRegistration(rawPhone: string, passwordPlain: string) {
    const phone = normalizeAndValidatePhone(rawPhone)

    const existingUser = await userRepository.findByPhone(phone)

    if (!existingUser) {
      authLogger.warn(`Попытка регистрации с незарегистрированным номером: ${phone}`, { phone, action: 'registration_init_error' })
      throw createError({
        statusCode: 403,
        message: 'Номер телефона не найден в системе. Обратитесь к администратору.'
      })
    }

    if (existingUser.activated_at !== null) {
      authLogger.warn(`Попытка повторной активации уже активного аккаунта: ${phone}`, { phone, action: 'registration_init_error' })
      throw createError({
        statusCode: 409,
        message: 'Этот аккаунт уже активирован. Пожалуйста, выполните вход.'
      })
    }

    const secretKey = process.env.UCALLER_SECRET_KEY
    const serviceId = process.env.UCALLER_SERVICE_ID

    let res
    try {
      res = await $fetch<{ status?: boolean; code?: string; error?: string; ucaller_id?: string }>('https://api.ucaller.ru/v1.0/initCall', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${secretKey}.${serviceId}`
        },
        params: { phone }
      })
    } catch (err: unknown) {
      authLogger.error(`Ошибка связи с uCaller для ${phone}:`, err instanceof Error ? err : String(err), { phone })
      throw createError({
        statusCode: 502,
        message: 'Ошибка связи с сервисом звонков uCaller'
      })
    }

    if (!res || res.status === false) {
      const errorMsg = res?.error || 'Не удалось инициировать звонок'
      authLogger.error(`uCaller отклонил запрос для ${phone}: ${errorMsg}`, undefined, { phone })
      throw createError({
        statusCode: 400,
        message: errorMsg
      })
    }

    const hashedPassword = await bcrypt.hash(passwordPlain, 10)

    const registrationPayload = {
      code: res.code,
      phone,
      password: hashedPassword,
      user_id: existingUser.user_id
    }

    await tokenRepository.setPendingRegistration(phone, registrationPayload, 360)

    authLogger.info(`✨ Черновик регистрации успешно создан для клиента ${phone}`, { phone, action: 'registration_init' })

    return {
      success: true,
      message: 'Звонок отправлен',
      ucallerId: res.ucaller_id
    }
  },

  /**
   * Подтверждение кода из звонка и активация пользователя
   */
  async verifyRegistration(rawPhone: string, code: string) {
    const phone = normalizeAndValidatePhone(rawPhone)
    const cleanCode = code.trim()

    interface PendingRegData {
      code: string
      phone: string
      password: string
      user_id: number
    }

    const pendingData = await tokenRepository.getPendingRegistration<PendingRegData>(phone)

    if (!pendingData) {
      authLogger.warn(`Срок действия кода подтверждения истек для ${phone}`, { phone, action: 'registration_verify_error' })
      throw createError({
        statusCode: 400,
        message: 'Время действия кода истекло. Запросите звонок повторно.'
      })
    }

    if (String(pendingData.code) !== cleanCode) {
      authLogger.warn(`Неверный код подтверждения для ${phone}`, { phone, action: 'registration_verify_error' })
      throw createError({
        statusCode: 400,
        message: 'Неверный код подтверждения из звонка'
      })
    }

    await tokenRepository.deletePendingRegistration(phone)

    const existingUser = await userRepository.findById(pendingData.user_id)
    if (!existingUser) {
      throw createError({
        statusCode: 404,
        message: 'Пользователь не найден в системе'
      })
    }

    const updatedUser = await userRepository.update(
      existingUser.user_id,
      {
        password: pendingData.password,
        activated_at: new Date()
      },
      {
        user_id: true,
        user_name: true,
        role_name: true,
        avatar_path: true,
        is_company: true
      }
    )

    authLogger.info(`✅ Аккаунт успешно активирован для пользователя ID: ${updatedUser.user_id} -- ${updatedUser.user_name}`, {
      userId: updatedUser.user_id,
      phone,
      role: updatedUser.role_name,
      action: 'registration_success'
    })

    return {
      success: true,
      message: 'Регистрация прошла успешно!',
      user: {
        user_id: updatedUser.user_id,
        user_name: updatedUser.user_name || null,
        role_name: updatedUser.role_name,
        avatar_path: updatedUser.avatar_path || null,
        is_company: updatedUser.is_company ?? false
      }
    }
  }
}
