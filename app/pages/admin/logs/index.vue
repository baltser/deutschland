<script setup lang="ts">
import DeviceStatusPill from '~/components/client/history/DeviceStatusPill.vue'
import RussianPlate from '~/components/app/RussianPlate.vue'

definePageMeta({ layout: 'admin' })

useSeoMeta({
  title: 'История пропусков — Администратор',
  description: 'Все выданные номера по всем клиентам, адресам и устройствам'
})

interface DeviceStatusInfo {
  status: 'expire' | 'error' | 'delete' | 'success' | string
  label: string
}

interface AdminHistoryLogItem {
  time: number
  createdAt?: number
  expiresAt?: number
  carNumber: string
  comment: string | null
  addressId?: number | null
  userId?: number | string | null
  devicesStatus: Record<string, DeviceStatusInfo>
}

const search = ref('')
const userIdFilter = ref('')

const { data, pending, refresh } = await useFetch<{ logs: AdminHistoryLogItem[] }>(
  '/api/admin/logs/client-passes',
  {
    default: () => ({ logs: [] })
  }
)

const filteredLogs = computed(() => {
  const list = data.value?.logs ?? []
  const q = search.value.trim().toLowerCase()
  const uid = userIdFilter.value.trim()

  return list.filter((item) => {
    if (uid && String(item.userId ?? '') !== uid) {
      return false
    }
    if (!q) return true

    const haystack = [
      item.carNumber,
      item.comment ?? '',
      item.userId ?? '',
      item.addressId ?? ''
    ]
      .join(' ')
      .toLowerCase()

    return haystack.includes(q)
  })
})

const getDeviceName = (deviceId: number): string => {
  return `Устройство #${deviceId}`
}

const formatLogInterval = (createdAt?: number, expiresAt?: number, fallbackTime?: number) => {
  const start = createdAt || fallbackTime
  if (!start) return '—'

  const startDate = new Date(start)
  const formattedDate = startDate.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
  const startTime = startDate.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })

  if (!expiresAt || expiresAt === start) {
    return `${formattedDate}, ${startTime}`
  }

  const endDate = new Date(expiresAt)
  const endTime = endDate.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })

  const formattedEndDate = endDate.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })

  if (formattedDate === formattedEndDate) {
    return `${formattedDate}, ${startTime} — ${endTime}`
  }

  return `${formattedDate}, ${startTime} — ${formattedEndDate}, ${endTime}`
}
</script>

