import { reactive } from 'vue'

// Short "done" messages in the corner (AtlToaster shows them). One list for the whole app,
// so a page can say "saved" and then navigate away without losing the message.
const AUTO_HIDE_MS = 4000

const state = reactive({ items: [] })
let nextId = 1
const timers = new Map()

function dismiss(id) {
  clearTimeout(timers.get(id))
  timers.delete(id)
  const index = state.items.findIndex((item) => item.id === id)
  if (index !== -1) state.items.splice(index, 1)
}

function show(message, { tone = 'success', title = '', timeout = AUTO_HIDE_MS } = {}) {
  const id = nextId++
  state.items.push({ id, tone, title, message })
  if (timeout > 0)
    timers.set(
      id,
      setTimeout(() => dismiss(id), timeout),
    )
  return id
}

function clear() {
  for (const item of [...state.items]) dismiss(item.id)
}

const api = {
  show,
  success: (message, options) => show(message, { ...options, tone: 'success' }),
  danger: (message, options) => show(message, { ...options, tone: 'danger' }),
  dismiss,
  clear,
}

export function useToast() {
  return api
}

/** The live list, for AtlToaster and for tests. */
export function toastItems() {
  return state.items
}
