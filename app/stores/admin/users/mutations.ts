import { defineStore } from 'pinia'
import { getErrorMessage } from '~/types/error'
import { useAdminClientsStore } from './clients'
import { useAdminStaffStore } from './staff'
import type { ClientUser, StaffUser } from '~/types/user'

export const useAdminUserMutationsStore = defineStore('admin-user-mutations', () => {
  const { showSuccess, showError } = useToastNotifications()
  const clientsStore = useAdminClientsStore()
  const staffStore = useAdminStaffStore()

  async function updateUser(
    userId: number,
    payload: {
      user_name?: string;
      role_name?: string;
      is_company?: boolean,
      avatarFile?: File | null }
  ) {
    try {
      let updatedUserObj: Partial<StaffUser & ClientUser> | null = null

      // 1. Обновляем текстовые поля через универсальный эндпоинт пользователей
      if (
        payload.user_name !== undefined ||
        payload.role_name !== undefined||
        payload.is_company !== undefined
      ) {
        const response = await $fetch<{ success: boolean; user: StaffUser & ClientUser }>(`/api/admin/user/${userId}`, {
          method: 'PATCH',
          body: {
            user_name: payload.user_name,
            role_name: payload.role_name,
            is_company: payload.is_company
          }
        })
        updatedUserObj = response.user
      }

      // 2. Если передан файл аватара, отправляем его
      if (payload.avatarFile) {
        const formData = new FormData()
        formData.append('avatar', payload.avatarFile)

        const avatarResponse = await $fetch<{ success: boolean; avatarUrl?: string }>(`/api/profile/${userId}/avatar`, {
          method: 'POST',
          body: formData
        })

        if (avatarResponse.success && avatarResponse.avatarUrl) {
          if (!updatedUserObj) updatedUserObj = {}
          updatedUserObj.avatar_path = avatarResponse.avatarUrl.replace(/^\/api\/files\//, '')
        }
      }

      showSuccess('Успешно', 'Данные пользователя обновлены')

      // 3. Синхронизируем локальный список клиентов
      const clientIndex = clientsStore.list.findIndex(c => c.user_id === userId)
      if (clientIndex !== -1 && updatedUserObj) {
        clientsStore.list[clientIndex] = {
          ...clientsStore.list[clientIndex],
          ...updatedUserObj,
        } as ClientUser
      }

      // 4. Обновляем список персонала
      await staffStore.refreshStaff()

      return true
    } catch (err: unknown) {
      const errorMsg = getErrorMessage(err, 'Не удалось обновить данные пользователя')
      showError('Ошибка', errorMsg)
      return false
    }
  }

  return {
    updateUser
  }
})
