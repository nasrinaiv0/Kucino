export class StoreError extends Error {
  readonly status: number
  readonly code: string
  readonly revision?: number
  constructor(status: number, code: string, revision?: number) {
    super(code)
    this.name = 'StoreError'
    this.status = status
    this.code = code
    this.revision = revision
  }
}
