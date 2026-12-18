import en from './en.json'

export function getLocaleKey(path: string): string {
  let value: unknown = en
  for (const key of path.split('.')) {
    value = value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined
  }
  return typeof value === 'string' ? value : path
}
