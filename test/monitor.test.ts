import assert from "node:assert/strict"
import { test } from "node:test"
import { cpuUsage, parseCpu, segments } from "../monitor.ts"

test("counts guest time once, includes interrupts in kernel and treats iowait as idle", () => {
  const before = parseCpu("cpu 10 0 0 0\ncpu0 10 0 0 0")
  const fields = "40 10 10 20 10 5 5 10 20 5"
  const { cpu, cpus } = cpuUsage(before, parseCpu(`cpu  ${fields}\ncpu0 ${fields}\nintr 123`))
  assert.equal(cpu, 70)
  assert.equal(cpus[0].usage, 70)
  assert.deepEqual(segments(cpus[0], 10), { user: "███", kernel: "██", nice: "█", steal: "█", idle: "░░░" })
  assert.equal(Object.values(segments(cpus[0], 7)).join("").length, 7)
})

test("matches sparse IDs across hotplug and skips incomplete or reset samples", () => {
  const before = parseCpu("cpu0 2 0 0 3\ncpu7 5 0 0 5\ncpu8 9 0 0 4")
  const after = parseCpu("cpu3 3 0 0 0\ncpu7 6 0 0 8\ncpu8 0 0 0 0\ncpu9 bad 0 0 0")
  const { cpus } = cpuUsage(before, after)
  assert.deepEqual(cpus.map(c => [c.id, c.usage]), [["7", 25]])
})

test("zero elapsed ticks produce an empty meter", () => {
  const ticks = parseCpu("cpu1 1 2 3 4")
  const { cpus } = cpuUsage(ticks, ticks)
  assert.equal(cpus[0].usage, 0)
  assert.equal(segments(cpus[0], 7).idle, "░░░░░░░")
})
