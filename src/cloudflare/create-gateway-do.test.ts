import type { GatewayDispatchPayload } from 'discord-api-types/v10'
import { describe, expect, expectTypeOf, it, vi } from 'vite-plus/test'

import { createRest } from '../rest'
import { createGatewayDO } from './index'
import type { GatewayEnv } from './utils'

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

describe('createGatewayDO', () => {
  it('chains typed event handlers and dispatches to the matching handler', async () => {
    const messages: string[] = []
    const ready = vi.fn()
    const Gateway = createGatewayDO(['GUILD_MESSAGES', 'MESSAGE_CONTENT'], {
      discordEnv: env => ({ TOKEN: (env as GatewayEnv).DISCORD_TOKEN }),
    })
      .on('MESSAGE_CREATE', async c => {
        expectTypeOf(c.gateway.d.content).toEqualTypeOf<string>()
        if (c.gateway.d.author.bot) return
        await Promise.resolve()
        messages.push(c.gateway.d.content)
      })
      .on('READY', c => {
        expectTypeOf(c.gateway.d.session_id).toEqualTypeOf<string>()
        ready()
      })
      .toDO()

    const ctx = {
      storage: { sql: { exec: () => ({ toArray: () => [] }) } },
    } as unknown as DurableObjectState
    const env: GatewayEnv = { DISCORD_TOKEN: 'test-token' }
    const bot = new Gateway(ctx, env)
    const rest = createRest(env.DISCORD_TOKEN)
    const gateway = {
      op: 0,
      t: 'MESSAGE_CREATE',
      s: 1,
      d: { content: 'hello', author: { bot: false } },
    } as GatewayDispatchPayload
    await bot.on({ gateway, env, rest })
    expect(messages).toEqual(['hello'])
    expect(ready).not.toHaveBeenCalled()
    expect(bot.discordEnv(env)).toEqual({ TOKEN: 'test-token' })
    expect(bot.intents()).toBe((1 << 9) | (1 << 15))

    await bot.on({
      gateway: { ...gateway, d: { ...gateway.d, author: { bot: true } } } as GatewayDispatchPayload,
      env,
      rest,
    })
    expect(messages).toEqual(['hello'])

    const readyGateway = { op: 0, t: 'READY', s: 2, d: {} } as GatewayDispatchPayload
    await bot.on({ gateway: readyGateway, env, rest })
    expect(ready).toHaveBeenCalledOnce()
  })

  it('uses the last handler for an event and defaults to empty config', async () => {
    const first = vi.fn()
    const last = vi.fn()
    const Gateway = createGatewayDO([]).on('READY', first).on('READY', last).toDO()
    const ctx = {
      storage: { sql: { exec: () => ({ toArray: () => [] }) } },
    } as unknown as DurableObjectState
    const env: GatewayEnv = { DISCORD_TOKEN: 'test-token' }
    const bot = new Gateway(ctx, env)
    const rest = createRest(env.DISCORD_TOKEN)

    expect(bot.discordEnv(env)).toEqual({})
    expect(bot.intents()).toBe(0)
    await bot.on({ gateway: { op: 0, t: 'READY', s: 1, d: {} } as GatewayDispatchPayload, env, rest })

    expect(first).not.toHaveBeenCalled()
    expect(last).toHaveBeenCalledOnce()

    await bot.on({ gateway: { op: 0, t: 'RESUMED', s: 2, d: undefined } as GatewayDispatchPayload, env, rest })
    expect(last).toHaveBeenCalledOnce()
  })
})
