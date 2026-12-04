<script setup>
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import 'leaflet/dist/leaflet.css'
import { ATTRIBUTION, SEAMARK_URL, TILE_URL, boundsOf, drawable, latLng, validPoints } from './map'

const props = defineProps({
  /**
   * What to draw, in order (later shapes sit on top):
   * { id, kind: 'area' | 'line' | 'marker', tone: 'brand' | 'accent' | 'teal' | 'muted',
   *   name, points: [{ latitude, longitude, label? }], numbered? }
   */
  shapes: { type: Array, default: () => [] },
  /** where to look when there is nothing to draw yet, e.g. the port position */
  center: { type: Object, default: null },
  /** accessible name of the map region */
  label: { type: String, required: true },
})

const { t } = useI18n()

// The brand palette tokens (foundations.css): navy, gold, teal, and a grey for inactive shapes.
// Leaflet draws SVG attributes, so the token values are read once from the page.
const TOKENS = {
  brand: '--color-navy-800',
  accent: '--color-gold-500',
  teal: '--color-teal-500',
  muted: '--color-neutral-500',
}
const token = (tone) => `var(${TOKENS[tone] ?? TOKENS.brand})`
function colour(tone) {
  const name = TOKENS[tone] ?? TOKENS.brand
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || token(tone)
}

const el = ref(null)
const map = shallowRef(null)
let L = null
let layer = null
let fitted = false

function draw() {
  if (!map.value) return
  layer.clearLayers()
  for (const shape of props.shapes) {
    if (!drawable(shape)) continue
    const color = colour(shape.tone)
    const points = validPoints(shape.points)
    const at = points.map((p) => p.at)
    if (shape.kind === 'area')
      L.polygon(at, { color, weight: 2, fillColor: color, fillOpacity: 0.08 })
        .bindTooltip(shape.name, { sticky: true })
        .addTo(layer)
    else if (shape.kind === 'line')
      L.polyline(at, { color, weight: 3, dashArray: '8 6' })
        .bindTooltip(shape.name, { sticky: true })
        .addTo(layer)
    if (shape.kind === 'marker')
      L.circleMarker(at[0], {
        radius: 6,
        color: 'white',
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
      })
        .bindTooltip(shape.name)
        .addTo(layer)
    if (shape.numbered)
      for (const p of points)
        L.marker(p.at, {
          icon: L.divIcon({
            className: '',
            html: `<span class="atl-map-pin" style="background:${color}">${p.number}</span>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
          keyboard: false,
        })
          .bindTooltip(p.label ? `${p.number} · ${p.label}` : String(p.number))
          .addTo(layer)
  }
  if (!fitted) fit()
}

// Zooms to everything drawn. Runs once by itself; after that only from the button, so the view
// doesn't jump while the user types a point.
function fit() {
  const bounds = boundsOf(props.shapes.filter(drawable))
  if (!map.value) return
  if (!bounds) {
    const at = latLng(props.center)
    if (at) map.value.setView(at, 13)
    return
  }
  fitted = true
  const [[s, w], [n, e]] = bounds
  if (s === n && w === e) map.value.setView([s, w], 13)
  else map.value.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 })
}

onMounted(async () => {
  L = (await import('leaflet')).default
  if (!el.value) return
  map.value = L.map(el.value, {
    zoomControl: true,
    attributionControl: true,
    scrollWheelZoom: false,
  })
  map.value.setView([26.8, 30.8], 5)
  if (TILE_URL) L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map.value)
  if (SEAMARK_URL) L.tileLayer(SEAMARK_URL, { maxZoom: 18, opacity: 0.9 }).addTo(map.value)
  layer = L.layerGroup().addTo(map.value)
  draw()
})

watch(() => props.shapes, draw, { deep: true })
watch(
  () => props.center,
  () => !fitted && fit(),
)

onBeforeUnmount(() => {
  map.value?.remove()
  map.value = null
})
</script>

<!-- View-only map (Sprint 4 follow-up): Leaflet on OpenStreetMap with the OpenSeaMap sea marks,
     drawing boundaries, channels and positions from the page's points tables. Editing stays in
     the tables; the map redraws as they change. Tiles need the internet unless .env points to a
     local map server; the shapes are drawn either way. -->
<template>
  <div class="flex flex-col gap-2">
    <div
      ref="el"
      dir="ltr"
      role="region"
      :aria-label="label"
      class="atl-map h-[360px] overflow-hidden rounded-control border border-edge bg-subtle"
      data-testid="map"
    />
    <div class="flex flex-wrap items-center justify-between gap-3">
      <ul class="flex flex-wrap gap-x-4 gap-y-1 type-caption text-fg-muted">
        <li
          v-for="shape in shapes.filter(drawable)"
          :key="shape.id"
          class="flex items-center gap-1.5"
        >
          <span
            class="inline-block size-3 rounded-sm"
            :class="shape.kind === 'line' ? 'h-0.5 w-4 rounded-none' : ''"
            :style="{ background: token(shape.tone) }"
            aria-hidden="true"
          />
          {{ shape.name }}
        </li>
      </ul>
      <button
        type="button"
        class="type-label-s text-fg underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        @click="fit"
      >
        {{ t('map.fit') }}
      </button>
    </div>
  </div>
</template>

<style>
.atl-map .atl-map-pin {
  display: flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  border: 2px solid white;
  border-radius: 9999px;
  color: white;
  font:
    600 11px/1 Inter,
    sans-serif;
  box-shadow: var(--shadow-dropdown);
}
.atl-map.leaflet-container {
  font-family: Inter, sans-serif;
  z-index: 0;
}
</style>
