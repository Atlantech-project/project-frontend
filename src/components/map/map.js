// Shapes for the view-only map (AtlMap): boundaries are closed areas, channels are lines through
// numbered waypoints. Points come from the forms as text, so the map draws only the valid ones
// and redraws as the user types.
import { isNumber } from '@/components/points/points'

// Tile servers. Set them in .env (VITE_MAP_TILE_URL, VITE_MAP_SEAMARK_URL) to use a port's own
// map server; an empty value turns that layer off.
const env = import.meta.env ?? {}
const setting = (value, fallback) => (value === undefined ? fallback : value)
export const TILE_URL = setting(
  env.VITE_MAP_TILE_URL,
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
)
export const SEAMARK_URL = setting(
  env.VITE_MAP_SEAMARK_URL,
  'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
)
export const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' +
  ' · Sea marks &copy; <a href="https://www.openseamap.org">OpenSeaMap</a>'

// One point as [lat, lon], or null when it isn't a valid coordinate yet.
export function latLng(point) {
  if (!point) return null
  const lat = String(point.latitude ?? '').trim()
  const lon = String(point.longitude ?? '').trim()
  if (!isNumber(lat) || !isNumber(lon)) return null
  const [a, b] = [Number(lat), Number(lon)]
  return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null
}

// The valid points of a shape, each with its 1-based place in the list (a waypoint keeps its
// number even when an earlier one is still being typed).
export function validPoints(points = []) {
  return points
    .map((point, i) => ({ at: latLng(point), number: i + 1, label: point.label ?? '' }))
    .filter((p) => p.at)
}

// A shape is drawn once it has enough points: 3 for an area, 2 for a line, 1 for a marker.
export function drawable(shape) {
  const n = validPoints(shape.points).length
  if (shape.kind === 'line') return n >= 2
  if (shape.kind === 'marker') return n >= 1
  return n >= 3
}

// [[south, west], [north, east]] around every valid point, or null when there are none.
export function boundsOf(shapes) {
  const all = shapes.flatMap((s) => validPoints(s.points).map((p) => p.at))
  if (!all.length) return null
  const lats = all.map(([lat]) => lat)
  const lons = all.map(([, lon]) => lon)
  return [
    [Math.min(...lats), Math.min(...lons)],
    [Math.max(...lats), Math.max(...lons)],
  ]
}
