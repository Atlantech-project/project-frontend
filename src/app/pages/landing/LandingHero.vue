<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { range, useScrollProgress } from '@/composables/useScrollProgress'
import PortSkyline from './PortSkyline.vue'

const { t } = useI18n()
const section = ref(null)
const progress = useScrollProgress(section)
const reduced =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const smooth = (p) => p * p * (3 - 2 * p)

// The headline stays while the scroll sails the ship across the harbour, from the open sea
// on the right until it leaves the port on the left. The ship eases towards the scroll
// position instead of jumping with it, so it glides at its own slow pace.
const target = () => (reduced ? 1 : smooth(range(progress.value, 0.02, 0.92)))
const sail = ref(target())
// The port's lights switch on as the ship arrives, then the moon rises over the harbour.
const lights = computed(() => range(sail.value, 0.02, 0.32))
const moon = computed(() => range(sail.value, 0.3, 1))
let frame = 0

function glide() {
  const gap = target() - sail.value
  sail.value = Math.abs(gap) < 0.0005 ? target() : sail.value + gap * 0.035
  frame = sail.value === target() ? 0 : requestAnimationFrame(glide)
}

watch(progress, () => {
  if (!frame) frame = requestAnimationFrame(glide)
})

onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<!-- Hero: a tall section whose stage stays pinned while the scroll sails the ship. -->
<template>
  <section id="top" ref="section" class="atl-hero relative h-[320svh] text-offwhite">
    <div class="atl-hero__stage atl-sky atl-grain sticky top-0 h-svh overflow-hidden">
      <div
        class="atl-hero__moonlight absolute inset-0"
        :style="{ opacity: moon }"
        aria-hidden="true"
      />
      <div class="atl-hero__stars absolute inset-0" aria-hidden="true" />
      <div class="atl-hero__stars atl-hero__stars--b absolute inset-0" aria-hidden="true" />
      <span class="atl-hero__shoot" aria-hidden="true" />
      <PortSkyline class="atl-hero__skyline" :sail="sail" :moon="moon" :lights="lights" />

      <div class="atl-hero__title absolute inset-x-0 top-[max(15svh,5.5rem)] z-10 px-4 text-center">
        <h1
          class="font-display text-4xl leading-[1.04] font-semibold tracking-tight sm:text-7xl lg:text-8xl rtl:sm:text-6xl rtl:lg:text-7xl"
        >
          <span class="atl-rise block" style="--atl-rise-delay: 120ms">
            {{ t('landing.hero.line1') }}
          </span>
          <span class="atl-rise block" style="--atl-rise-delay: 260ms">
            {{ t('landing.hero.line2') }}
          </span>
        </h1>
        <p
          class="atl-rise mx-auto mt-5 max-w-xl text-lg text-offwhite/75 sm:text-xl"
          style="--atl-rise-delay: 420ms"
        >
          {{ t('landing.hero.body') }}
        </p>
        <div
          class="atl-rise mt-8 flex flex-wrap justify-center gap-3"
          style="--atl-rise-delay: 560ms"
        >
          <a
            href="#how"
            class="atl-glass atl-glass-btn atl-lux-gold rounded-full px-6 py-3 font-semibold"
          >
            {{ t('landing.hero.ctaHow') }}
          </a>
          <a
            href="#features"
            class="atl-glass atl-glass-btn rounded-full px-6 py-3 font-semibold hover:bg-offwhite/15"
          >
            {{ t('landing.hero.ctaFeatures') }}
          </a>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Night over the port: a deep navy sky (premium.css sets --lux-night). */
.atl-sky {
  background: var(--lux-night);
}

/* Moonlight: the sky falls off slowly to a teal horizon, with a faint champagne glow near
   the moon. */
.atl-hero__moonlight {
  background:
    radial-gradient(55% 45% at 78% 6%, rgb(201 169 110 / 0.13), transparent 65%),
    radial-gradient(90% 55% at 50% 105%, rgb(64 126 140 / 0.55), transparent 70%),
    linear-gradient(
      180deg,
      var(--lux-night) 0%,
      #05202c 30%,
      #082d3b 55%,
      #0f4252 78%,
      #1a5666 100%
    );
}

