// Only JSON crosses the boundary. No process, network or filesystem bindings.
import { getQuickJS, shouldInterruptAfterDeadline } from "quickjs-emscripten";
import fs from "node:fs";
const { source, inputs } = JSON.parse(fs.readFileSync(0, "utf8"));
const engine = await getQuickJS();
const outputs = [];
for (const input of inputs) {
  const vm = engine.newContext();
  vm.runtime.setMemoryLimit(16 * 1024 * 1024);
  vm.runtime.setMaxStackSize(512 * 1024);
  vm.runtime.setInterruptHandler(
    shouldInterruptAfterDeadline(Date.now() + 750),
  );
  try {
    const result = vm.evalCode(
      `const input=${JSON.stringify(input)};\n${source}\n;String(solve(input)).slice(0,1024)`,
    );
    if (result.error) {
      result.error.dispose();
      process.exitCode = 1;
      break;
    }
    outputs.push(vm.getString(result.value));
    result.value.dispose();
  } finally {
    vm.dispose();
  }
}
if (!process.exitCode) process.stdout.write(JSON.stringify(outputs));
