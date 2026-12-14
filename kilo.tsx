/** @jsxImportSource @opentui/solid */
import type { TuiPluginModule } from "@opencode-ai/plugin/tui"
import { createSignal } from "solid-js"
import { monitor } from "./monitor"
import { initial, Monitor } from "./widget"

export default {
  id: "system-monitor",
  async tui(api) {
    const [state, update] = createSignal(initial)
    api.lifecycle.onDispose(monitor({ interval: 1000, onUpdate: update }))
    const theme = () => {
      const { text, textMuted, warning, error } = api.theme.current
      return { text: { base: text, muted: textMuted, feedback: { warning: { base: warning }, error: { base: error } } } }
    }
    api.slots.register({
      slots: {
        sidebar_content: () => <Monitor state={state()} theme={theme()} />,
      },
    })
  },
} satisfies TuiPluginModule
