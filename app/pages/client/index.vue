<script setup lang="ts">
import { useClientAddressesStore } from '~/stores/client/addresses'
import { useAddressPassesManager, type ManagedAddressItem } from '~/composables/passes/useAddressPassesManager'
import { useAuthSessionStore } from '~/stores/auth/session'

definePageMeta({ layout: 'client' })

const MAX_ACTIVE_PASSES_PER_ADDRESS = 2

const authStore = useAuthSessionStore()
const isCompany = computed(() => authStore.isCompany)

const addressStore = useClientAddressesStore()
const addresses = computed(() => (addressStore.addresses as ManagedAddressItem[]) ?? [])

useSeoMeta({
  title: 'Мои объекты и доступы',
  description: 'Интеллектуальная система управления доступом'
})

const {
  passesStore,
  getForm,
  toggleDeviceSelection,
  handleAddressSubmit,
  handleRevokeRecords,
  getActiveNumbers
} = useAddressPassesManager({
  addresses,
  fetchAddresses: () => addressStore.fetchAddresses(),
  fetchAddressesWhenEmpty: true
})

const isRefreshingAll = computed(() => {
  return Boolean(addressStore.pending) || passesStore.loading || passesStore.checkingDevices
})

const handleRefreshAll = async () => {
  await Promise.all([
    passesStore.fetchActivePasses(),
    addressStore.fetchAddresses()
  ])
  await passesStore.pingDevices({ forceRefresh: true })
}

const getAddressActiveCount = (addressId: number): number => {
  return getActiveNumbers(addressId).length
}

// 👇 Компаниям лимит не применяем
const isPassLimitReached = (addressId: number): boolean => {
  if (isCompany.value) return false
  return getAddressActiveCount(addressId) >= MAX_ACTIVE_PASSES_PER_ADDRESS
}

const onSubmitAddress = async (addr: ManagedAddressItem) => {
  if (isPassLimitReached(addr.address_id)) {
    return
  }
  await handleAddressSubmit(addr)
}
</script>

<template>
  <div class="relative min-h-screen py-2 px-1 sm:px-4">
    <!-- Фоновый паттерн с номерами -->
    <div
      class="fixed inset-0 pointer-events-none z-0 transition-opacity duration-300 opacity-70 dark:opacity-55 bg-repeat bg-[length:550px_auto]"
      style="background-image: url('/images/background/background-numbers.jpeg');"
    />

    <!-- Облегченный оверлей -->
    <div
      class="fixed inset-0 pointer-events-none z-0 bg-gradient-to-b from-slate-100/40 via-slate-100/50 to-slate-200/60 dark:from-neutral-950/45 dark:via-neutral-950/60 dark:to-neutral-900/75"
    />

    <!-- Основной контент страницы -->
    <div class="relative z-10 space-y-6 max-w-5xl mx-auto pb-12">
      <!-- Баннер-шапка -->
      <ClientAddressHeader
        :pending="isRefreshingAll"
        @refresh="handleRefreshAll"
      />

      <!-- Ошибка загрузки -->
      <div v-if="addressStore.error" class="bg-red-50/90 dark:bg-red-950/60 backdrop-blur-md border border-red-200 dark:border-red-900 rounded-2xl p-6 text-red-600 dark:text-red-400 text-sm">
        Не удалось загрузить объекты. Попробуйте обновить страницу.
      </div>
      <div v-else-if="addressStore.pending" class="py-16 text-center text-neutral-400 text-sm">
        <UIcon name="i-lucide-loader-2" class="w-6 h-6 animate-spin mx-auto mb-2 text-primary-500" />
        Подключение к оборудованию...
      </div>

      <!-- Список объектов -->
      <div v-else class="space-y-4">
        <div
          v-for="addr in addresses"
          :key="addr.address_id"
          class="bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800/80 rounded-3xl shadow-lg hover:shadow-xl transition-all overflow-hidden"
        >
          <!-- Шапка объекта с устройствами и формой ввода -->
          <ClientAddressCardHeader
            :address-id="addr.address_id"
            :address-name="addr.address_name"
            :active-passes-count="getAddressActiveCount(addr.address_id)"
            :devices="addr.devices || []"
            :form="getForm(addr.address_id)"
            @toggle-device="toggleDeviceSelection(addr.address_id, $event)"
            @submit-form="onSubmitAddress(addr)"
          />

          <!-- Подсказка о достижении лимита (не показывается компаниям, т.к. isPassLimitReached = false) -->
          <div
            v-if="isPassLimitReached(addr.address_id)"
            class="mx-6 mt-4 px-4 py-2.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-medium flex items-center gap-2"
          >
            <UIcon name="i-lucide-info" class="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Достигнут лимит ({{ MAX_ACTIVE_PASSES_PER_ADDRESS }} активных номера на объект). Чтобы добавить новый номер, удалите один из текущих.
            </span>
          </div>

          <!-- Блок активных номеров -->
          <div class="p-6 pt-2 bg-transparent">
            <ClientAddressNumberList
              :active-numbers="getActiveNumbers(addr.address_id)"
              :devices="addr.devices || []"
              @revoke="handleRevokeRecords"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
