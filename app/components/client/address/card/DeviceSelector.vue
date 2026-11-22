<script setup lang="ts">
import { usePassesStore } from '~/stores/passes'

export interface Device {
  device_id: number
  device_name: string
  device_type?: string
}

const props = defineProps<{
  devices: Device[]
  selectedDeviceIds: number[]
  addressId?: number
}>()

const emit = defineEmits<{
  'update:selectedDeviceIds': [ids: number[]]
  toggleDevice: [deviceId: number]
}>()

const route = useRoute()
const passesStore = usePassesStore()

const isAdminLayout = computed(() => route.meta.layout === 'admin')

const sortedDevices = computed(() => {
  if (!props.devices) return []
  return [...props.devices].sort((a, b) => a.device_id - b.device_id)
})

// true = online, false = offline, undefined = статус ещё не получен
const getOnlineState = (deviceId: number): boolean | undefined => {
  return passesStore.deviceStatuses[deviceId]?.online
}

const getOfflineTooltipText = (deviceId: number): string => {
  const defaultMessage = 'Оборудование не в сети. Выбор заблокирован.'
  if (!isAdminLayout.value) {
    return defaultMessage
  }
  return passesStore.deviceStatuses[deviceId]?.error || defaultMessage
}

const hasInitializedSelection = ref(false)

const arraysEqual = (a: number[], b: number[]): boolean => {
  if (a.length !== b.length) return false
  return a.every((val, idx) => val === b[idx])
}

const syncSelectionWithStatuses = () => {
  if (!props.devices?.length) return

  const validDeviceIds = new Set(props.devices.map(d => d.device_id))

  // Убираем несуществующие ID и устройства, ушедшие в offline
  const nextSelected = props.selectedDeviceIds.filter((id) => {
    if (!validDeviceIds.has(id)) return false
    if (getOnlineState(id) === false) return false
    return true
  })

  const hasAnyStatus = props.devices.some(d => getOnlineState(d.device_id) !== undefined)

  // При первом появлении статусов выбираем доступные (online) устройства
  if (!hasInitializedSelection.value && hasAnyStatus) {
    for (const device of props.devices) {
      if (getOnlineState(device.device_id) === true && !nextSelected.includes(device.device_id)) {
        nextSelected.push(device.device_id)
      }
    }
    hasInitializedSelection.value = true
  }

  if (!arraysEqual(props.selectedDeviceIds, nextSelected)) {
    emit('update:selectedDeviceIds', nextSelected)
  }
}

watch(
  () => [props.devices, passesStore.deviceStatuses] as const,
  () => {
    syncSelectionWithStatuses()
  },
  { immediate: true, deep: true }
)

onMounted(async () => {
  if (!props.devices?.length) return
  const hasMissingStatus = props.devices.some(d => getOnlineState(d.device_id) === undefined)
  if (hasMissingStatus) {
    await passesStore.pingDevices({
      ...(props.addressId !== undefined ? { addressId: props.addressId } : {}),
      forceRefresh: false
    })
  }
  syncSelectionWithStatuses()
})

const handleDeviceClick = (deviceId: number) => {
  if (getOnlineState(deviceId) === false) return
  hasInitializedSelection.value = true
  emit('toggleDevice', deviceId)
}
</script>

<template>
  <div class="flex flex-col md:flex-row md:items-center gap-2 md:gap-3">
    <!-- Заголовок и лоадер -->
    <span class="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-neutral-200 flex items-center gap-1.5 whitespace-nowrap">
      <span class="w-1 h-3 bg-primary-500 rounded-full inline-block" />
      <span>Куда выписать пропуск:</span>
      <UIcon v-if="passesStore.checkingDevices" name="i-lucide-loader-2" class="w-3.5 h-3.5 animate-spin text-primary-500" />
    </span>

    <!-- Список оборудования (отсортирован по возрастанию device_id) -->
    <div class="flex items-center gap-1.5 flex-wrap">
      <div
        v-for="device in sortedDevices"
        :key="device.device_id"
        class="group relative"
      >
        <!-- Плашка устройства -->
        <div
          :class="[
            'px-3 py-1.5 rounded-xl border transition-all flex items-center gap-2 text-xs font-medium select-none',
            getOnlineState(device.device_id) === false
              ? 'bg-red-50/60 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 text-neutral-500 dark:text-neutral-400 cursor-not-allowed'
              : selectedDeviceIds.includes(device.device_id)
                ? 'bg-primary-50/90 dark:bg-primary-950/80 border-primary-500/60 text-primary-700 dark:text-primary-300 shadow-2xs cursor-pointer'
                : 'bg-white/90 dark:bg-neutral-800/90 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-neutral-600 cursor-pointer'
          ]"
          @click="handleDeviceClick(device.device_id)"
        >
          <!-- Иконка устройства -->
          <UIcon
            name="mdi:barrier"
            class="w-3.5 h-3.5 flex-shrink-0"
            :class="getOnlineState(device.device_id) === false ? 'text-red-400' : 'text-primary-500'"
          />

          <span>{{ device.device_name }}</span>

          <!-- Точка-индикатор сети -->
          <span
            class="w-2 h-2 rounded-full"
            :class="{
              'bg-emerald-500': getOnlineState(device.device_id) === true,
              'bg-red-500 shadow-xs shadow-red-500/50': getOnlineState(device.device_id) === false,
              'bg-neutral-300 animate-pulse': getOnlineState(device.device_id) === undefined
            }"
          />

          <!-- Чекбокс / Статус -->
          <div
            :class="[
              'w-4 h-4 rounded-md border flex items-center justify-center transition-colors',
              getOnlineState(device.device_id) === false
                ? 'border-red-300 dark:border-red-800 bg-red-100 dark:bg-red-950 text-red-500'
                : selectedDeviceIds.includes(device.device_id)
                  ? 'bg-primary-600 border-primary-600 text-white'
                  : 'border-neutral-300 dark:border-neutral-600 bg-white/80 dark:bg-neutral-800/80'
            ]"
          >
            <UIcon
              v-if="getOnlineState(device.device_id) === false"
              name="i-lucide-x"
              class="w-3 h-3 text-red-500 font-bold"
            />
            <UIcon
              v-else-if="selectedDeviceIds.includes(device.device_id)"
              name="i-lucide-check"
              class="w-3 h-3"
            />
          </div>
        </div>

        <!-- Тултип для оффлайн оборудования (снизу) -->
        <div
          v-if="getOnlineState(device.device_id) === false"
          class="absolute top-full left-1/2 -translate-x-1/2 mt-2 hidden group-hover:block z-50 pointer-events-none whitespace-nowrap"
        >
          <div class="w-2 h-2 bg-neutral-900 rotate-45 mx-auto -mb-1 border-l border-t border-neutral-800" />
          <div class="px-3 py-1.5 bg-neutral-900 text-white rounded-xl shadow-2xl text-[11px] border border-neutral-800 flex items-center gap-1.5">
            <UIcon name="i-lucide-alert-triangle" class="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>
              {{ getOfflineTooltipText(device.device_id) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
