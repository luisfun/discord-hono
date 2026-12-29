import { describe, expect, it } from 'vite-plus/test'

import { gatewayIntents } from './utils'

describe('gatewayIntents', () => {
  it('combines intent flags, including flags above the signed 16-bit range', () => {
    expect(gatewayIntents('GUILDS', 'GUILD_MESSAGES', 'MESSAGE_CONTENT', 'DIRECT_MESSAGE_POLLS')).toBe(
      1 + 2 ** 9 + 2 ** 15 + 2 ** 25,
    )
  })

  it('returns zero for no intents and does not change for repeated intents', () => {
    expect(gatewayIntents()).toBe(0)
    expect(gatewayIntents('GUILD_MESSAGES', 'GUILD_MESSAGES')).toBe(1 << 9)
  })
})
