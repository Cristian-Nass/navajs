# Nava

A small language for user interfaces. **Seven words, one job each.**

> Nava 0.1 is an experiment. It is fun to try and to learn from, but do not use it for something people depend on.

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

There are no hooks and no dependency arrays. A component runs once, and after that each value updates its own spot on the page. The runtime is about 3 kB.

## Why

In React, `useEffect` computes values, fetches data, subscribes to things and reacts to changes. Nava gives each of those its own word:

| Word | Its job |
| --- | --- |
| `state count = 0` | A value that can change |
| `derived total = price * count` | A value computed from others |
| `load user = getUser(id)` | Data that takes time to arrive |
| `watch theme { save(theme) }` | Code that runs when a value changes |
| `connect { ... cleanup { ... } }` | A link to something outside, and how to undo it |
| `fn add() { count += 1 }` | A function |
| `view { h1 "Hello" }` | What appears on the screen |

Because each word has one job, the compiler can check it. It refuses:

- infinite loops, such as two `watch` blocks that keep changing each other
- a `connect` without `cleanup`
- a `load` that does not handle `pending`, `failed` and `ready`

## Try it

The packages are not on npm yet. Until then, with Node 22.12 or newer:

    git clone https://github.com/Cristian-Nass/navajs.git
    cd navajs
    npm install
    npm run try

This makes a small app in `try-app/` and opens it in your browser. Edit `try-app/src/App.nava` and save.

For colors and live errors in VS Code, right-click `try-app/nava-language.vsix` in the file list and choose **Install Extension VSIX**.

## A longer example

```
component Users {
  state id = 1
  load user = getUser(id)

  fn getUser(id) {
    const response = await fetch("/users/" + id)
    if (!response.ok) throw new Error("User not found")
    return response.json()
  }

  view {
    button onclick={id += 1} "Next user"

    when user {
      pending { p "Loading..." }
      failed e {
        p "{e.message}"
        button onclick={reload(user)} "Try again"
      }
      ready { h2 "{user.name}" }
    }
  }
}
```

When `id` changes, `user` loads again. An old answer that arrives late is ignored.

## Share state between components

Write `state` outside a component, in its own file, and `export` it. That file is a store:

```
// cart.nava
export state items = []
export derived total = items.reduce((sum, i) => sum + i.price, 0)

export fn add(product) { items.push(product) }
export fn clear() { items = [] }

watch items { localStorage.setItem("cart", JSON.stringify(items)) }
```

Any component can use it, and each one updates when it changes:

```
import { items, total, add } from "./cart.nava"

component Cart(product) {
  view {
    p "{items.length} items, {total} kr"
    button onclick={add(product)} "Buy"
  }
}
```

Only `cart.nava` can change `items`. Writing `items = []` or `items.push(product)` in another file is a compile error, so when the cart is wrong, you know where to look.

- `import * as cart from "./cart.nava"` works too: `cart.items`, `cart.add(product)`.
- An exported `load` is fetched once and shared. Each component that shows it uses `when`.
- In a plain `.js` file, read an imported state with `.value`, as in `items.value`.
- The check follows `each` and `derived`, but not an object you pass on as a prop. A child component can still change such an object with `bind={item.done}`.

## What is missing

TypeScript inside `.nava` files, source maps, styles that belong to one component, a router, and server rendering.

## What is in this repository

- `packages/navajs`: the compiler, the runtime and the Vite plugin
- `packages/create-navajs`: the command that starts a new app, with the app in `template/`
- `packages/vscode`: the VS Code extension
- `tests`: run them with `npm test`

Ideas, questions and bug reports are welcome in [Issues](https://github.com/Cristian-Nass/navajs/issues). If you change the compiler, please add a test.

<details>
<summary>For maintainers: publishing</summary>

    npm run vscode              builds the extension into the template
    npm login
    npm publish -w navajs       always first, because new apps install it
    npm publish -w create-navajs

A published version can never be changed, only followed by a new one.

</details>

## License

[MIT](LICENSE)
