/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { monitor } from "./monitor"
import { initial, Monitor } from "./widget"

export default Plugin.define({
  id: "system-monitor",
  setup(context) {
    const [state, update] = context.storage.memory("system-monitor", { initial })
    const stop = monitor({
      interval: 1000,
      onUpdate: (next) => {
        update((draft) => Object.assign(draft, next))
      },
    })
    context.ui.slot({
      append: "sidebar.content",
      render: () => <Monitor state={state} theme={context.theme} />,
    })
    return stop
  },
})
