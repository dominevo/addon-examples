import { BaseDevice, type DeviceContext, type DeviceFeature, DeviceType } from '@dominevo/types'
import { z } from 'zod'

export const EXAMPLE_SYSTEM = 'example-cloud'

/** What both device kinds persist. `integrationId` is the owning account, always present. */
export const exampleDeviceSchema = z.object({
  integrationId: z.string().min(1).describe('Owning integration'),
  remoteId: z.string().min(1).describe('The id the cloud knows this device by'),
  system: z.literal(EXAMPLE_SYSTEM).optional(),
})
export type ExampleDeviceConfig = z.infer<typeof exampleDeviceSchema>

/**
 * The cloud bridge, as a {@link DeviceType.Gateway}. It is a SIBLING of the sensors, never their
 * parent: both are top-level devices of the same integration.
 */
export class ExampleGatewayDevice extends BaseDevice<typeof exampleDeviceSchema> {
  readonly features: readonly DeviceFeature[] = []

  constructor(ctx: DeviceContext) {
    super(ctx, exampleDeviceSchema, { type: DeviceType.Gateway })
  }
}

export class ExampleSensorDevice extends BaseDevice<typeof exampleDeviceSchema> {
  readonly features: readonly DeviceFeature[] = []

  constructor(ctx: DeviceContext) {
    super(ctx, exampleDeviceSchema, { type: DeviceType.Sensor })
  }
}
