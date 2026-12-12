// One dialog form of P-49: local checks first, then the API call. A 409 version conflict opens
// the conflict dialog, a read-only licence shows the banner, a 422 goes on its fields (or on the
// form when it names none of them) and any other failure (e.g. errors.yard.slots_in_use) on the
// form.
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, toApiError } from '@/api/errors'

export function useYardForm({ initial, check, submit, fields, onSaved, conflict, readOnly }) {
  const i18n = useI18n()
  const { t, te } = i18n
  const open = ref(false)
  const target = ref(null)
  const form = reactive(initial(null))
  const errors = ref({})
  const formError = ref('')
  const saving = ref(false)
  const errorCount = computed(() => Object.keys(errors.value).length)

  function start(record = null) {
    target.value = record
    Object.assign(form, initial(record))
    errors.value = {}
    formError.value = ''
    open.value = true
  }

  async function save() {
    formError.value = ''
    const found = check ? check(form, target.value) : {}
    errors.value = Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
    if (errorCount.value) return
    saving.value = true
    try {
      const result = await submit(form, target.value)
      open.value = false
      await onSaved?.(result, target.value)
    } catch (err) {
      const problem = toApiError(err)
      if (problem.code === 'VERSION_CONFLICT') {
        open.value = false
        conflict.value = true
      } else if (problem.code === 'LICENSE_READ_ONLY') {
        open.value = false
        readOnly.value = true
      } else if (problem.isValidation) {
        const known = fields ?? Object.keys(form)
        const found = {}
        let other = ''
        for (const [path, list] of Object.entries(problem.fieldErrors ?? {})) {
          const key = list?.[0]
          const message = key && te(key) ? t(key) : t('validation.invalid')
          const field = path.split('.')[0]
          if (known.includes(field)) found[field] ??= message
          else other ||= message
        }
        errors.value = found
        if (!errorCount.value) formError.value = other || errorMessage(problem, i18n)
      } else formError.value = errorMessage(problem, i18n)
    } finally {
      saving.value = false
    }
  }

  return { open, target, form, errors, formError, saving, errorCount, start, save }
}
