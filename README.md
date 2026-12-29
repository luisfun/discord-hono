# 🔥 Discord Hono [![npm v](https://img.shields.io/npm/v/discord-hono)](https://www.npmjs.com/package/discord-hono) [![Bundle Size](https://img.shields.io/bundlephobia/minzip/discord-hono?label=minzip)](https://bundlephobia.com/package/discord-hono) [![Discord](https://img.shields.io/discord/1331893810501914694?label=Discord)](https://discord.gg/KFAgHFwBsr)

**Easily build HTTP-based Discord bots on Cloudflare Workers — so you can focus on what matters.**

[👉 Documentation](https://discord-hono.luis.fun) │ [💥 Breaking Changes](https://discord-hono.luis.fun/migration-guides/v0/)

This project is influenced by [Hono](https://github.com/honojs/hono).  
Thank you for [Yusuke Wada](https://github.com/yusukebe) and Hono contributors!

## Features

- **Intuitive API** - Influenced by Hono, offering a familiar and easy-to-use interface
- **Lightweight** - Zero runtime JS dependencies, optimized for performance
- **Type-Safe** - Native support for TypeScript

## Install

```shell
npm i discord-hono
npm i -D discord-api-types
# npm i -D tsx @types/node # Node/TS environment
```

## Example Code

index.ts

```ts
import { DiscordHono } from 'discord-hono'

const app = new DiscordHono().command('hello', c => c.res('Hello, World!'))

export default app
```

register.ts

```ts
import { makeSlashCommand, register } from 'discord-hono'

const commands = [makeSlashCommand('hello', 'Hello, World!')]

register(
  commands,
  process.env.DISCORD_APPLICATION_ID,
  process.env.DISCORD_TOKEN,
  //process.env.DISCORD_TEST_GUILD_ID,
)
```

## Health

[![CodeQL](https://github.com/luisfun/discord-hono/actions/workflows/github-code-scanning/codeql/badge.svg)](https://github.com/luisfun/discord-hono/actions/workflows/github-code-scanning/codeql) [![Codecov](https://codecov.io/github/luisfun/discord-hono/graph/badge.svg)](https://codecov.io/github/luisfun/discord-hono) [![OpenSSF](https://api.scorecard.dev/projects/github.com/luisfun/discord-hono/badge)](https://scorecard.dev/viewer/?uri=github.com/luisfun/discord-hono)

## Links

- [Examples Repository](https://github.com/luisfun/discord-hono-examples)
- [Documentation Repository](https://github.com/luisfun/discord-hono-docs)
- [DeepWiki](https://deepwiki.com/luisfun/discord-hono)

## References

- [Hono](https://github.com/honojs/hono) - [MIT License](https://github.com/honojs/hono/blob/main/LICENSE)
- [Discord App](https://github.com/discord/cloudflare-sample-app) - [MIT License](https://github.com/discord/cloudflare-sample-app/blob/main/LICENSE)
- [Verify for Workers](https://gist.github.com/devsnek/77275f6e3f810a9545440931ed314dc1)
- [Discord Gateway for Cloudflare](https://zenn.dev/chikina/articles/079141c0303df9)
