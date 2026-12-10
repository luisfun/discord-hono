import type { DiscordEnv } from '../types'
import { GatewayDO } from './durable-object'
import { type GatewayContext, type GatewayEnv, type GatewayEvent, type GatewayIntent, gatewayIntents } from './utils'

type GatewayEventHandler<T extends GatewayEvent = GatewayEvent> = (c: GatewayContext<T>) => Promise<void> | void

interface GatewayDOBuilder {
  /**
   * Register a handler for a Gateway dispatch event.
   * @param t The type of the gateway dispatch event to handle
   * @param handler The function to handle the specified event type
   */
  on<T extends GatewayEvent>(t: T, handler: GatewayEventHandler<T>): GatewayDOBuilder
  /**
   * Create a Gateway Durable Object class with the given constructor name.
   * Export the returned class under the same name in the Worker module.
   */
  toDO(name?: string): new (ctx: DurableObjectState, env: GatewayEnv) => GatewayDO
}

/**
 * @beta
 * Create a Gateway Durable Object with the specified intents.
 * @example
 * ```ts
 * export const DiscordGateway = createGatewayDO(
 *   ['GUILDS', 'GUILD_MESSAGES', 'MESSAGE_CONTENT'],
 * ).on('MESSAGE_CREATE', async (c) => {
 *   if (c.gateway.d.author.bot) return // Avoid reactions to self and BOTs
 *   console.log(c.gateway.d.content)
 * }).toDO()
 * ```
 */
export const createGatewayDO = (
  intents: GatewayIntent[],
  // oxlint-disable-next-line typescript/method-signature-style
  options?: { discordEnv?: (env: GatewayEnv) => DiscordEnv },
): GatewayDOBuilder => {
  const map = new Map<GatewayEvent, GatewayEventHandler<any>>()

  return {
    on<T extends GatewayEvent>(t: T, handler: GatewayEventHandler<T>) {
      map.set(t, handler)
      return this
    },
    toDO(): new (ctx: DurableObjectState, env: GatewayEnv) => GatewayDO {
      return class extends GatewayDO {
        // oxlint-disable-next-line class-methods-use-this -- GatewayDO requires an instance method.
        override discordEnv(env: GatewayEnv) {
          return options?.discordEnv?.(env) ?? {}
        }
        // oxlint-disable-next-line class-methods-use-this -- GatewayDO requires an instance method.
        intents() {
          return gatewayIntents(...intents)
        }
        // oxlint-disable-next-line class-methods-use-this -- GatewayDO requires an instance method.
        async on(c: GatewayContext) {
          await map.get(c.gateway.t)?.(c)
        }
      }
    },
  }
}
