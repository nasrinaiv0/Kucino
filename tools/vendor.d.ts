declare module 'gltf-validator' {
  export function validateBytes(
    data: Uint8Array,
    options: { maxIssues: number; format: string },
  ): Promise<{
    issues: {
      numErrors: number
      numWarnings: number
      truncated: boolean
      messages: { code: string; message: string; severity: number }[]
    }
  }>
}
declare module 'gltfpack' {
  export function pack(
    args: string[],
    io: { read(path: string): Uint8Array; write(path: string, bytes: Uint8Array): void },
  ): Promise<string>
}