/* The headline: warm white, settling into champagne at the foot of the letters. */
.atl-hero__title h1 > span {
  background: linear-gradient(180deg, #fdfbf7 35%, #e8d9bd 100%);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.atl-hero__stars {
  background-image:
    radial-gradient(1.5px 1.5px at 12% 18%, rgb(229 225 221 / 0.8), transparent 60%),
    radial-gradient(1px 1px at 27% 42%, rgb(229 225 221 / 0.6), transparent 60%),
    radial-gradient(1.5px 1.5px at 41% 9%, rgb(229 225 221 / 0.7), transparent 60%),
    radial-gradient(1px 1px at 58% 31%, rgb(229 225 221 / 0.6), transparent 60%),
    radial-gradient(1.5px 1.5px at 73% 14%, rgb(229 225 221 / 0.8), transparent 60%),
    radial-gradient(1px 1px at 86% 38%, rgb(229 225 221 / 0.5), transparent 60%),
    radial-gradient(1px 1px at 93% 7%, rgb(229 225 221 / 0.7), transparent 60%),
    radial-gradient(1px 1px at 5% 52%, rgb(229 225 221 / 0.5), transparent 60%),
    radial-gradient(1.5px 1.5px at 66% 55%, rgb(229 225 221 / 0.5), transparent 60%),
    radial-gradient(1px 1px at 35% 60%, rgb(229 225 221 / 0.4), transparent 60%);
  animation: atl-twinkle 5s ease-in-out infinite;
}

/* A second set of stars twinkles out of step with the first. */
.atl-hero__stars--b {
  background-image:
    radial-gradient(1px 1px at 8% 30%, rgb(229 225 221 / 0.7), transparent 60%),
    radial-gradient(1.5px 1.5px at 19% 8%, rgb(229 225 221 / 0.6), transparent 60%),
    radial-gradient(1px 1px at 33% 24%, rgb(229 225 221 / 0.7), transparent 60%),
    radial-gradient(1px 1px at 49% 46%, rgb(229 225 221 / 0.5), transparent 60%),
    radial-gradient(1.5px 1.5px at 62% 6%, rgb(229 225 221 / 0.7), transparent 60%),
    radial-gradient(1px 1px at 79% 26%, rgb(229 225 221 / 0.6), transparent 60%),
    radial-gradient(1.5px 1.5px at 90% 48%, rgb(229 225 221 / 0.5), transparent 60%),
    radial-gradient(1px 1px at 52% 18%, rgb(229 225 221 / 0.6), transparent 60%);
  animation-duration: 7s;
  animation-delay: -3s;
}

/* Now and then a shooting star crosses the upper sky. */
.atl-hero__shoot {
  position: absolute;
  top: 12%;
  left: 78%;
  width: 140px;
  height: 1.5px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgb(229 225 221 / 0.9), transparent);
  opacity: 0;
  rotate: -18deg;
  animation: atl-shoot 11s ease-out 3s infinite;
}

@keyframes atl-twinkle {
  50% {
    opacity: 0.35;
  }
}

@keyframes atl-shoot {
  0%,
  90% {
    opacity: 0;
    translate: 0 0;
  }
  92% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    translate: -320px 104px;
  }
}

.atl-rise {
  animation: atl-rise 1.1s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  animation-delay: var(--atl-rise-delay, 0ms);
}

@keyframes atl-rise {
  from {
    opacity: 0;
    transform: translateY(28px);
    filter: blur(8px);
  }
}

/* Less motion: no pinned reveal; the headline and the port simply stack. */
@media (prefers-reduced-motion: reduce) {
  .atl-hero {
    height: auto;
  }
  .atl-hero__stage {
    position: relative;
    height: auto;
    display: grid;
    gap: 3rem;
    padding: 5rem 0 6rem;
  }
  .atl-hero__skyline {
    position: relative;
    order: 3;
  }
  .atl-hero__title,
  .atl-hero__skyline {
    position: relative;
    inset: auto;
    opacity: 1 !important;
    transform: none !important;
    translate: none;
  }
  .atl-rise,
  .atl-hero__stars {
    animation: none;
  }
  .atl-hero__shoot {
    display: none;
  }
}
</style>
