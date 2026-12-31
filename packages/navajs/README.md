# Nava

A small language for user interfaces. Seven words, one job each.

> Version 0.1 is an experiment. Do not use it for something people depend on.

```
component Counter {
  state count = 0
  derived double = count * 2

  view {
    h1 "{count}"
    p "Twice that is {double}"
    button onclick={count += 1} "More"
  }
}
```

There are no hooks and no dependency arrays. A component runs once, and after that each value updates its own spot on the page.

## Start a new app

    npm create navajs@latest my-app

## Add it to a Vite project

    npm install navajs

```js
// vite.config.js
import { defineConfig } from 'vite';
import nava from 'navajs/vite';

export default defineConfig({ plugins: [nava()] });
```

```js
// main.js
import { mount } from 'navajs';
import Counter from './Counter.nava';

mount(Counter, document.getElementById('app'));
```

With TypeScript, add `/// <reference types="navajs/client" />` to a `.d.ts` file. Nava files themselves are not type-checked.

## The seven words

| Word | Its job |
| --- | --- |
| `state x = 0` | A value that can change |
| `derived y = x * 2` | A value computed from others |
| `load user = getUser(id)` | Data that takes time; the view handles `pending`, `failed` and `ready` |
| `watch x { }` | Code that runs when `x` changes |
| `connect { cleanup { } }` | A link to something outside, and how to undo it |
| `fn add() { }` | A function |
| `view { }` | What appears on the screen |

The compiler refuses infinite loops, a `connect` without `cleanup`, and a `load` whose failure is not handled.

## Not there yet

TypeScript inside `.nava` files, server rendering, a router, scoped styles, shared state between components, and source maps.
