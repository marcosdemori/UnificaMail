export { host, transport, os, isMac, mockSeed } from './host/env'

import { transport as backend } from './host/env'

/**
 * True when a browser talks to `unificamail-server`: every production browser build,
 * and during `vite dev` only when `VITE_UNIFICAMAIL_BACKEND=http` is set.
 */
export const webBackend = backend === 'http'

/**
 * The mock backend in a development build. A plain browser in dev gets it
 * unless `VITE_UNIFICAMAIL_BACKEND=http` is set; the desktop dev app gets it only when
 * `VITE_UNIFICAMAIL_SEED` is set. Production builds never enable `mockBackend`.
 */
export const mockBackend = backend === 'mock'
