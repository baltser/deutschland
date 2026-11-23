<script setup lang="ts">
interface LogEntry {
  time?: string | number
  formattedTime?: string
  msg?: string
  action?: string
  status?: string
  error?: string
  comment?: string
  carNumber?: string
  phone?: string
  role?: string
  deviceId?: number | string
  addressId?: number | string
  userId?: number | string
  recordId?: string | number
  [key: string]: unknown
}

interface LogsResponse {
  domain: string
  logs: LogEntry[]
  total: number
}

definePageMeta({ layout: 'admin' })

useSeoMeta({
  title: 'Системный журнал (Логи)',
  description: 'Мониторинг работы системы, очередей, авторизации и истории доступа',
})

const searchQuery = ref('')
const selectedDomain = ref<string>('app') // 'app', 'access', 'queue', 'auth'
const selectedFilter = ref<string>('all')
const limit = ref(100)

// Запрашиваем логи с бэкенда с учетом выбранного домена
const { data, pending, refresh } = useFetch<LogsResponse>('/api/admin/logs', {
  query: { domain: selectedDomain, search: searchQuery, limit },
  watch: [selectedDomain, searchQuery, limit]
})

// Умная фильтрация в зависимости от выбранного домена и типа события
const filteredLogs = computed<LogEntry[]>(() => {
  if (!data.value?.logs) return []
  if (selectedFilter.value === 'all') return data.value.logs

  return data.value.logs.filter((log: LogEntry) => {
    if (selectedFilter.value === 'success') return log.status === 'success' || log.action === 'add' || log.action === 'login'
    if (selectedFilter.value === 'warning') return log.status === 'warning' || log.action === 'duplicate'
    if (selectedFilter.value === 'error') return log.status === 'error' || log.action === 'error' || Boolean(log.error)
    if (selectedFilter.value === 'add') return log.action === 'add'
    if (selectedFilter.value === 'expire') return log.action === 'expire'
    if (selectedFilter.value === 'delete') return log.action === 'delete'
    if (selectedFilter.value === 'auth') return log.action === 'login' || log.action === 'failed_login' || log.action === 'registration_success'
    return true
  })
})

// Конфигурация внешнего вида записи в зависимости от её свойств
function getLogConfig(row: LogEntry) {
  // Ошибки
  if (row.status === 'error' || row.action === 'error' || row.error || row.action === 'failed_login') {
    return {
      icon: 'i-lucide-alert-triangle',
      color: 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900',
      badgeColor: 'error' as const,
      title: 'Ошибка'
    }
  }
  // Успешные добавления / входы / активации
  if (row.action === 'add' || row.action === 'login' || row.action === 'registration_success' || row.status === 'success') {
    return {
      icon: 'i-lucide-check-circle-2',
      color: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900',
      badgeColor: 'success' as const,
      title: row.action === 'login' ? 'Вход' : 'Успешно'
    }
  }
  // Удаления / экспирация / выход
  if (row.action === 'expire' || row.action === 'delete' || row.action === 'logout') {
    return {
      icon: 'i-lucide-clock-rewind',
      color: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-900',
      badgeColor: 'warning' as const,
      title: row.action === 'delete' ? 'Отозван' : 'Истек срок'
    }
  }
  // Предупреждения
  if (row.action === 'duplicate' || row.status === 'warning') {
    return {
      icon: 'i-lucide-info',
      color: 'bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 border-sky-200 dark:border-sky-900',
      badgeColor: 'info' as const,
      title: 'Внимание'
    }
  }
  // Дефолтная иконка
  return {
    icon: 'i-lucide-activity',
    color: 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-700',
    badgeColor: 'neutral' as const,
    title: row.action || selectedDomain.value
  }
}
</script>

