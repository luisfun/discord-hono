import type { GatewayDispatchEvents } from 'discord-api-types/v10'

import { type GatewayContext, GatewayDO, type GatewayEnv } from './durable-object'

type GatewayEventHandler = (c: GatewayContext) => Promise<void> | void

export const createGatewayDO = (_intents: string[]) => {
  const map = new Map<GatewayDispatchEvents, GatewayEventHandler>()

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
    on(t: GatewayDispatchEvents, handler: GatewayEventHandler) {
      map.set(t, handler)
    },
    /**
     * Create a Gateway Durable Object class with the given constructor name.
     * Export the returned class under the same name in the Worker module.
     */
    toDO(name = 'DiscordGateway') {
      const DiscordGateway = class extends GatewayDO {
        async on(c: GatewayContext) {
          await map.get(c.gateway.t)?.(c)
        }
      }
      Object.defineProperty(DiscordGateway, 'name', { value: name })
      return DiscordGateway
    },
  }
}