<template>
  <div class="relative min-h-screen py-2 px-1 sm:px-4">
    <!-- Фоновый паттерн с номерами -->
    <div
      class="fixed inset-0 pointer-events-none z-0 transition-opacity duration-300 opacity-70 dark:opacity-55 bg-repeat bg-[length:550px_auto]"
      style="background-image: url('/images/background/background-numbers.jpeg');"
    />

    <!-- Адаптивный оверлей -->
    <div
      class="fixed inset-0 pointer-events-none z-0 bg-gradient-to-b from-slate-100/40 via-slate-100/50 to-slate-200/60 dark:from-neutral-950/45 dark:via-neutral-950/60 dark:to-neutral-900/75"
    />

    <div class="relative z-10 space-y-6 max-w-6xl mx-auto pb-12">
      <!-- Шапка -->
      <div
        class="relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-6
               bg-slate-100/90 border border-slate-200/90 shadow-lg shadow-slate-200/40 backdrop-blur-md
               dark:bg-neutral-900/90 dark:border-neutral-800/90 dark:shadow-2xl dark:shadow-black/40
               rounded-3xl transition-all duration-300"
      >
        <div class="absolute inset-0 pointer-events-none z-0">
          <img
            src="/images/logo-bg.jpeg"
            alt="Logo Background"
            class="w-full h-full object-cover opacity-30 dark:opacity-35 scale-105 mix-blend-multiply dark:mix-blend-normal"
          >
          <div class="absolute inset-0 bg-gradient-to-r from-slate-100/95 via-slate-100/60 to-transparent dark:from-neutral-950/95 dark:via-neutral-900/50 dark:to-transparent" />
        </div>

        <div class="relative z-10">
          <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-600 dark:text-primary-400 mb-1">
            <span class="relative flex h-2 w-2">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary-400 opacity-75" />
              <span class="relative inline-flex rounded-full h-2 w-2 bg-primary-500" />
            </span>
            Администратор · Все клиенты
          </div>
          <h1 class="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            История и статистика пропусков
          </h1>
          <p class="text-xs text-slate-600 dark:text-neutral-300 mt-1 max-w-lg font-medium">
            Кем, когда и на какие адреса/устройства добавлены номера из access-логов
          </p>
        </div>

        <UButton
          variant="outline"
          color="neutral"
          size="md"
          icon="i-lucide-refresh-cw"
          :loading="pending"
          class="relative z-10 self-start sm:self-auto bg-white/80 dark:bg-neutral-800/80 hover:bg-white dark:hover:bg-neutral-800 border-slate-300/80 dark:border-neutral-700 text-slate-800 dark:text-neutral-200 shadow-xs backdrop-blur-xs transition-all active:scale-95 rounded-xl font-semibold"
          @click="refresh()"
        >
          Обновить
        </UButton>
      </div>

      <!-- Фильтры -->
      <div class="flex flex-col sm:flex-row gap-3 p-4 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border border-slate-200/80 dark:border-neutral-800/80 rounded-2xl shadow">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Поиск по номеру авто, адресу или комментарию..."
          class="flex-1"
        />
        <UInput
          v-model="userIdFilter"
          placeholder="ID клиента (например 764)"
          class="w-full sm:w-48"
        />
      </div>

      <!-- Состояние загрузки -->
      <div
        v-if="pending && filteredLogs.length === 0"
        class="py-16 text-center text-slate-500 dark:text-neutral-400 text-sm bg-white/70 dark:bg-neutral-900/70 backdrop-blur-md rounded-3xl border border-slate-200/80 dark:border-neutral-800/80 shadow-lg"
      >
        <UIcon name="i-lucide-loader-2" class="w-6 h-6 animate-spin mx-auto mb-2 text-primary-500" />
        Загрузка истории из логов...
      </div>

      <div
        v-else
        class="bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border border-slate-200/80 dark:border-neutral-800/80 rounded-3xl overflow-hidden shadow-xl"
      >
        <div class="p-4 px-6 border-b border-slate-200/80 dark:border-neutral-800 flex items-center justify-between">
          <h2 class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-neutral-300">
            Журнал выданных пропусков
          </h2>
          <span class="text-xs text-slate-500 dark:text-neutral-400 font-mono tabular-nums">
            {{ filteredLogs.length }} записей
          </span>
        </div>

        <div v-if="filteredLogs.length === 0" class="py-12 text-center text-xs text-slate-400 dark:text-neutral-500">
          Записей не найдено
        </div>

        <template v-else>
          <!-- Мобильный вид -->
          <div class="block md:hidden divide-y divide-slate-100 dark:divide-neutral-800/80">
            <div
              v-for="(log, idx) in filteredLogs"
              :key="`mob_${log.time}_${log.carNumber}_${idx}`"
              class="p-4 space-y-3 hover:bg-slate-50/50 dark:hover:bg-neutral-800/30 transition-colors"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ formatLogInterval(log.createdAt, log.expiresAt, log.time) }}
                </span>
                <RussianPlate :plate-number="log.carNumber" />
              </div>

              <div class="text-xs flex flex-wrap gap-x-4 gap-y-1">
                <div>
                  <span class="text-slate-400">Клиент: </span>
                  <span class="font-mono font-semibold text-slate-800 dark:text-neutral-200">
                    {{ log.userId ?? '—' }}
                  </span>
                </div>
                <div>
                  <span class="text-slate-400">Адрес: </span>
                  <span class="font-semibold text-emerald-700 dark:text-emerald-400">
                    #{{ log.addressId ?? '—' }}
                  </span>
                </div>
              </div>

              <div class="flex items-center justify-between pt-1">
                <span class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Устройства:</span>
                <DeviceStatusPill
                  :devices-status="log.devicesStatus"
                  :get-device-name="getDeviceName"
                />
              </div>

              <div v-if="log.comment" class="text-xs text-slate-700 dark:text-neutral-300 bg-slate-100/70 dark:bg-neutral-800/50 p-2.5 rounded-xl">
                <span class="font-semibold text-slate-400 text-[10px] uppercase block mb-0.5">Комментарий:</span>
                {{ log.comment }}
              </div>
            </div>
          </div>

          <!-- Десктопная таблица -->
          <div class="hidden md:block overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead class="bg-slate-200/50 dark:bg-neutral-950/60 text-[11px] uppercase tracking-wider text-slate-600 dark:text-neutral-400 border-b border-slate-300/80 dark:border-neutral-800">
              <tr>
                <th class="py-3.5 px-5 font-bold">Время</th>
                <th class="py-3.5 px-5 font-bold">Номер авто</th>
                <th class="py-3.5 px-5 font-bold">Клиент (ID)</th>
                <th class="py-3.5 px-5 font-bold">Адрес / Устройства</th>
                <th class="py-3.5 px-5 font-bold">Комментарий</th>
              </tr>
              </thead>
              <tbody class="divide-y divide-slate-200/60 dark:divide-neutral-800/60 text-slate-700 dark:text-neutral-200">
              <tr
                v-for="(log, idx) in filteredLogs"
                :key="`${log.time}_${log.carNumber}_${idx}`"
                class="transition-colors duration-150
                         even:bg-slate-100/40 dark:even:bg-neutral-900/40
                         hover:bg-slate-200/60 dark:hover:bg-neutral-800/70"
              >
                <td class="py-3.5 px-5 font-mono text-[11px] text-slate-600 dark:text-neutral-400 whitespace-nowrap align-middle">
                  {{ formatLogInterval(log.createdAt, log.expiresAt, log.time) }}
                </td>

                <td class="py-3.5 px-5 whitespace-nowrap align-middle">
                  <RussianPlate :plate-number="log.carNumber" />
                </td>

                <td class="py-3.5 px-5 font-mono whitespace-nowrap align-middle">
                    <span v-if="log.userId !== undefined && log.userId !== null && log.userId !== ''" class="font-semibold text-slate-800 dark:text-neutral-100">
                      #{{ log.userId }}
                    </span>
                  <span v-else class="text-slate-400 dark:text-neutral-500 italic text-[11px]">нет</span>
                </td>

                <td class="py-3.5 px-5 align-middle space-y-1">
                  <div class="font-semibold text-emerald-700 dark:text-emerald-400">
                    Адрес #{{ log.addressId ?? '—' }}
                  </div>
                  <DeviceStatusPill
                    :devices-status="log.devicesStatus"
                    :get-device-name="getDeviceName"
                  />
                </td>

                <td class="py-3.5 px-5 truncate max-w-[200px] align-middle" :title="log.comment || ''">
                    <span v-if="log.comment" class="text-slate-700 dark:text-neutral-300 font-medium">
                      {{ log.comment }}
                    </span>
                  <span v-else class="text-slate-400 dark:text-neutral-500 italic text-[11px]">нет</span>
                </td>
              </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
