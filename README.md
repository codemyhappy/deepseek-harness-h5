# DeepSeek Harness

English | [中文](README.zh.md)

DeepSeek Harness (`dsh`) is an open-source agent harness developed by [DeepSeek AI](https://deepseek.com).

It is built on an **everything-is-a-plugin** architecture and powered by [Cordis](https://github.com/cordiverse/cordis), whose design is described in [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512).

Documentation: [https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/)

## About this fork

A personal fork of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) that keeps the Web UI comfortable on a phone (iOS) when the PC is driven remotely as a workstation.

- `master` mirrors upstream (`deepseek-ai/deepseek-harness`).
- `dev` (default branch) carries the mobile adaptations below on top of upstream.

### Mobile / iOS adaptations (on `dev`)

- **Swipe navigation**
  - Right-swipe dismisses the right sidebar and the session panel (overlay form only).
  - A right-swipe starting away from the left edge is ignored, so normal content scrolling is unaffected.
  - Left-edge right-swipe opens the collapsed left sidebar drawer; it yields while the right panel is open so one swipe never opens both.
- **iOS keyboard viewport repair** — after an input method dismisses the soft keyboard, WebKit can leave the page laid out at keyboard height (a blank band at the bottom), notably in an installed home-screen (standalone/PWA) app where the dismissal fires no blur event. The repair polls from focus-in, treats a restored visual viewport as the dismissal signal even when the editor keeps focus, and forces a first-frame repaint so the page grows back smoothly.
- **Anchor-positioning fallback** — old iOS Safari (<27) lacks CSS Anchor Positioning; portaled popups (menus, model select, context meter, stat dialog) fall back to JS geometry positioning so they stay on screen.
- **Safe-area & menu positioning** — iPhone safe-area insets and a JS positioning fallback for the model menu.
- **Composer keyboard behavior** — pressing composer toolbar buttons no longer pops the soft keyboard open.
- **Dev tooling** — an isolated dev service on port 10001 for verifying source changes without touching the production service.

## Developer preview

DeepSeek Harness is in _developer preview_ and iterating rapidly. **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

Review the [safety notice](SAFETY.md) before running the project.

## Run

### Run from `npm`

Install `Node.js`, then run:

```sh
npx @deepseek-ai/dsh web
```

The command starts the Web UI at `http://127.0.0.1:3080` by default and opens it in the default browser for a local launch. An SSH launch only prints the host URL because the SSH client or editor owns the local forwarded address. Pass `--no-open` to run the server without opening a browser. See [Web UI guide](docs/user/guide/index.md).

### Run from source

To run from a repository checkout:

```sh
git clone https://github.com/deepseek-ai/deepseek-harness.git
cd deepseek-harness
pnpm install
pnpm run build
pnpm dsh web
```

`pnpm run build` prepares the repository artifacts. `pnpm dsh web` uses those built artifacts without rebuilding.

## Community and support

- Submit feedback or bug reports through [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions).
- Add the [`dsh-plugin`](https://github.com/topics/dsh-plugin) topic to your plugin repository for discoverability.
- Join <a href="https://discord.gg/4MrtZUhpxg">DeepSeek Harness Discord community</a>.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Development

Start with the [development guide](docs/development.md) and [architecture documentation](docs/architecture.md).

`pnpm run dev:web` builds, serves, and rebuilds client bundles on source edits in one terminal, and `make help` lists the matching Make targets for Web and Desktop; the guide's application commands section owns the full table.

For agents, follow [AGENTS.md](AGENTS.md).

## Citation

```bibtex
@misc{deepseek-harness2026,
  title={DeepSeek Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## License

[MIT](LICENSE)

Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
