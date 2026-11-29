export const toError = (value: unknown): Error => {
  if (value instanceof Error) {
    return value
  }

  if (typeof value === 'string' && value.length > 0) {
    return new Error(value)
  }

  try {
    return new Error(JSON.stringify(value))
  } catch {
    return new Error('Unknown error')
  }
}
