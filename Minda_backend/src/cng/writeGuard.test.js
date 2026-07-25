import test from 'node:test'
import assert from 'node:assert/strict'

import { isCngWriteEnabled, getCngWriteDisabledMessage } from './writeGuard.js'

test('CNG writes are disabled by default', () => {
  assert.equal(isCngWriteEnabled(), false)
  assert.match(
    getCngWriteDisabledMessage(),
    /No pipes, machines, or telemetry records will be created/,
  )
})
