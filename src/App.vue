<script setup>
import { watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AtlantechLogo from '@/brand/AtlantechLogo.vue'
import AppShell from '@/app/shell/AppShell.vue'
import AtlToaster from '@/components/ui/AtlToaster.vue'
import { setLocale } from '@/i18n'

const { t, locale } = useI18n()
const route = useRoute()

// The browser tab names the page ("Users · ATLANTECH") and follows the language.
watchEffect(() => {
  const key = route.meta.titleKey
  document.title = key ? `${t(key)} · ATLANTECH` : 'ATLANTECH'
})

function toggleLocale() {
  setLocale(locale.value === 'en' ? 'ar' : 'en')
}
</script>

<template>
  <AppShell v-if="route.meta.layout === 'app'">
    <RouterView />
  </AppShell>
  <div v-else class="min-h-screen bg-page text-fg">
    <header
      v-if="!route.meta.ownHeader"
      class="flex items-center gap-3 bg-inverse px-4 py-2 text-fg-inverse"
    >
      <AtlantechLogo shape="wordmark" tone="reversed" :height="28" />
      <button
        type="button"
        class="ms-auto rounded-control border border-fg-inverse/40 px-3 py-1 text-sm"
        @click="toggleLocale"
      >
        {{ t('language.switch') }}
      </button>
    </header>
    <main>
      <RouterView />
    </main>
  </div>
  <AtlToaster />
</template>
