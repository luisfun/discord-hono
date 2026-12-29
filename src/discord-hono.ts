import type {
  APIInteraction,
  APIInteractionResponsePong,
  RESTPostAPIApplicationCommandsJSONBody,
} from 'discord-api-types/v10'

import { Context } from './context'
import type {
  AutocompleteHandler,
  CommandHandler,
  ComponentHandler,
  CronContext,
  CronEvent,
  CronHandler,
  DiscordEnv,
  Env,
  ExecutionContext,
  FetchOption,
  InitOptions,
  InteractionComponent,
  ModalHandler,
  Verify,
} from './types'
import { CUSTOM_ID_SEPARATOR, consoleWarn, newError } from './utils'
import { verify } from './verify'

interface DiscordEnvBindings {
  DISCORD_TOKEN?: string
  DISCORD_PUBLIC_KEY?: string
  DISCORD_APPLICATION_ID?: string
}

type HandlerNumber = 0 | 2 | 3 | 4 | 5
// oxfmt-ignore
type AnyHandler<E extends Env, N extends HandlerNumber> =
  N extends 0 ? CronHandler<E> :
  N extends 2 ? CommandHandler<E, any> :
  N extends 3 ? ComponentHandler<E, any> :
  N extends 4 ? AutocompleteHandler<E> :
  N extends 5 ? ModalHandler<E> :
  never

const statusResponse = (status: number) => new Response(null, { status })

