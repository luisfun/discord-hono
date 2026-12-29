import type { DiscordEnv } from '../types'
import { GatewayDO } from './durable-object'
import { type GatewayContext, type GatewayEvent, type GatewayIntent, gatewayIntents } from './utils'

type GatewayEventHandler<T extends GatewayEvent = GatewayEvent, E = Cloudflare.Env> = (
  c: GatewayContext<T, E>,
) => Promise<void> | void

interface GatewayDOBuilder<E = Cloudflare.Env> {
  /**
   * Register a handler for a Gateway dispatch event.
   * @param t The type of the gateway dispatch event to handle
   * @param handler The function to handle the specified event type
   */
  on<T extends GatewayEvent>(t: T, handler: GatewayEventHandler<T, E>): GatewayDOBuilder<E>
  /**
   * Create a Gateway Durable Object class with the given constructor name.
   * Export the returned class under the same name in the Worker module.
   */
  toDO(): new (ctx: DurableObjectState, env: E) => GatewayDO<E>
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
export const createGatewayDO = <E = Cloudflare.Env>(
  intents: GatewayIntent[],
  // oxlint-disable-next-line typescript/method-signature-style
  options?: { discordEnv?: (env: E) => DiscordEnv },
): GatewayDOBuilder<E> => {
  const map = new Map<GatewayEvent, GatewayEventHandler<any, E>>()

  return {
    on<T extends GatewayEvent>(t: T, handler: GatewayEventHandler<T, E>) {
      map.set(t, handler)
      return this
    },
    toDO(): new (ctx: DurableObjectState, env: E) => GatewayDO<E> {
      return class extends GatewayDO<E> {
        // oxlint-disable-next-line class-methods-use-this -- GatewayDO requires an instance method.
        override discordEnv(env: E) {
          return options?.discordEnv?.(env) ?? {}
        }
        // oxlint-disable-next-line class-methods-use-this -- GatewayDO requires an instance method.
        intents() {
          return gatewayIntents(...intents)
        }
        // oxlint-disable-next-line class-methods-use-this -- GatewayDO requires an instance method.
        async on(c: GatewayContext<any, E>) {
          await map.get(c.gateway.t)?.(c)
        }
      }
    },
  }
}
