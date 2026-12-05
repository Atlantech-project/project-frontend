// Ordered map points for the master-data pages (FE-047, FE-048): a boundary is a GeoJSON
// Polygon of [longitude, latitude] positions; forms keep each point as text until it is sent.

export const text = (value) => (value == null ? '' : String(value))

// GeoJSON Polygon [[ [lon, lat], ..., first again ]] -> editable points, without the closing one.
export function boundaryPoints(polygon) {
  const ring = polygon?.coordinates?.[0] ?? []
  const open =
    ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]
      ? ring.slice(0, -1)
      : ring
  return open.map(([longitude, latitude]) => ({
    latitude: text(latitude),
    longitude: text(longitude),
  }))
}

// Points -> GeoJSON Polygon with a closed ring; no points clears the boundary (null).
export function boundaryPolygon(points) {
  if (!points.length) return null
  const ring = points.map((p) => [Number(p.longitude), Number(p.latitude)])
  return { type: 'Polygon', coordinates: [[...ring, ring[0]]] }
}

// Move one row of a list up (-1) or down (+1). Returns a new list.
export function moveRow(rows, index, step) {
  const to = index + step
  if (to < 0 || to >= rows.length) return rows
  const next = [...rows]
  ;[next[index], next[to]] = [next[to], next[index]]
  return next
}

const NUMBER = /^-?\d+(\.\d+)?$/
export const isNumber = (value) => NUMBER.test(String(value).trim())

// Checks one point's latitude and longitude into `errors` (values are i18n keys). Keys are the
// API's field paths: latitude, boundary.0.latitude, waypoints.2.longitude.
export function coordinateErrors(point, prefix, errors) {
  for (const [field, limit] of [
    ['latitude', 90],
    ['longitude', 180],
  ]) {
    const key = prefix ? `${prefix}.${field}` : field
    const value = String(point[field]).trim()
    if (!value) errors[key] = 'validation.required'
    else if (!isNumber(value)) errors[key] = 'validation.numeric'
    else if (Math.abs(Number(value)) > limit) errors[key] = `points.errors.${field}Range`
  }
}

// A boundary is empty (none) or at least 3 valid points.
export function boundaryErrors(points, errors, name = 'boundary') {
  if (points.length && points.length < 3) errors[name] = 'points.errors.boundaryPoints'
  points.forEach((point, i) => coordinateErrors(point, `${name}.${i}`, errors))
}
