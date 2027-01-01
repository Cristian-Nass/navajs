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

There are no hooks and no dependency arrays. A component runs once, and after that each value updates its own spot on the page. The runtime is about 4 kB.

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
- a `connect` that starts something, such as `setInterval`, and never stops it
- a `load` that does not handle `pending`, `failed` and `ready`

`connect` can also run something once, when the component appears, such as `connect { box?.focus() }`. If it starts something that keeps going, such as `setInterval` or `addEventListener`, the compiler asks for `cleanup`.

## Try it

The packages are not on npm yet. Until then, with Node 22.12 or newer:

    git clone https://github.com/Cristian-Nass/navajs.git
    cd navajs
    npm install
    npm run try

This makes a small app in `try-app/` and opens it in your browser. Edit `try-app/src/App.nava` and save. For an app with several pages, use `npm run try router`. Add `ts` for TypeScript.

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

## Inputs and lists

`bind` connects an input to a `state`, in both directions:

| Input | What the state holds |
| --- | --- |
| Text, `textarea` | The text |
| `type="number"` | A number, or `null` when it is empty |
| `type="checkbox"` | `true` or `false` |
| Several checkboxes with a `value`, and a list | The values that are ticked |
| `type="radio"` with a `value` | The value that is chosen |
| `select` | The value that is chosen; with `multiple={true}`, a list |

`value={2}` gives the number 2, not the text "2". Objects work too.

A list can say what to show when it is empty:

```
component Tasks(tasks) {
  view {
    each {tasks} as t { p "{t.title}" } else { p "Nothing to do." }
  }
}
```

The index comes after the item. It starts at 0 and follows the item when the list changes:

```
each {tasks} as t, i { p "{i + 1}. {t.title}" }
```

## CSS for one component

Write `style` outside the component, in the same file:

```
component Card(title) {
  view {
    article { h2 "{title}" children }
  }
}

style {
  article { padding: 1rem; border-radius: 12px }
  h2 { color: crimson }
  h2:hover { color: black }
}
```

It only matches elements written in that file, so this `h2` changes no other `h2`. Nested rules and `@media` work as usual. What you pass in as `children` belongs to the file where you wrote it. For something outside, such as an element a library makes, write `:global(.name)`.

Names in `@keyframes` are not limited to the file, so give them names of their own. For CSS that is for the whole app, use a normal `.css` file.

## When something goes wrong

A component that crashes while it is made is left out, and the rest of the app goes on. During development you see a red box with the error in its place. If something crashes later, the last good content stays. Every error still reaches the console and services such as Sentry.

To show something of your own instead, use `try`:

```
component Page(data) {
  view {
    h1 "Report"
    try { Chart data={data} }
    failed e, again {
      p "The chart could not be shown: {e.message}"
      button onclick={again} "Try again"
    }
  }
}

component Chart(data) {
  view { p "{data.total}" }
}
```

It catches what happens while showing its content, now or later. Errors in a click belong to the code of the click, and a `load` has its own `failed`.

When your code crashes, the browser's console shows the line in your `.nava` file. For the same in a finished build, add `build: { sourcemap: true }` to `vite.config.js`.

## Loading without flicker

When something a `load` depends on changes, the old content stays until the new data is there. Only if that takes more than 0.4 seconds does `pending` show. `reload(user)` asks for the same again and keeps the content on the screen the whole time.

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
- An exported `load` is fetched once and shared. It waits until something on the page needs it. Each component that shows it uses `when`.
- In a plain `.js` file, read an imported state with `.value`, as in `items.value`.
- The check follows `each` and `derived`, but not an object you pass on as a prop. A child component can still change such an object with `bind={item.done}`.

## Types

You can write TypeScript types in a `.nava` file. They are optional:

```
import type { User } from "./user.ts"

type Size = "S" | "M" | "L"

component Card(user: User, size?: Size) {
  state names: string[] = []

  fn add(name: string): void { names.push(name) }

  view { p "{user.name}" }
}
```

For now they only describe: the compiler removes them, and nothing checks them yet. Code that runs, such as `enum`, is not possible; use a type like `Size` above.

To share a type, write `export type` or `export interface`, and import it with the word `type`: `import { type Size, add } from "./shop.nava"`.

## Pages

Each file in `src/pages` is a page. There is no list of routes to keep up to date.

| File | Address |
| --- | --- |
| `index.nava` | `/` |
| `about.nava` | `/about` |
| `product/[id].nava` | `/product/7` |
| `docs/[...rest].nava` | everything under `/docs/` |
| `404.nava` | an address with no page |

Show them from `main.js`:

```js
import { mount } from 'navajs';
import { Pages } from 'navajs/router';

mount(Pages, document.getElementById('app'));
```

What is in brackets arrives as a prop, and links are normal links:

```
// src/pages/product/[id].nava
component Product(id) {
  load product = getProduct(id)

  view {
    title "Product {id}"
    when product {
      pending { p "Loading..." }
      failed e { p "{e.message}" }
      ready { h1 "{product.name}" a href="/about" "About us" }
    }
  }
}
```

- **Wrong links do not compile.** `href="/abuot"` is an error when there is no such page. Addresses your server handles need `rel="external"`.
- **`layout.nava`** wraps the pages in its folder, where it says `children`. It stays in place when the page changes. Layouts in inner folders go inside the outer ones.
- **`title "About"`** in a view sets the name in the browser tab.
- **Each page is its own file for the browser**, fetched when someone points at a link to it. The page that is open stays until the next one is ready.
- **Forms work too:** `form action="/search" { input name="q" }` opens `/search?q=...` without a reload.
- Files that start with a capital letter, such as `src/pages/Card.nava`, are components, not pages.

Read or change the address anywhere:

```
import { path, query, loading, go } from "navajs/router"

component Tools {
  view {
    p "You are at {path}, sorted by {query.sort}"
    if {loading} { p "One moment..." }
    button onclick={go("?sort=price")} "Sort by price"
    button onclick={go(-1)} "Back"
  }
}
```

The router uses the browser's Navigation API, in all major browsers since January 2026. In an older browser, links load the page the normal way.

Your host must answer unknown addresses with `index.html`. The build also writes it as `404.html`, which is enough for GitHub Pages. In a subfolder, set `base: "/my-app/"` in `vite.config.js`; links written as text get it automatically.

## What is missing

Checking of types, and server rendering.

## What is in this repository

- `packages/navajs`: the compiler, the runtime, the router and the Vite plugin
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
