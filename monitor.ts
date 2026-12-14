import { execFile } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"

export type Gpu = {
  util: number
  temp: number | null
}

export type Snapshot = {
  ready: boolean
  cpu: number
  cpus: CpuMeter[]
  cpuSpark: string
  cpuTemp: number | null
  mem: number
  memBar: string
  memUsed: string
  memTotal: string
  rx: string
  tx: string
  gpu: Gpu | null
}

const BLOCKS = "▁▂▃▄▅▆▇█"
export const BARS = 10

type CpuTick = { user: number; nice: number; kernel: number; idle: number; steal: number }
export type CpuMeter = CpuTick & { id: string; usage: number }
type NetTick = { rx: number; tx: number }

export function parseCpu(text: string) {
  const ticks = new Map<string, CpuTick>()
  for (const line of text.split("\n")) {
    if (!line.startsWith("cpu")) break
    const [name, ...fields] = line.trim().split(/\s+/)
    // guest and guest_nice are already included in user and nice.
    const counters = fields.slice(0, 8).map(Number)
    if (!/^cpu\d*$/.test(name) || counters.length < 4 || counters.some(n => !Number.isFinite(n))) continue
    const [user, nice, system, idle, wait = 0, irq = 0, softirq = 0, steal = 0] = counters
    ticks.set(name, { user, nice, kernel: system + irq + softirq, idle: idle + wait, steal })
  }
  return ticks
}

export function cpuUsage(prev: Map<string, CpuTick>, now: Map<string, CpuTick>) {
  let cpu = 0
  const cpus: CpuMeter[] = []
  for (const [name, current] of now) {
    const last = prev.get(name)
    if (!last) continue
    const user = current.user - last.user
    const nice = current.nice - last.nice
    const kernel = current.kernel - last.kernel
    const steal = current.steal - last.steal
    const idle = Math.max(0, current.idle - last.idle)
    if (Math.min(user, nice, kernel, steal) < 0) continue
    const busy = user + nice + kernel + steal
    const total = busy + idle
    const usage = total ? 100 * busy / total : 0
    if (name === "cpu") cpu = usage
    else cpus.push({ id: name.slice(3), usage, user, nice, kernel, steal, idle })
  }
  return { cpu, cpus }
}

export function segments(meter: CpuMeter, width: number) {
  const { user, nice, kernel, steal, idle } = meter
  const total = user + nice + kernel + steal + idle
  // Round cumulative boundaries so the segments always fit the bar.
  const end = (ticks: number) => total ? Math.round(width * ticks / total) : 0
  const a = end(user)
  const b = end(user + kernel)
  const c = end(user + kernel + nice)
  const d = end(user + kernel + nice + steal)
  return {
    user: "█".repeat(a),
    kernel: "█".repeat(b - a),
    nice: "█".repeat(c - b),
    steal: "█".repeat(d - c),
    idle: "░".repeat(width - d),
  }
}

function readCpuTick() {
  try {
    return parseCpu(readFileSync("/proc/stat", "utf8"))
  } catch {
    return new Map<string, CpuTick>()
  }
}

function readNetTick(): NetTick | null {
  try {
    const lines = readFileSync("/proc/net/dev", "utf8").split("\n").slice(2)
    let rx = 0
    let tx = 0
    let seen = false
    for (const line of lines) {
      const at = line.indexOf(":")
      if (at < 0) continue
      const name = line.slice(0, at).trim()
      if (!name || name === "lo") continue
      const fields = line.slice(at + 1).trim().split(/\s+/).map(Number)
      if (fields.length < 9) continue
      seen = true
      rx += fields[0]
      tx += fields[8]
    }
    return seen ? { rx, tx } : null
  } catch {
    return null
  }
}

function readMemory(): { used: number; total: number } | null {
  try {
    const info = readFileSync("/proc/meminfo", "utf8")
    const total = Number(/MemTotal:\s+(\d+)/.exec(info)?.[1]) * 1024
    const available = Number(/MemAvailable:\s+(\d+)/.exec(info)?.[1]) * 1024
    if (!total || !Number.isFinite(available)) return null
    return { used: total - available, total }
  } catch {
    return null
  }
}

