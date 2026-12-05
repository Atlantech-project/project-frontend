<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppIcon from '@/components/AppIcon.vue'
import AtlWave from '@/components/AtlWave.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import { useSessionStore } from '@/stores/session'
import { ACCESS_DENIED_REASONS } from '@/app/router/guard'
import { HOME } from './redirect'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const reason = computed(() =>
  ACCESS_DENIED_REASONS.includes(route.query.reason) ? route.query.reason : 'permissions',
)
// Field roles (DEC-48) have no web pages, so the way out is signing out, not going home.
const mobileOnly = computed(() => reason.value === 'mobileOnly')
const signingOut = ref(false)

async function signOut() {
  signingOut.value = true
  try {
    await session.logout()
  } catch {
    // Signed out locally anyway.
  } finally {
    signingOut.value = false
    await router.replace({ name: 'login' })
  }
}
</script>

<!-- P-20 Access Denied (FE-021). Same look as the 404 page: a padlock replaces the 0 in 403,
     then the reason, what to do and the way out. -->
<template>
  <section
    class="relative grid min-h-[calc(100vh-48px)] place-items-center overflow-hidden bg-page px-4 pb-24"
    aria-labelledby="denied-title"
  >
    <div class="grid max-w-xl justify-items-center gap-5 text-center">
      <div
        class="flex items-center gap-2 font-display text-8xl font-semibold text-brand sm:text-9xl"
        aria-hidden="true"
        dir="ltr"
      >
        <span>4</span>
        <svg class="size-20 sm:size-24" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="var(--color-teal-500)"
            stroke-width="6"
          />
          <path
            d="M37 46 V38 a13 13 0 0 1 26 0 V46"
            fill="none"
            stroke="var(--color-navy-800)"
            stroke-width="6"
            stroke-linecap="round"
          />
          <rect x="30" y="45" width="40" height="30" rx="5" fill="var(--color-gold-500)" />
          <circle cx="50" cy="57" r="4" fill="var(--color-navy-800)" />
          <path
            d="M50 59 V66"
            stroke="var(--color-navy-800)"
            stroke-width="4"
            stroke-linecap="round"
          />
        </svg>
        <span>3</span>
      </div>
      <h1 id="denied-title" class="type-h1 text-fg">{{ t('accessDenied.title') }}</h1>
      <p class="text-fg-secondary">{{ t('accessDenied.body') }}</p>
      <p
        class="rounded-control border border-edge bg-card px-4 py-2.5 type-body-s text-fg"
        role="note"
      >
        <span class="type-strong-s">{{ t('accessDenied.reasonLabel') }}:</span>
        {{ t(`accessDenied.reasons.${reason}`) }}
        <span class="text-fg-muted">{{ t(`accessDenied.help.${reason}`) }}</span>
      </p>
      <AtlButton v-if="mobileOnly" :loading="signingOut" @click="signOut">
        <AppIcon name="arrowleft" />
        {{ t('accessDenied.signOut') }}
      </AtlButton>
      <AtlButton v-else @click="router.replace(HOME)">
        <AppIcon name="home" />
        {{ t('accessDenied.backHome') }}
      </AtlButton>
    </div>
    <AtlWave animated class="absolute inset-x-0 bottom-0 h-16" />
  </section>
</template>