<template>
  <div class="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
    <!-- Шапка -->
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div>
        <h1 class="text-2xl font-bold text-neutral-900 dark:text-white">
          Системный журнал (Логи)
        </h1>
        <p class="text-sm text-neutral-500 dark:text-neutral-400">
          Изолированные потоки логов системы, клиентов, очередей и авторизации.
        </p>
      </div>

      <UButton
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="subtle"
        size="sm"
        :loading="pending"
        @click="() => refresh()"
      >
        Обновить
      </UButton>
    </div>

    <!-- Переключатель доменов логов (Файлов) -->
    <div class="flex items-center gap-2 overflow-x-auto pb-2 border-b border-neutral-200 dark:border-neutral-800">
      <span class="text-xs font-medium text-neutral-400 mr-2 uppercase tracking-wider">Файл:</span>
      <UButton
        size="xs"
        :variant="selectedDomain === 'app' ? 'solid' : 'ghost'"
        color="neutral"
        @click="selectedDomain = 'app'; selectedFilter = 'all'"
      >
        📂 app.log (Система / Аудит)
      </UButton>
      <UButton
        size="xs"
        :variant="selectedDomain === 'access' ? 'solid' : 'ghost'"
        color="neutral"
        @click="selectedDomain = 'access'; selectedFilter = 'all'"
      >
        👥 access.log (Клиенты)
      </UButton>
      <UButton
        size="xs"
        :variant="selectedDomain === 'queue' ? 'solid' : 'ghost'"
        color="neutral"
        @click="selectedDomain = 'queue'; selectedFilter = 'all'"
      >
        ⚡ queue.log (Воркеры)
      </UButton>
      <UButton
        size="xs"
        :variant="selectedDomain === 'auth' ? 'solid' : 'ghost'"
        color="neutral"
        @click="selectedDomain = 'auth'; selectedFilter = 'all'"
      >
        🔐 auth.log (Авторизация)
      </UButton>
    </div>

    <!-- Панель поиска и фильтров -->
    <div class="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 shadow-sm space-y-4">
      <div class="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <UInput
          v-model="searchQuery"
          placeholder="Поиск по гос. номеру, телефону, ID или тексту..."
          icon="i-lucide-search"
          size="sm"
          class="w-full sm:w-96"
          clearable
        />

        <div class="text-xs text-neutral-500">
          Показано записей: <span class="font-semibold text-neutral-900 dark:text-white">{{ filteredLogs.length }}</span> из {{ data?.total || 0 }}
        </div>
      </div>

      <!-- Контекстные фильтры в зависимости от выбранного файла -->
      <div class="flex flex-wrap gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
        <UButton
          size="xs"
          :variant="selectedFilter === 'all' ? 'solid' : 'subtle'"
          color="neutral"
          @click="selectedFilter = 'all'"
        >
          Все события
        </UButton>

        <!-- Фильтры для app / access -->
        <template v-if="selectedDomain === 'app' || selectedDomain === 'access'">
          <UButton
            size="xs"
            :variant="selectedFilter === 'add' ? 'solid' : 'subtle'"
            color="success"
            @click="selectedFilter = 'add'"
          >
            Добавления
          </UButton>
          <UButton
            size="xs"
            :variant="selectedFilter === 'expire' ? 'solid' : 'subtle'"
            color="warning"
            @click="selectedFilter = 'expire'"
          >
            Истек срок
          </UButton>
          <UButton
            size="xs"
            :variant="selectedFilter === 'delete' ? 'solid' : 'subtle'"
            color="warning"
            @click="selectedFilter = 'delete'"
          >
            Отозваны
          </UButton>
        </template>

        <!-- Фильтры для auth -->
        <template v-if="selectedDomain === 'auth'">
          <UButton
            size="xs"
            :variant="selectedFilter === 'auth' ? 'solid' : 'subtle'"
            color="success"
            @click="selectedFilter = 'auth'"
          >
            Успешные входы
          </UButton>
        </template>

        <!-- Общие фильтры состояний -->
        <UButton
          size="xs"
          :variant="selectedFilter === 'error' ? 'solid' : 'subtle'"
          color="error"
          @click="selectedFilter = 'error'"
        >
          Ошибки
        </UButton>
      </div>
    </div>

    <!-- Лента логов -->
    <div class="space-y-3">
      <div v-if="pending && !filteredLogs.length" class="py-12 text-center text-sm text-neutral-400">
        <UIcon name="i-lucide-loader-2" class="w-6 h-6 animate-spin mx-auto mb-2 text-primary-500" />
        Загрузка логов...
      </div>

      <div v-else-if="filteredLogs.length === 0" class="py-12 text-center text-sm text-neutral-400 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl">
        В журнале "{{ selectedDomain }}.log" ничего не найдено.
      </div>

      <div
        v-for="(row, index) in filteredLogs"
        :key="index"
        class="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 rounded-2xl p-4 shadow-xs hover:shadow-md transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
      >
        <div class="flex items-start gap-3.5">
          <!-- Иконка события -->
          <div :class="['w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5', getLogConfig(row).color]">
            <UIcon :name="getLogConfig(row).icon" class="w-4 h-4" />
          </div>

          <div class="space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <!-- Действие / Статус -->
              <UBadge :color="getLogConfig(row).badgeColor" variant="subtle" size="xs">
                {{ row.action ? `действие: ${row.action}` : getLogConfig(row).title }}
              </UBadge>

              <!-- Гос. номер (если есть в проходах) -->
              <span v-if="row.carNumber" class="font-mono font-bold text-xs px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white border border-neutral-200 dark:border-neutral-700">
                🚗 {{ row.carNumber }}
              </span>

              <!-- Телефон (если есть в авторизации) -->
              <span v-if="row.phone" class="font-mono text-xs px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                📞 {{ row.phone }}
              </span>

              <!-- Роль пользователя (если передана) -->
              <span v-if="row.role" class="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400 border border-primary-200 dark:border-primary-900">
                {{ row.role }}
              </span>
            </div>

            <!-- Основной текст сообщения -->
            <p class="text-xs sm:text-sm font-medium text-neutral-800 dark:text-neutral-200">
              {{ row.msg }}
            </p>

            <!-- Ошибка -->
            <p v-if="row.error" class="text-xs text-red-600 dark:text-red-400 font-mono">
              {{ row.error }}
            </p>

            <!-- Комментарий -->
            <p v-if="row.comment" class="text-xs text-neutral-500 dark:text-neutral-400 italic">
              «{{ row.comment }}»
            </p>
          </div>
        </div>

        <!-- Правая колонка: Время и контекстные ID -->
        <div class="flex md:flex-col items-center md:items-end justify-between w-full md:w-auto pt-2 md:pt-0 border-t md:border-t-0 border-neutral-100 dark:border-neutral-800 text-[11px] font-mono text-neutral-400 gap-1">
          <span class="text-neutral-600 dark:text-neutral-300 font-semibold whitespace-nowrap">
            {{ row.formattedTime }}
          </span>
          <div class="flex items-center gap-2 flex-wrap justify-end">
            <span v-if="row.deviceId">dev: #{{ row.deviceId }}</span>
            <span v-if="row.addressId">addr: #{{ row.addressId }}</span>
            <span v-if="row.userId">user: #{{ row.userId }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
