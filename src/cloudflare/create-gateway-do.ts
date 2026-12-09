import type { GatewayDispatchEvents, GatewayDispatchPayload } from 'discord-api-types/v10'

import { type createRest } from '../rest'
import { GatewayDO, type GatewayEnv } from './durable-object'

//type GatewayEventHandler = (c: GatewayContext) => Promise<void> | void
interface GatewayContext<T extends GatewayDispatchEvents = GatewayDispatchEvents, E extends GatewayEnv = GatewayEnv> {
  gateway: Extract<GatewayDispatchPayload, { t: T }>
  env: E
  rest: ReturnType<typeof createRest>
}

interface GatewayEventHandler<T extends GatewayDispatchEvents = GatewayDispatchEvents> {
  (c: GatewayContext<T>): Promise<void> | void
}

/**
 * @beta
 * Create a Gateway Durable Object with the specified intents.
 */
export const createGatewayDO = (_intents: string[]) => {
  const map = new Map<GatewayDispatchEvents, GatewayEventHandler<any>>()

  return {
    /**
     * @param t The type of the gateway dispatch event to handle
     * @param handler The function to handle the specified event type
     * @example
     * ```ts
     * export createGatewayDO([]).on('MESSAGE_CREATE', async (c) => {
     *   if (c.gateway.d.author.bot) return
     *   // handle the message create event
     *   console.log(c.gateway.d.content)
     * })
     * ```
     */
    on<T extends GatewayDispatchEvents>(t: T, handler: GatewayEventHandler<T>) {
      map.set(t, handler)
    },
    /**
     * Create a Gateway Durable Object class with the given constructor name.
     * Export the returned class under the same name in the Worker module.
     */
    toDO(name = 'DiscordGateway'): new (ctx: DurableObjectState, env: GatewayEnv) => GatewayDO {
      const DiscordGateway = class extends GatewayDO {
        // oxlint-disable-next-line class-methods-use-this -- GatewayDO requires an instance method.
        async on(c: GatewayContext) {
          await map.get(c.gateway.t)?.(c)
        }
      }
      Object.defineProperty(DiscordGateway, 'name', { value: name })
      return DiscordGateway
    },
  }
}
