import { describe, expect, it, vi } from 'vitest'

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    ctx: unknown
    env: unknown

    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx
      this.env = env
    }
  },
}))

import { createGatewayDO } from './create-gateway-do'

describe('createGatewayDO', () => {
  it('uses the requested name for the generated class', () => {
    expect(createGatewayDO([]).toDO('MyGateway').name).toBe('MyGateway')
  })

  it('keeps the default class name when no name is provided', () => {
    expect(createGatewayDO([]).toDO().name).toBe('DiscordGateway')
  })
})
