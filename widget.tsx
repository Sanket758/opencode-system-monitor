/** @jsxImportSource @opentui/solid */
import type { ColorInput } from "@opentui/core"
import { createMemo, createSignal, Index } from "solid-js"
import { percent, segments, type CpuMeter, type Snapshot } from "./monitor"

/** The subset of the resolved theme this widget uses. */
type Theme = {
  text: {
    base: ColorInput
    muted: ColorInput
    feedback: { warning: { base: ColorInput }; error: { base: ColorInput } }
  }
}

export const initial: Snapshot = {
  ready: false,
  cpu: 0,
  cpus: [],
  cpuSpark: "",
  cpuTemp: null,
  mem: 0,
  memBar: "",
  memUsed: "",
  memTotal: "",
  rx: "0B/s",
  tx: "0B/s",
  gpu: null,
}

function heat(theme: Theme, value: number) {
  if (value >= 85) return theme.text.feedback.error.base
  if (value >= 60) return theme.text.feedback.warning.base
  return theme.text.base
}

function Meter(props: { cpu: CpuMeter; theme: Theme }) {
  // Reserve one space and four percentage characters in each 14-cell column.
  const bar = createMemo(() => segments(props.cpu, 9 - Math.max(2, props.cpu.id.length)))
  return (
    <text fg={props.theme.text.base}>
      <span style={{ fg: props.theme.text.muted }}>{props.cpu.id.padStart(2)} </span>
      <span style={{ fg: "#50b86b" }}>{bar().user}</span>
      <span style={{ fg: props.theme.text.feedback.error.base }}>{bar().kernel}</span>
      <span style={{ fg: "#5599ee" }}>{bar().nice}</span>
      <span style={{ fg: props.theme.text.feedback.warning.base }}>{bar().steal}</span>
      <span style={{ fg: props.theme.text.muted }}>{bar().idle}</span>
      {percent(props.cpu.usage)}
    </text>
  )
}
export function Monitor(props: { state: Snapshot; theme: Theme }) {
  const value = () => props.state
  const [expanded, setExpanded] = createSignal(true)
  const split = () => Math.ceil(value().cpus.length / 2)
  return value().ready ? (
    <box flexDirection="column">
      <text fg={props.theme.text.base}>
        <b>System</b>
      </text>
      <text onMouseDown={() => setExpanded(open => !open)}>
        <span style={{ fg: props.theme.text.muted }}>{expanded() ? "CPU ▾ " : "CPU ▸ "}</span>
        <span style={{ fg: heat(props.theme, value().cpu) }}>{value().cpuSpark}</span>
        <span style={{ fg: props.theme.text.muted }}> </span>
        <span style={{ fg: heat(props.theme, value().cpu) }}>{percent(value().cpu)}</span>
        {value().cpuTemp !== null ? (
          <span style={{ fg: props.theme.text.muted }}> {value().cpuTemp}°C</span>
        ) : null}
      </text>
      {expanded() && (
        <box flexDirection="row" flexWrap="wrap" columnGap={1}>
          <box width={14}>
            <Index each={value().cpus.slice(0, split())}>{cpu => <Meter cpu={cpu()} theme={props.theme} />}</Index>
          </box>
          <box width={14}>
            <Index each={value().cpus.slice(split())}>{cpu => <Meter cpu={cpu()} theme={props.theme} />}</Index>
          </box>
        </box>
      )}
      <text>
        <span style={{ fg: props.theme.text.muted }}>MEM </span>
        <span style={{ fg: heat(props.theme, value().mem) }}>{value().memBar}</span>
        <span style={{ fg: props.theme.text.muted }}> </span>
        <span style={{ fg: heat(props.theme, value().mem) }}>{percent(value().mem)}</span>
        <span style={{ fg: props.theme.text.muted }}>
          {" "}
          {value().memUsed}/{value().memTotal}G
        </span>
      </text>
      <text>
        <span style={{ fg: props.theme.text.muted }}>NET </span>
        <span style={{ fg: props.theme.text.base }}>
          ↓{value().rx} ↑{value().tx}
        </span>
      </text>
      {value().gpu ? (
        <text>
          <span style={{ fg: props.theme.text.muted }}>GPU </span>
          <span style={{ fg: heat(props.theme, value().gpu!.util) }}>{percent(value().gpu!.util)}</span>
          <span style={{ fg: props.theme.text.muted }}> {value().gpu!.temp ?? "--"}°C</span>
        </text>
      ) : null}
    </box>
  ) : null
}
