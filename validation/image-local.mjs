import { images, stopImages } from "../src/images.mjs";
const base = {
  cpu: true,
  economy: false,
  model: "sd15.safetensors",
  mode: "Criação",
  prompt:
    "portrait photograph of an adult woman in blue jacket, city background, natural light",
  negative: "blurry",
  count: 1,
  width: 384,
  height: 384,
  seed: 345,
  steps: 10,
  strength: 0.55,
};
async function test(args) {
  await images("generate", { ...base, ...args });
  const { file } = (await images("info")).history[0];
  console.log(file);
  return images("read", { file });
}
try {
  const photo = await test({});
  await test({
    prompt:
      "android app icon, blue mountain, vector illustration, white background",
  });
  await test({
    photo,
    mode: "Edição",
    prompt: "portrait photograph, golden sunset light",
  });
  await test({
    photo,
    mode: "Edição",
    prompt: "portrait of woman on tropical beach, ocean background",
    strength: 0.8,
  });
  await test({ photo, mode: "Remover fundo" });
} finally {
  stopImages();
}