/** Package temperature from coretemp / k10temp / zenpower, if the kernel exposes one. */
function findCpuTemp(): string | null {
  const names = new Set(["coretemp", "k10temp", "zenpower", "cpu_thermal"])
  try {
    for (const entry of readdirSync("/sys/class/hwmon")) {
      const dir = `/sys/class/hwmon/${entry}`
      let name: string
      try {
        name = readFileSync(`${dir}/name`, "utf8").trim()
      } catch {
        continue
      }
      if (!names.has(name)) continue
      try {
        readFileSync(`${dir}/temp1_input`)
        return `${dir}/temp1_input`
      } catch {}
    }
  } catch {}
  return null
}

function readTemp(path: string | null): number | null {
  if (!path) return null
  try {
    const milli = Number(readFileSync(path, "utf8").trim())
    return Number.isFinite(milli) ? Math.round(milli / 1000) : null
  } catch {
    return null
  }
}

function sparkline(samples: number[]): string {
  let out = ""
  for (const sample of samples) {
    const index = Math.max(0, Math.min(BLOCKS.length - 1, Math.round((sample / 100) * (BLOCKS.length - 1))))
    out += BLOCKS[index]
  }
  return out
}

export function bar(percent: number): string {
  const filled = Math.max(0, Math.min(BARS, Math.round((percent / 100) * BARS)))
  return "█".repeat(filled) + "░".repeat(BARS - filled)
}

export function rate(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return "0B/s"
  const units = ["B", "K", "M", "G", "T"]
  let value = bytesPerSecond
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)}${units[unit]}/s`
}

export function gib(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0"
  return (bytes / 1024 ** 3).toFixed(1)
}

export function percent(value: number): string {
  return `${String(Math.round(Math.max(0, Math.min(100, value)))).padStart(3)}%`
}

function queryGpu(done: (gpu: Gpu | null, missing: boolean) => void) {
  execFile(
    "nvidia-smi",
    ["--query-gpu=utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits"],
    { timeout: 1500 },
    (error, stdout) => {
      if (error) return done(null, (error as NodeJS.ErrnoException).code === "ENOENT")
      const first = stdout.trim().split("\n")[0]
      if (!first) return done(null, false)
      const [util, temp] = first.split(",").map((field) => Number(field.trim()))
      if (!Number.isFinite(util)) return done(null, false)
      done({ util, temp: Number.isFinite(temp) ? temp : null }, false)
    },
  )
}

const GPU_EVERY = 3

export function monitor(input: {
  interval: number
  onUpdate: (snapshot: Snapshot) => void
}): () => void {
  const tempPath = findCpuTemp()
  const history: number[] = new Array(BARS).fill(0)

  let cpuPrev = readCpuTick()
  let netPrev = readNetTick()
  let netAt = Date.now()
  let gpu: Gpu | null = null
  let gpuMissing = false
  let ticks = 0

  const tick = () => {
    const cpuNow = readCpuTick()
    const { cpu, cpus } = cpuUsage(cpuPrev, cpuNow)
    cpuPrev = cpuNow

    history.push(cpu)
    if (history.length > BARS) history.shift()

    const netNow = readNetTick()
    const now = Date.now()
    const seconds = Math.max(0.001, (now - netAt) / 1000)
    let rx = 0
    let tx = 0
    if (netPrev && netNow) {
      rx = Math.max(0, (netNow.rx - netPrev.rx) / seconds)
      tx = Math.max(0, (netNow.tx - netPrev.tx) / seconds)
    }
    netPrev = netNow
    netAt = now

    const memory = readMemory()

    input.onUpdate({
      ready: true,
      cpu,
      cpus,
      cpuSpark: sparkline(history),
      cpuTemp: readTemp(tempPath),
      mem: memory ? (memory.used / memory.total) * 100 : 0,
      memBar: bar(memory ? (memory.used / memory.total) * 100 : 0),
      memUsed: memory ? gib(memory.used) : "",
      memTotal: memory ? gib(memory.total) : "",
      rx: rate(rx),
      tx: rate(tx),
      gpu,
    })
  }

  const timer = setInterval(tick, input.interval)
  const gpuTimer = setInterval(() => {
    if (gpuMissing || ticks++ % GPU_EVERY !== 0) return
    queryGpu((next, missing) => {
      gpu = next
      if (missing) gpuMissing = true
    })
  }, input.interval)
  tick()

  return () => {
    clearInterval(timer)
    clearInterval(gpuTimer)
  }
}
