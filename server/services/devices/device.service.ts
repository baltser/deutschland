import { addressRepository } from '#server/repositories/prisma/address.repository'
import { deviceRepository } from '#server/repositories/prisma/device.repository'
import { callDeviceEndpoint } from '#server/utils/devices/device-api.ts'
import { logger } from '#server/services/logger/app'
import type { Prisma, DeviceType } from '@prisma/client'
import { detectDeviceVendor } from '#server/utils/devices/device-detector.ts'
import { deviceQueue } from '#server/utils/devices/device-queue.ts'

export const deviceService = {
  /** Создание нового устройства (камеры/панели) для указанного адреса */
  async createDeviceForAddress(
    addressId: number,
    actorUserId: number,
    data: {
      device_name: string
      device_type?: string
      ip?: string | null
      port?: number | null
      login?: string | null
      password?: string | null
    }
  ) {
    if (!data.device_name || !data.device_name.trim()) {
      throw createError({
        statusCode: 400,
        message: 'Укажите название устройства',
      })
    }

    const address = await addressRepository.findById(addressId)
    if (!address) {
      throw createError({
        statusCode: 404,
        message: 'Адрес не найден',
      })
    }

    try {
      const newDevice = await deviceRepository.create({
        device_name: data.device_name.trim(),
        device_type: (data.device_type as DeviceType) || 'CAMERA',
        ip: data.ip ? data.ip.trim() : null,
        port: data.port ? Number(data.port) : null,
        login: data.login ? data.login.trim() : null,
        password: data.password ? data.password.trim() : null,
        address: {
          connect: { address_id: addressId }
        }
      })

      logger.info(`[Device] Пользователь #${actorUserId} создал устройство "${newDevice.device_name}" для адреса #${addressId}`, {
        userId: actorUserId,
        addressId,
        deviceId: newDevice.device_id
      })
      return newDevice
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err))
      logger.error(`[Device] Ошибка при создании устройства для адреса #${addressId}:`, error, { addressId })
      throw createError({
        statusCode: 500,
        message: 'Не удалось сохранить устройство в базу данных',
      })
    }
  },

  /** Частичное обновление устройства */
  async updateDevice(
    deviceId: number,
    actorUserId: number,
    data: {
      device_name?: string
      device_type?: string
      ip?: string | null
      port?: number | null
      login?: string | null
      password?: string | null
    }
  ) {
    const existingDevice = await deviceRepository.findById(deviceId)
    if (!existingDevice) {
      throw createError({
        statusCode: 404,
        message: 'Устройство не найдено',
      })
    }

    try {
      const updateData: Prisma.devicesUpdateInput = {}

      if (data.device_name !== undefined) {
        if (!data.device_name.trim()) {
          throw createError({ statusCode: 400, message: 'Название устройства не может быть пустым' })
        }
        updateData.device_name = data.device_name.trim()
      }

      if (data.device_type !== undefined) {
        updateData.device_type = data.device_type as DeviceType
      }

      if (data.ip !== undefined) {
        updateData.ip = data.ip ? data.ip.trim() : null
      }

      if (data.port !== undefined) {
        updateData.port = data.port ? Number(data.port) : null
      }

      if (data.login !== undefined) {
        updateData.login = data.login ? data.login.trim() : null
      }

      if (data.password !== undefined) {
        updateData.password = data.password ? data.password.trim() : null
      }

      const updatedDevice = await deviceRepository.update(deviceId, updateData)

      logger.info(`[Device] Пользователь #${actorUserId} обновил устройство #${deviceId} ("${updatedDevice.device_name}")`, {
        userId: actorUserId,
        deviceId
      })
      return updatedDevice
    } catch (err: unknown) {
      if (typeof err === 'object' && err !== null && 'statusCode' in err) {
        throw err
      }
      const error = err instanceof Error ? err : new Error(String(err))
      logger.error(`[Device] Ошибка при обновлении устройства #${deviceId}:`, error, { deviceId })
      throw createError({
        statusCode: 500,
        message: 'Не удалось обновить устройство в базе данных',
      })
    }
  },

  /** Удаление устройства */
  async deleteDevice(deviceId: number, actorUserId: number) {
    const existingDevice = await deviceRepository.findById(deviceId)
    if (!existingDevice) {
      throw createError({
        statusCode: 404,
        message: 'Устройство не найдено',
      })
    }

    try {
      await deviceRepository.delete(deviceId)
      logger.info(`[Device] Пользователь #${actorUserId} удалил устройство #${deviceId} ("${existingDevice.device_name}")`, {
        userId: actorUserId,
        deviceId
      })
      return { success: true }
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err))
      logger.error(`[Device] Ошибка при удалении устройства #${deviceId}:`, error, { deviceId })
      throw createError({
        statusCode: 500,
        message: 'Не удалось удалить устройство из базы данных',
      })
    }
  },
  /** Пакетный пинг устройств с учетом роли и опционального addressId */

  async pingDevices(
    userId: number,
    isAdmin: boolean,
    addressId?: number,
    options: { forceRefresh?: boolean } = {}
  ) {
    if (options.forceRefresh) {
      deviceQueue.clearCache()
    }

    const resolveDeviceIds = async (): Promise<number[]> => {
      if (addressId !== undefined) {
        const address = await addressRepository.findById(addressId)
        if (!address) {
          throw createError({
            statusCode: 404,
            message: 'Адрес не найден'
          })
        }

        if (!isAdmin) {
          const clientAddresses = await addressRepository.findClientAddresses(userId)
          const hasAccess = clientAddresses.some(addr => Number(addr.address_id) === addressId)
          if (!hasAccess) {
            throw createError({
              statusCode: 403,
              message: 'Нет доступа к указанному адресу'
            })
          }
        }

        return (address.devices ?? []).map(d => Number(d.device_id))
      }

      if (isAdmin) {
        const allAddresses = await addressRepository.findAllWithDevicesAndClients()
        return allAddresses.flatMap(addr =>
          (addr.devices ?? []).map(d => Number(d.device_id))
        )
      }

      const clientAddresses = await addressRepository.findClientAddresses(userId)
      return clientAddresses.flatMap(addr =>
        (addr.devices ?? []).map(d => Number(d.device_id))
      )
    }

    const deviceIds = await resolveDeviceIds()
    const uniqueDeviceIds = Array.from(new Set(deviceIds.filter(Boolean)))

    if (uniqueDeviceIds.length === 0) {
      return {}
    }

    const settled = await Promise.allSettled(
      uniqueDeviceIds.map(async (id) => {
        const res = await this.pingDevice(id)
        return {
          deviceId: id,
          status: res.status,
          online: res.status === 200,
          vendor: res.vendor,
          ...(res.error ? { error: res.error } : {})
        }
      })
    )

    const statuses: Record<
      number,
      { deviceId: number; status: number | null; online: boolean; vendor: string; error?: string }
    > = {}

    settled.forEach((item, index) => {
      const id = uniqueDeviceIds[index]
      if (!id) return

      if (item.status === 'fulfilled') {
        statuses[id] = item.value
      } else {
        statuses[id] = {
          deviceId: id,
          status: 500,
          online: false,
          vendor: 'unknown',
          error: item.reason instanceof Error ? item.reason.message : 'Ошибка проверки связи'
        }
      }
    })

    return statuses
  },
  /** Пинг физического устройства (камеры/панели) через драйвер */
  async pingDevice(deviceId: number) {
    const cacheKey = `ping_device_${deviceId}`

    return await deviceQueue.run(cacheKey, async () => {
      const vendor = await detectDeviceVendor(deviceId)

      let endpoint = 'cgi-bin__ping_cgi~action=status'
      if (vendor === 'dahua') {
        endpoint = 'cgi-bin__magicBox.cgi~action=getSystemInfo'
      }

      const result = await callDeviceEndpoint(deviceId, endpoint)

      if (result.status === null || result.status !== 200) {
        logger.warn(`[Device] Ошибка пинга устройства #${deviceId} (вендор: ${vendor})`, {
          deviceId,
          vendor,
          status: result.status,
          error: result.error,
        })
      } else {
        logger.info(`[Device] Успешный пинг устройства #${deviceId}. Вендор: ${vendor}`, { deviceId, vendor })
      }

      return {
        ...result,
        vendor
      }
    })
  }
}
