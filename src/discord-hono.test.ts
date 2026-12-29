import { Hono } from 'hono'
import { mount } from 'hono/mount'
import { describe, expect, it, vi } from 'vite-plus/test'

import { Context } from './context'
import { DiscordHono } from './discord-hono'
import { honoMountOptions } from './helpers/hono-mount-options'

const requestHeaders = {
  'x-signature-ed25519': 'signature',
  'x-signature-timestamp': 'timestamp',
}
const postRequest = (json: object): Request =>
  new Request('https://example.com', { method: 'POST', body: JSON.stringify(json), headers: requestHeaders })

describe('DiscordHono', () => {
  const env = { DISCORD_PUBLIC_KEY: 'test_public_key' }

  it('should warn when registering multiple handlers with the same key', () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined)
    const multiHandlersApp = new DiscordHono()
    multiHandlersApp.command('test', vi.fn())
    multiHandlersApp.command('test', vi.fn())
    expect(warn).toHaveBeenCalledWith('discord-hono(DiscordHono): Multiple handlers: 2:test')
    warn.mockRestore()
  })

  it('should register handlers', () => {
    const app = new DiscordHono()
    const commandHandler = vi.fn()
    const componentHandler = vi.fn()
    const autocompleteHandler = vi.fn()
    const modalHandler = vi.fn()
    const cronHandler = vi.fn()
    app.command('test', commandHandler)
    app.component('test', componentHandler)
    app.autocomplete('test', autocompleteHandler)
    app.autocomplete('autocomplete-with-command', autocompleteHandler, commandHandler)
    app.modal('test', modalHandler)
    app.cron('0 0 * * *', cronHandler)
    expect(commandHandler).not.toHaveBeenCalled()
    expect(componentHandler).not.toHaveBeenCalled()
    expect(autocompleteHandler).not.toHaveBeenCalled()
    expect(modalHandler).not.toHaveBeenCalled()
    expect(cronHandler).not.toHaveBeenCalled()
  })

  describe('fetch', () => {
    const app = new DiscordHono()
    it('should return text for GET requests', async () => {
      const req = new Request('https://example.com', { method: 'GET' })
      const res = await app.fetch(req)
      expect(await res.text()).toBe('Operational🔥')
    })

    it('should return 4xx for bad requests', async () => {
      const req404 = new Request('https://example.com', { method: 'bad' })
      const res404 = await app.fetch(req404)
      expect(res404.status).toBe(404)
      const req401 = postRequest({})
      const res401 = await new DiscordHono({ verify: vi.fn().mockResolvedValue(false) }).fetch(req401, env)
      expect(res401.status).toBe(401)
      const req400 = postRequest({ type: -1 })
      const res400 = await new DiscordHono({ verify: vi.fn().mockResolvedValue(true) }).fetch(req400, env)
      expect(res400.status).toBe(400)
    })

    it("should throw an error if DISCORD_PUBLIC_KEY isn't set", async () => {
      const req = postRequest({})
      await expect(app.fetch(req)).rejects.toThrow()
    })

    it('should return 413 for an oversized body without verifying it', async () => {
      const verify = vi.fn().mockResolvedValue(true)

      // A body whose Content-Length exceeds the limit is refused up front.
      const declared = new Request('https://example.com', {
        method: 'POST',
        body: 'x'.repeat(4096),
        headers: { ...requestHeaders, 'content-length': '4096' },
      })
      const resDeclared = await new DiscordHono({ verify, maxBodySize: 1024 }).fetch(declared, env)
      expect(resDeclared.status).toBe(413)

      // A streamed body carries no Content-Length and is cut off by the running byte count.
      const streamed = new Request('https://example.com', {
        method: 'POST',
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('y'.repeat(4096)))
            controller.close()
          },
        }),
        headers: requestHeaders,
        // @ts-expect-error: duplex is required by the runtime when streaming a request body
        duplex: 'half',
      })
      const resStreamed = await new DiscordHono({ verify, maxBodySize: 1024 }).fetch(streamed, env)
      expect(resStreamed.status).toBe(413)

      // The signature is never checked when the body is rejected for size.
      expect(verify).not.toHaveBeenCalled()
    })

    it('should accept a body within the configured limit', async () => {
      const req = postRequest({ type: 1 })
      const res = await new DiscordHono({ verify: vi.fn().mockResolvedValue(true), maxBodySize: 1024 }).fetch(req, env)
      expect(res.status).toBe(200)
    })

    describe('Correct POST', () => {
      const verifiedApp = new DiscordHono({ verify: vi.fn().mockResolvedValue(true) })

      it('should handle ping interaction correctly', async () => {
        const req = postRequest({ type: 1 })
        const res = await verifiedApp.fetch(req, env)
        expect(await res.json()).toEqual({ type: 1 })
      })

      it('should handle command interaction correctly', async () => {
        const req = postRequest({ type: 2, data: { name: 'test' } })
        verifiedApp.command('test', c => c.res('command'))
        const res = await verifiedApp.fetch(req, env)
        expect(await res.json()).toEqual({ type: 4, data: { content: 'command' } })
      })

      it('should handle component interaction correctly', async () => {
        const req = postRequest({ type: 3, data: { custom_id: 'test' } })
        verifiedApp.component('test', c => c.update().res('component'))
        const res = await verifiedApp.fetch(req, env)
        expect(await res.json()).toEqual({ type: 7, data: { content: 'component' } })
      })
    })
  })

  describe('scheduled', () => {
    it('should call the registered cron handler', async () => {
      const handler = vi.fn()
      const scheduledApp = new DiscordHono().cron('0 0 * * *', handler)
      const event = { cron: '0 0 * * *', type: '', scheduledTime: 0 }
      await scheduledApp.scheduled(event, {})
      expect(handler).toHaveBeenCalledWith(expect.any(Context))
    })
  })
})

describe('HandlerMap', () => {
  it('should call the registered cron default handler', async () => {
    const handler = vi.fn()
    const app = new DiscordHono().cron('', handler)
    const event = { cron: '0 0 * * *', type: '', scheduledTime: 0 }
    await app.scheduled(event, {})
    expect(handler).toHaveBeenCalledWith(expect.any(Context))
  })

  it('should throw error', async () => {
    const handler = vi.fn()
    const app = new DiscordHono().cron('0 0 * * *', handler)
    const event = { cron: '0 * * * *', type: '', scheduledTime: 0 }
    await expect(app.scheduled(event, {})).rejects.toThrow()
  })
})

describe('hono integration', () => {
  it('should work with hono', async () => {
    interface Env {
      Variables: {
        message: string
      }
    }
    const discord = new DiscordHono<Env>({ discordEnv: () => ({ PUBLIC_KEY: 'test' }), verify: () => true })
    discord.command('ping', c => c.res(c.get('message')))
    const hono = new Hono<Env>()
    hono.get('/', c => c.text('I like apples'))
    hono.use('/interactions', async (c, next) => {
      c.set('message', 'test')
      await next()
    })
    hono.all('/interactions', mount(discord.fetch, honoMountOptions))
    const req = new Request('http://localhost/interactions', {
      method: 'POST',
      body: JSON.stringify({ type: 2, data: { name: 'ping' } }),
      headers: requestHeaders,
    })
    const res = await hono.request(req)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ type: 4, data: { content: 'test' } })
  })
})
