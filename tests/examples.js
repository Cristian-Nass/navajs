const EXAMPLES = {
counter: `component Counter {
  state count = 0
  derived double = count * 2

  view {
    h2 "{count}"
    p "Double is {double}"
    div class="row" {
      button onclick={count -= 1} "Less"
      button onclick={count += 1} "More"
    }
  }
}`,
todos: `component Todo(item) {
  view {
    label {
      input type="checkbox" bind={item.done}
      span class={item.done ? "done" : ""} "{item.title}"
    }
  }
}

component Todos {
  state title = ""
  state todos = [
    { title: "Design the language", done: true },
    { title: "Write the compiler", done: false }
  ]
  derived left = todos.filter(t => !t.done).length

  fn add(event) {
    event.preventDefault()
    if (!title.trim()) return
    todos.push({ title, done: false })
    title = ""
  }

  view {
    form class="row" onsubmit={add} {
      input bind={title} placeholder="New task"
      button "Add"
    }
    each {todos} as t { Todo item={t} }
    p "{left} left"
  }
}`,
users: `component Users {
  state id = 1
  load user = getUser(id)

  // A slow fake server. User 3 always fails.
  fn getUser(id) {
    await wait(300 + Math.random() * 900)
    if (id === 3) throw new Error("User 3 not found")
    return { name: ["Sara", "Omid"][id - 1] }
  }

  view {
    div class="row" {
      each {[1, 2, 3]} as n {
        button onclick={id = n} "User {n}"
      }
    }
    when user {
      pending { p "Loading {id}..." }
      failed e {
        p "{e.message}"
        button onclick={reload(user)} "Try again"
      }
      ready { h2 "{user.name}" }
    }
  }
}`,
clock: `component Clock {
  state seconds = 0
  state speed = 1000
  state log = "Speed not changed yet"

  // Reconnects by itself when speed changes.
  connect {
    const timer = setInterval(() => seconds += 1, speed)
    cleanup { clearInterval(timer) }
  }

  watch speed {
    log = "Speed is now " + speed + " ms"
  }

  view {
    h2 "{seconds}"
    div class="row" {
      button onclick={speed = 1000} "Normal"
      button onclick={speed = 200} "Fast"
    }
    p "{log}"
  }
}`,
loop: `component Loop {
  state price = 100
  state tax = 25

  // price changes tax, tax changes price: caught before running.
  // Fix: delete both watch lines and "state tax", then write
  // derived tax = price * 0.25
  watch price { tax = price * 0.25 }
  watch tax { price = tax * 4 }

  view {
    h2 "{price}"
    p "Tax: {tax}"
    button onclick={price += 100} "Raise price"
  }
}`
};
export default EXAMPLES;
