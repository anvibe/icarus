# Icarus

[![The opening screen: a winged marble Icarus above the title in gold](docs/hero.webp)](https://anvibe.github.io/icarus/)

## ▶ [See it live: anvibe.github.io/icarus](https://anvibe.github.io/icarus/)

*The beauty of falling, after Ovid.*

A scroll-driven story in six chapters, told with a 3D marble sculpture whose wax wings melt as you fall. Built with [three.js](https://threejs.org/) and [Vite](https://vite.dev/), with no UI framework.

Made by [Fausto Melchiorre](https://faustomelchiorre.com/).

## How it was made

| Part | Made with |
|---|---|
| 3D model | [Tripo AI](https://www.tripo3d.ai/) |
| Rigging | [Blender](https://www.blender.org/) |
| Images and video | Our own software |
| Web experience | [three.js](https://threejs.org/) and [Vite](https://vite.dev/) |

## Download and run it yourself

This is only needed if you want your own copy to change. To just see it, use the live link above.

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```bash
git clone https://github.com/anvibe/icarus.git
cd icarus
npm install
npm run dev
```

The terminal then shows an address on your own computer (usually `http://localhost:5173`). Open it in your browser.

To make a production build in `dist/`:

```bash
npm run build
```

## What's inside

| Folder | Contents |
|---|---|
| `src/` | The scene, the melting wax, the feathers, sound, menu and chapter galleries |
| `public/` | The model, images, video, music and the Draco decoder |
| `rig/` | The Blender file and the Python scripts that rig the sculpture |

## License

The **code** is under the MIT License: use it as you like, keeping the notice.

The **sculpture, images, video, music and story text** are all rights reserved. Details in [LICENSE](LICENSE).