export class DiscordHono<E extends Env = Env> {
  #verify: Verify
  #discord: (env: DiscordEnvBindings | undefined) => DiscordEnv
  #maxBodySize: number
  #map = new Map<string, AnyHandler<E, HandlerNumber>>()
  #set<N extends HandlerNumber>(num: N, key: string, value: AnyHandler<E, N>): this {
    const mapKey = `${num}:${key}`
    if (this.#map.has(mapKey)) consoleWarn('DiscordHono', `Multiple handlers: ${mapKey}`)
    this.#map.set(mapKey, value)
    return this
  }
  #get<N extends HandlerNumber>(num: N, key: string): AnyHandler<E, N> {
    const handler = this.#map.get(`${num}:${key}`) ?? this.#map.get(`${num}:`)
    if (handler) return handler as AnyHandler<E, N>
    // The absence of a handler is often caused by a developer's registration mistake, so return 500 instead of 404.
    throw newError('DiscordHono', 'handler')
  }
  /**
   * [Documentation](https://discord-hono.luis.fun/interactions/discord-hono/)
   * @param options
   */
  constructor(options?: InitOptions<E>) {
    this.#verify = options?.verify ?? (verify as Verify)
    this.#discord = (env: DiscordEnvBindings | undefined): DiscordEnv => {
      const discordEnv =
        typeof options?.discordEnv === 'function'
          ? options.discordEnv(env as E['Bindings'])
          : (options?.discordEnv ?? {})
      return {
        APPLICATION_ID: env?.DISCORD_APPLICATION_ID,
        TOKEN: env?.DISCORD_TOKEN,
        PUBLIC_KEY: env?.DISCORD_PUBLIC_KEY,
        ...discordEnv,
      }
    }
    this.#maxBodySize = options?.maxBodySize ?? 1024 * 1024 // 1MB
  }

  /**
   * @param command Match the first argument of `makeXxxCommand`
   * @param handler
   * @returns
   */
  command<T extends RESTPostAPIApplicationCommandsJSONBody>(command: string, handler: CommandHandler<E, T>): this {
    return this.#set(2, command, handler)
  }
  /**
   * @param component_id Match the first argument of `makeButton` or `makeXxxSelect`
   * @param handler
   * @returns
   */
  component<T extends InteractionComponent>(component_id: string, handler: ComponentHandler<E, T>): this {
    return this.#set(3, component_id, handler)
  }
  /**
   * @param command Match the first argument of `makeXxxCommand`
   * @param autocomplete
   * @param handler
   * @returns
   */
  autocomplete<T extends RESTPostAPIApplicationCommandsJSONBody>(
    command: string,
    autocomplete: AutocompleteHandler<E>,
    handler?: CommandHandler<E, T>,
  ): this {
    return (handler ? this.#set(2, command, handler) : this).#set(4, command, autocomplete)
  }
  /**
   * @param modal_id Match the first argument of `makeModal`
   * @param handler
   * @returns
   */
  modal(modal_id: string, handler: ModalHandler<E>): this {
    return this.#set(5, modal_id, handler)
  }
  /**
   * @param cron Match the crons in the toml file
   * @param handler
   * @returns
   */
  cron(cron: string, handler: CronHandler<E>): this {
    return this.#set(0, cron, handler)
  }

  // Define as an arrow function to prevent incorrect `this` binding when the method is used as a callback.
  // Avoid `.bind()` to reduce code size.
  // Mainly to minimize boilerplate when mounting via honoApp.
  /**
   * @param request
   * @param env
   * @param executionCtx
   * @returns
   */
  fetch = async (
    request: Request,
    env?: E['Bindings'],
    executionCtx?: ExecutionContext,
    option?: FetchOption,
  ): Promise<Response> => {
    switch (request.method) {
      case 'GET':
        return new Response('Operational🔥')
      case 'POST': {
        // validate
        const signature = request.headers.get('x-signature-ed25519')
        const timestamp = request.headers.get('x-signature-timestamp')
        if (!request.body || !signature || !timestamp) return statusResponse(401)
        const discord = this.#discord(env)
        if (!discord.PUBLIC_KEY) throw newError('DiscordHono', 'DISCORD_PUBLIC_KEY')

        // body size check
        const maxBodySize = this.#maxBodySize
        const length = request.headers.get('content-length')
        if (
          length !== null &&
          !request.headers.has('transfer-encoding') &&
          /^\d+$/.test(length) &&
          Number(length) > maxBodySize
        )
          return statusResponse(413)

        const error413 = new Error('413')
        let size = 0
        const stream = request.body.pipeThrough(
          new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
              size += chunk.byteLength
              if (size > maxBodySize) {
                controller.error(error413)
                return
              }
              controller.enqueue(chunk)
            },
          }),
        )

        let body = ''
        try {
          body = await new Response(stream).text()
        } catch (error) {
          if (error === error413) return statusResponse(413)
          throw error
        }

        // verify
        if (!(await this.#verify(body, signature, timestamp, discord.PUBLIC_KEY))) return statusResponse(401)

        // parse
        const interaction: APIInteraction = JSON.parse(body)
        const key = (() => {
          switch (interaction.type) {
            case 2:
            case 4:
              return interaction.data.name
            case 3:
            case 5: {
              const id = interaction.data.custom_id
              const custom_id = id.split(CUSTOM_ID_SEPARATOR)[0] ?? ''
              interaction.data.custom_id = custom_id
              // @ts-expect-error: Add library-specific value
              interaction.data.custom_value = id.slice(custom_id.length + 1)
              return custom_id
            }
          }
          return ''
        })()

        // handle
        switch (interaction.type) {
          case 1:
            return Response.json({ type: 1 } satisfies APIInteractionResponsePong)
          case 2:
          case 3:
          case 4:
          case 5:
            return await this.#get(
              interaction.type,
              key,
              // @ts-expect-error ts(2345) -- ignore due to complex type inference
            )(new Context(env, executionCtx, discord, key, interaction, option))
        }
        return Response.json({ error: 'Unknown Type' }, { status: 400 })
      }
    }
    return statusResponse(404)
  }

  // Define as an arrow function like `fetch` to preserve the `this` binding.
  /**
   * Method triggered by cloudflare workers' crons
   * @param event
   * @param env
   * @param executionCtx
   */
  scheduled = async (event: CronEvent, env: E['Bindings'], executionCtx?: ExecutionContext): Promise<void> => {
    const handler = this.#get(0, event.cron)
    const c = new Context(env, executionCtx, this.#discord(env), event.cron, event) as CronContext
    if (executionCtx?.waitUntil) executionCtx.waitUntil(handler(c))
    else await handler(c)
  }
}
