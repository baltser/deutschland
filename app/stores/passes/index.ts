import { defineStore } from 'pinia'

export interface PassGroupRecord {
  id: string | number
  deviceId: number
  status: string
  errorMessage?: string
}

export interface PingDevicesOptions {
  addressId?: number
  forceRefresh?: boolean
  silent?: boolean
}

export interface PassSessionGroup {
  carNumber: string
  comment: string | null
  expiresAt: string
  records: PassGroupRecord[]
}

export interface IssuePassesPayload {
  carNumber: string
  totalHours: number
  comment?: string | null
  deviceIds: number[]
}

export interface DevicePingStatus {
  deviceId: number
  status: number | null
  online: boolean
  vendor: string
  error?: string
}

export interface FetchActivePassesOptions {
  silent?: boolean
}

export const usePassesStore = defineStore('passes', () => {
  const activePasses = ref<PassSessionGroup[]>([])
  const deviceStatuses = ref<Record<number, DevicePingStatus>>({})
  const loading = ref(false)
  const submitting = ref(false)
  const checkingDevices = ref(false)
  const revokingIds = ref<string[]>([])
  const error = ref<string | null>(null)

  let pollTimer: ReturnType<typeof setInterval> | null = null

  async function fetchActivePasses(options: FetchActivePassesOptions = {}) {
    if (!options.silent) {
      loading.value = true
    }
    error.value = null

    try {
      const requestFetch = useRequestFetch()
      const res = await requestFetch<{ active: PassSessionGroup[] }>('/api/passes')
      activePasses.value = Array.isArray(res?.active) ? res.active : []
    } catch (err: unknown) {
      error.value = err instanceof Error ? err.message : 'Не удалось загрузить активные пропуска'
      if (!options.silent) {
        throw err
      }
    } finally {
      if (!options.silent) {
        loading.value = false
      }
    }
  }

  function startPolling(intervalMs = 30000) {
    stopPolling()
    pollTimer = setInterval(() => {
      if (submitting.value || revokingIds.value.length > 0) return
      void fetchActivePasses({ silent: true })
    }, intervalMs)
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  async function issuePasses(payload: IssuePassesPayload) {
    submitting.value = true
    error.value = null

    try {
      const res = await $fetch<{
        success: boolean
        recordId: number
        deviceResults: Array<{ deviceId: number; addressId?: number | null; status: string; message?: string }>
        message: string
      }>('/api/passes/batch', {
        method: 'POST',
        body: payload
      })

      await fetchActivePasses()
      return res
    } catch (err: unknown) {
      error.value = err instanceof Error ? err.message : 'Ошибка при добавлении пропуска'
      throw err
    } finally {
      submitting.value = false
    }
  }

  async function revokePass(id: string | number) {
    const normalizedId = String(id)
    if (!revokingIds.value.includes(normalizedId)) {
      revokingIds.value.push(normalizedId)
    }
    error.value = null

    try {
      const res = await $fetch(`/api/passes/${encodeURIComponent(normalizedId)}`, {
        method: 'DELETE'
      })

      await fetchActivePasses()
      return res
    } catch (err: unknown) {
      error.value = err instanceof Error ? err.message : 'Не удалось отозвать пропуск'
      throw err
    } finally {
      revokingIds.value = revokingIds.value.filter(item => item !== normalizedId)
    }
  }

  async function revokeGroup(ids: Array<string | number>) {
    const uniqueIds = Array.from(new Set(ids.map(String).filter(Boolean)))
    for (const id of uniqueIds) {
      await revokePass(id)
    }
  }

  const PING_COOLDOWN_MS = 15000
  let lastPingAt = 0

  async function pingDevices(options: PingDevicesOptions = {}) {
    const now = Date.now()
    const hasCachedStatuses = Object.keys(deviceStatuses.value).length > 0

    // Защита от частого спама запросами к камерам
    if (!options.silent && hasCachedStatuses && now - lastPingAt < PING_COOLDOWN_MS) {
      return deviceStatuses.value
    }

    if (!options.silent) {
      checkingDevices.value = true
      error.value = null
    }

    try {
      const query: Record<string, string | number | boolean> = {
        forceRefresh: options.forceRefresh ?? true
      }
      if (options.addressId !== undefined) {
        query.addressId = options.addressId
      }

      const res = await $fetch<{ statuses: Record<number, DevicePingStatus> }>('/api/passes/ping', {
        query
      })

      const incoming = res?.statuses ?? {}
      deviceStatuses.value = {
        ...deviceStatuses.value,
        ...incoming
      }
      lastPingAt = Date.now()

      return incoming
    } catch (err: unknown) {
      if (!options.silent) {
        error.value = err instanceof Error ? err.message : 'Не удалось проверить связь с устройствами'
        throw err
      }
      return {}
    } finally {
      if (!options.silent) {
        checkingDevices.value = false
      }
    }
  }

  return {
    activePasses,
    deviceStatuses,
    loading,
    submitting,
    checkingDevices,
    revokingIds,
    error,
    fetchActivePasses,
    startPolling,
    stopPolling,
    issuePasses,
    revokePass,
    revokeGroup,
    pingDevices
  }
})
