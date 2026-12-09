<script setup>
import { useI18n } from 'vue-i18n'
import { setLocale } from '@/i18n'
import AtlIcon from '@/components/AtlIcon.vue'
import AtlantechLogo from '@/brand/AtlantechLogo.vue'
import { usePortName } from '@/app/useSystemInfo'
import background from '@/assets/images/port-login-bg.webp'

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
})

const { t, locale } = useI18n()

function toggleLocale() {
  setLocale(locale.value === 'en' ? 'ar' : 'en')
}

const portName = usePortName()
</script>

<!-- Frame shared by the P-16 sign-in states (Figma "P-16 / Port Login / *"): aerial photo of a
     container ship under a navy tint, white card with the logo, title, current port and the
     deployment note. On wide screens the card sits on the end side and the ship shows on the start
     side: the photo is mirrored in English so the bow points at the card, and shown as is in
     Arabic, where the card is on the left. The page content goes in the default slot and receives
     `portName`. -->
<template>
  <main
    class="relative grid min-h-screen place-items-center overflow-x-hidden bg-inverse px-4 py-6 sm:py-10 lg:justify-items-end lg:pe-[8vw]"
  >
    <img
      :src="background"
      alt=""
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 size-full -scale-x-100 object-cover object-[66%_50%] rtl:scale-x-100 rtl:object-[34%_50%]"
    />
    <div aria-hidden="true" class="pointer-events-none absolute inset-0 bg-navy-700/50" />

    <!-- Language switch: shows the other language's name, like the sidebar and the landing nav. -->
    <button
      type="button"
      class="absolute end-4 top-4 flex h-10 items-center gap-2 rounded-full border border-offwhite/25 bg-inverse/60 px-4 type-strong-m text-offwhite backdrop-blur transition-colors hover:bg-inverse/80 focus-visible:shadow-focus focus-visible:outline-none sm:end-6 sm:top-6"
      @click="toggleLocale"
    >
      <AtlIcon name="globe" :size="18" />
      {{ t('language.switch') }}
    </button>

    <section
      class="relative flex w-full max-w-[480px] flex-col gap-4 rounded-card border border-edge bg-card p-7 shadow-[0_16px_48px_0_rgb(0_0_0/0.28)]"
      aria-labelledby="auth-title"
    >
      <header class="flex flex-col items-center gap-2 text-center">
        <AtlantechLogo :height="80" :card-on-dark="false" />
        <h1 id="auth-title" class="type-h1 text-fg">{{ title }}</h1>
        <p v-if="subtitle" class="type-body-m text-fg-muted">{{ subtitle }}</p>
        <div v-if="portName" class="flex w-full flex-col gap-0.5 bg-subtle px-3 py-2.5 text-start">
          <span class="type-caption text-fg-muted">{{ t('login.currentPort') }}</span>
          <span class="type-strong-m text-fg">{{ portName }}</span>
        </div>
      </header>

      <slot :port-name="portName" />

      <footer class="flex flex-col gap-2">
        <hr class="border-edge" />
        <p class="type-caption text-fg-muted">
          {{ portName ? t('login.deployment', { port: portName }) : t('login.deploymentGeneric') }}
        </p>
      </footer>
    </section>
  </main>
</template>
