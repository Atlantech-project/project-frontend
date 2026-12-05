// Status actions for a berth (P-28), shared by the list and the form. Activate runs at once;
// maintenance and deactivate ask first (BerthStatusDialog). `onSaved(record)` gets the updated
// berth; `onError(err)` turns a refusal into the text to show ('' when the page handles it).
import { ref } from 'vue'
import { berths } from './berths'

export function useBerthStatus({ onSaved, onError }) {
  const dialog = ref(false)
  const target = ref(null)
  const working = ref(null)
  const error = ref('')

  async function run(berth, action) {
    working.value = berth.id
    error.value = ''
    try {
      const record = await berths.setStatus(berth.id, action, berth.version)
      dialog.value = false
      onSaved(record)
    } catch (err) {
      error.value = onError(err) ?? ''
    } finally {
      working.value = null
    }
  }

  function ask(berth, action) {
    error.value = ''
    target.value = { berth, action }
    if (action === 'activate') return run(berth, action)
    dialog.value = true
  }

  const confirm = () => run(target.value.berth, target.value.action)

  return { dialog, target, working, error, ask, confirm }
}
