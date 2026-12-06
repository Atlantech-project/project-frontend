import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { http } from '@/api/http'

// The port's terminals (a handful), for pickers and for showing a terminal by its code.
export async function listTerminals() {
  const { data } = await http.get('/terminals', { params: { per_page: 100 } })
  return data.data ?? []
}

export function useTerminalOptions({ enabled = true } = {}) {
  const query = useQuery({
    queryKey: ['terminals', 'options'],
    queryFn: listTerminals,
    staleTime: 5 * 60_000,
    enabled,
  })
  const options = computed(() => query.data.value ?? [])
  const byId = computed(() => new Map(options.value.map((terminal) => [terminal.id, terminal])))
  return { options, byId, isPending: query.isPending }
}
