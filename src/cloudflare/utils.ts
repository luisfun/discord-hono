// eslint-disable no-bitwise

import type {
  APIInteractionResponseCallbackData,
  APIMessage,
  GatewayDispatchEvents,
  GatewayDispatchPayload,
} from 'discord-api-types/v10'

import type { createRest } from '../rest'
import type { CustomCallbackData, FileData, Simplify, TypedResponse } from '../types'

export type GatewayEvent = `${GatewayDispatchEvents}`

export interface GatewayEnv {
  DISCORD_TOKEN: string
}

export type GatewayContext<
  T extends GatewayEvent = GatewayEvent,
  E extends GatewayEnv = GatewayEnv,
> = T extends 'MESSAGE_CREATE'
  ? {
      gateway: Extract<GatewayDispatchPayload, { t: T }>
      env: E
      rest: ReturnType<typeof createRest>
      res(
        data: Simplify<CustomCallbackData<APIInteractionResponseCallbackData>>,
        file?: FileData,
      ): Promise<TypedResponse<APIMessage | never>>
    }
  : {
      gateway: Extract<GatewayDispatchPayload, { t: T }>
      env: E
      rest: ReturnType<typeof createRest>
    }
/*
export interface GatewayContext<T extends GatewayEvent = GatewayEvent, E extends GatewayEnv = GatewayEnv> {
  gateway: Extract<GatewayDispatchPayload, { t: T }>
  env: E
  rest: ReturnType<typeof createRest>
}
  */

// https://docs.discord.com/developers/events/gateway#gateway-intents
const gatewayIntentData = {
  // oxlint-disable-next-line unicorn/prefer-math-trunc -- Bit flag at position 0.
  GUILDS: 1 << 0,
  GUILD_MEMBERS: 1 << 1,
  GUILD_MODERATION: 1 << 2,
  GUILD_EXPRESSIONS: 1 << 3,
  GUILD_INTEGRATIONS: 1 << 4,
  GUILD_WEBHOOKS: 1 << 5,
  GUILD_INVITES: 1 << 6,
  GUILD_VOICE_STATES: 1 << 7,
  GUILD_PRESENCES: 1 << 8,
  GUILD_MESSAGES: 1 << 9,
  GUILD_MESSAGE_REACTIONS: 1 << 10,
  GUILD_MESSAGE_TYPING: 1 << 11,
  DIRECT_MESSAGES: 1 << 12,
  DIRECT_MESSAGE_REACTIONS: 1 << 13,
  DIRECT_MESSAGE_TYPING: 1 << 14,
  MESSAGE_CONTENT: 1 << 15,
  GUILD_SCHEDULED_EVENTS: 1 << 16,
  AUTO_MODERATION_CONFIGURATION: 1 << 20,
  AUTO_MODERATION_EXECUTION: 1 << 21,
  GUILD_MESSAGE_POLLS: 1 << 24,
  DIRECT_MESSAGE_POLLS: 1 << 25,
} as const

export type GatewayIntent = keyof typeof gatewayIntentData

/**
 * @example
 * ```ts
 * const intents = gatewayIntents('GUILDS', 'GUILD_MESSAGES', 'MESSAGE_CONTENT')
 * ```
 */
export const gatewayIntents = (...intents: GatewayIntent[]): number => {
  let result = 0
  for (const f of intents) result |= gatewayIntentData[f]
  return result
}
