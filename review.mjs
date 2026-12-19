import fs from "node:fs";
import assert from "node:assert/strict";
const dir = "validation/";
const checks = [
  /olá|oi|bem|ajudar/i,
  /\b4\b/,
  /RotateAround\s*\(|Quaternion\.Euler/,
  /Text(Form)?Field/,
  /erro|código|detalhes/i,
  /RotateAround\s*\(|Quaternion\.Euler/,
];
for (const file of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const data = JSON.parse(fs.readFileSync(dir + file));
  const { answer, trace, q } = data;
  const index = Number(file.split("-")[1]);
  assert.equal(trace.messages.at(-1).content, q);
  assert.equal(trace.messages.at(-1).role, "user");
  assert.equal(trace.matchesTemplate, true);
  assert.ok(trace.prompt.endsWith("<|im_start|>assistant\n"));
  assert.doesNotMatch(
    trace.prompt + answer,
    /INDIGO_87|DISPLAY\.md|CHANGELOG\.md|ROADMAP\.md/i,
  );
  console.log(
    file,
    trace.stopReason,
    data.output,
    checks[index].test(answer) ? "indício presente" : "revisar",
    index === 3
      ? answer.match(/onPressed:.*/)?.[0]
      : answer.slice(0, 50).replaceAll("\n", " "),
  );
}
