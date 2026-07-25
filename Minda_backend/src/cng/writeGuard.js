const WRITE_ENABLED = true

export const isCngWriteEnabled = () => WRITE_ENABLED

export const getCngWriteDisabledMessage = () =>
  'No pipes, machines, or telemetry records will be created. Existing data remains unchanged.'
