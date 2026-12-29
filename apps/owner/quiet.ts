import { z } from 'zod'

// Before any schema is made: zod would otherwise try to compile code from text, which this page's
// rules forbid, and the browser would write that down as an attack.
z.config({ jitless: true })
