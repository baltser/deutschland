import { usePassesStore, type PassSessionGroup } from '~/stores/passes'
import { validateCarNumber, normalizeCarNumber } from '~/utils/inputCarNumber'

export interface AddressPassFormState {
  carNumber: string
  totalHours: number
  comment: string
  selectedDeviceIds: number[]
  error: string
  submitting: boolean
}

export interface ManagedAddressDevice {
  device_id: number
  device_name: string
  device_type?: string
  ip?: string
}

export interface ManagedAddressItem {
  address_id: number
  address_name: string
  devices?: ManagedAddressDevice[]
}

interface UseAddressPassesManagerOptions {
  addresses: Ref<ManagedAddressItem[]> | ComputedRef<ManagedAddressItem[]>
  fetchAddresses?: () => unknown
  fetchAddressesWhenEmpty?: boolean
  pollingIntervalMs?: number
  defaultHours?: number
}

export function useAddressPassesManager(options: UseAddressPassesManagerOptions) {
  const passesStore = usePassesStore()
  const addressForms = reactive<Record<number, AddressPassFormState>>({})

  const pollingIntervalMs = options.pollingIntervalMs ?? 10000
  const defaultHours = options.defaultHours ?? 3

  onMounted(async () => {
    await passesStore.fetchActivePasses()

    if (
      options.fetchAddresses &&
      (!options.fetchAddressesWhenEmpty || options.addresses.value.length === 0)
    ) {
      await options.fetchAddresses()
    }

    passesStore.startPolling(pollingIntervalMs)
  })

  onUnmounted(() => {
    passesStore.stopPolling()
  })

  const getForm = (addressId: number): AddressPassFormState => {
    if (!addressForms[addressId]) {
      const addr = options.addresses.value.find(a => a.address_id === addressId)
      addressForms[addressId] = {
        carNumber: '',
        totalHours: defaultHours,
        comment: '',
        selectedDeviceIds: addr?.devices?.map(d => d.device_id) ?? [],
        error: '',
        submitting: false
      }
    }
    return addressForms[addressId]
  }

  const toggleDeviceSelection = (addressId: number, deviceId: number): void => {
    const form = getForm(addressId)
    const index = form.selectedDeviceIds.indexOf(deviceId)
    if (index > -1) {
      form.selectedDeviceIds.splice(index, 1)
    } else {
      form.selectedDeviceIds.push(deviceId)
    }
  }

  const handleAddressSubmit = async (addr: ManagedAddressItem): Promise<void> => {
    const form = getForm(addr.address_id)
    form.error = ''

    const validation = validateCarNumber(form.carNumber)
    if (!validation.isValid) {
      form.error = validation.error || 'Неверный формат номера'
      return
    }

    if (form.selectedDeviceIds.length === 0) {
      form.error = 'Выберите хотя бы одно устройство'
      return
    }

    form.submitting = true
    const normalizedNumber = normalizeCarNumber(form.carNumber)

    try {
      await passesStore.issuePasses({
        carNumber: normalizedNumber,
        totalHours: form.totalHours,
        comment: form.comment,
        deviceIds: form.selectedDeviceIds
      })

      form.carNumber = ''
      form.comment = ''
    } catch (err: unknown) {
      const error = err as { data?: { message?: string }; message?: string }
      form.error = error.data?.message ?? error.message ?? 'Не удалось выписать пропуск'
    } finally {
      form.submitting = false
    }
  }

  const handleRevokeRecords = async (
    records: Array<{ id: number | string; deviceId: number }>
  ): Promise<void> => {
    const ids = records.map(r => r.id)
    await passesStore.revokeGroup(ids)
  }

  const getActiveNumbers = (addressId: number): PassSessionGroup[] => {
    const addr = options.addresses.value.find(a => a.address_id === addressId)
    const deviceIds = new Set(addr?.devices?.map(d => d.device_id) ?? [])
    if (deviceIds.size === 0) return []

    return passesStore.activePasses
      .map((group) => {
        const matchedRecords = group.records.filter(rec => deviceIds.has(rec.deviceId))
        if (matchedRecords.length === 0) return null
        return {
          ...group,
          records: matchedRecords
        }
      })
      .filter((item): item is PassSessionGroup => item !== null)
  }

  return {
    passesStore,
    getForm,
    toggleDeviceSelection,
    handleAddressSubmit,
    handleRevokeRecords,
    getActiveNumbers
  }
}
