// BAPLIE files (FE-052 P-31): the uploaded stowage files with their parse state
// (port-api.yaml BaplieFile), the upload (multipart, CT-12) and the withdrawal.
import { http } from '@/api/http'
import { createResource } from '@/api/resource'
import { toApiError } from '@/api/errors'

export const baplieFiles = createResource('/baplie-files')

export const PAGE_SIZE = 25
export const EXTENSIONS = Object.freeze(['.edi', '.txt', '.baplie'])
export const MAX_BYTES = 10 * 1024 * 1024

export const FILE_STATUSES = Object.freeze(['STAGED', 'ACTIVE', 'REPLACED', 'WITHDRAWN'])
export const PARSE_STATUSES = Object.freeze(['PENDING', 'PARSED', 'FAILED', 'QUARANTINED'])
export const EMPTY_FILTERS = Object.freeze({ status: '', parse: '', request: '' })

// A file can be linked only to a request that is still open (the API's request_closed rule).
export const CLOSED_REQUEST_STATUSES = Object.freeze([
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'PLAN_CANCELLED',
])

// What is wrong with a chosen file before it is sent: 'type', 'size', 'empty' or null.
export function fileProblem(file) {
  if (!file) return 'empty'
  const name = file.name.toLowerCase()
  if (!EXTENSIONS.some((ext) => name.endsWith(ext))) return 'type'
  if (file.size === 0) return 'empty'
  if (file.size > MAX_BYTES) return 'size'
  return null
}

export function fileParams({ status, parse, request, page = 1 }) {
  const params = { page, per_page: PAGE_SIZE }
  if (status) params.status = status
  if (parse) params.parse_status = parse
  if (/^\d+$/.test(String(request ?? '').trim())) params.berthing_request_id = Number(request)
  return params
}

export const isFiltered = (filters) =>
  Object.keys(EMPTY_FILTERS).some((key) => String(filters[key] ?? '').trim() !== '')

// Without a request, the server takes it from the file header (P3-H2).
export async function uploadBaplie(file, requestId) {
  const body = new FormData()
  body.append('file', file, file.name)
  if (requestId) body.append('berthing_request_id', String(requestId))
  const { data } = await http.post('/baplie-files', body)
  return data
}

export async function withdrawBaplie(id, version) {
  const { data } = await http.post(`/baplie-files/${encodeURIComponent(id)}/withdraw`, { version })
  return data
}

export async function baplieIssues(id) {
  const { data } = await http.get(`/baplie-files/${encodeURIComponent(id)}/issues`, {
    params: { per_page: 100 },
  })
  return { items: data.data ?? [], total: data.meta?.total ?? data.data?.length ?? 0 }
}

// The 409s of the upload and the withdrawal carry the reason only as English text in
// `detail`. It is matched against our English texts so the Arabic page can say it too.
export function conflictKey(error, englishMessages) {
  const detail = toApiError(error).detail
  const known = englishMessages?.errors?.baplie_files ?? {}
  const key = Object.keys(known).find((k) => known[k] === detail)
  return key ? `errors.baplie_files.${key}` : null
}
