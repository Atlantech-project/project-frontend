<script setup>
import { useI18n } from 'vue-i18n'
import AtlIcon from '@/components/AtlIcon.vue'
import { contact, phoneHref } from './contact'
import LandingSocials from './LandingSocials.vue'
import { vSpotlight, vTilt } from './glass'
import { vReveal } from './reveal'

const { t } = useI18n()

const channels = [
  { key: 'email', icon: 'mail', value: contact.email, href: `mailto:${contact.email}` },
  {
    key: 'phone',
    icon: 'phone',
    value: contact.phone,
    href: phoneHref,
  },
]
</script>

<!-- How to reach the team: email, phone and social accounts. -->
<template>
  <section id="contact" class="atl-lux-paper-2 scroll-mt-16 px-4 py-24 sm:py-28">
    <div class="mx-auto grid max-w-6xl items-start gap-12 lg:grid-cols-[1fr_1.2fr]">
      <div>
        <h2
          v-reveal
          class="font-display text-3xl leading-tight font-semibold tracking-tight text-text sm:text-5xl"
        >
          {{ t('landing.contact.title') }}
        </h2>
        <p v-reveal="1" class="mt-5 max-w-md text-lg leading-relaxed text-text">
          {{ t('landing.contact.body') }}
        </p>
        <div v-reveal="2" class="mt-8">
          <a
            :href="`mailto:${contact.email}`"
            class="atl-glass atl-glass-btn inline-flex items-center gap-2 rounded-full bg-navy/90 px-6 py-3 font-semibold text-offwhite hover:bg-teal/90"
          >
            <AtlIcon name="mail" :size="18" class="atl-nudge-x" />
            {{ t('landing.contact.cta') }}
          </a>
        </div>
      </div>

      <div class="grid gap-4">
        <a
          v-for="(c, i) in channels"
          :key="c.key"
          v-reveal="i"
          v-spotlight
          v-tilt
          :href="c.href"
          class="atl-glass atl-glass--light group flex items-center gap-5 rounded-[var(--atl-radius-lg)] p-6"
        >
          <span
            class="grid size-14 shrink-0 place-items-center rounded-full bg-[var(--lux-champ)] text-navy transition-colors duration-300 group-hover:bg-navy group-hover:text-gold"
          >
            <AtlIcon :name="c.icon" :size="24" />
          </span>
          <span>
            <span class="block text-sm text-muted">{{ t(`landing.contact.${c.key}`) }}</span>
            <span class="block font-display text-xl font-semibold text-text">
              <bdi dir="ltr">{{ c.value }}</bdi>
            </span>
          </span>
        </a>
        <div
          v-reveal="2"
          v-spotlight
          v-tilt
          class="atl-glass atl-glass--light rounded-[var(--atl-radius-lg)] p-6"
        >
          <p class="mb-4 text-sm text-muted">{{ t('landing.contact.follow') }}</p>
          <LandingSocials tone="dark" />
        </div>
      </div>
    </div>
  </section>
</template>
