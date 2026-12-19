export function graph(a, photo, mask, face) {
  const g = {};
  function node(class_type, inputs) {
    const id = String(Object.keys(g).length + 1);
    g[id] = { class_type, inputs };
    return [id, 0];
  }
  const out = ([id], i) => [id, i];
  const load = (image) => node("LoadImage", { image });
  const { width, height, steps, seed, count, mode } = a;
  let image = photo && load(photo);
  if (mode === "Ampliação") {
    image = node("ImageUpscaleWithModel", {
      image,
      upscale_model: node("UpscaleModelLoader", { model_name: a.upscale }),
    });
  } else {
    let model = node("CheckpointLoaderSimple", { ckpt_name: a.model }),
      clip = out(model, 1),
      vae = out(model, 2);
    if (a.lora) {
      model = node("LoraLoader", {
        model,
        clip,
        lora_name: a.lora,
        strength_model: 0.8,
        strength_clip: 0.8,
      });
      clip = out(model, 1);
    }
    if (face) {
      const adapter = node("IPAdapterUnifiedLoader", {
        model,
        preset: a.faceMode,
      });
      model = node("IPAdapterAdvanced", {
        model: adapter,
        ipadapter: out(adapter, 1),
        image: load(face),
        weight: a.weight,
        weight_type: "linear",
        combine_embeds: "concat",
        start_at: 0,
        end_at: 1,
        embeds_scaling: "V only",
      });
    }
    const encode = (text) => node("CLIPTextEncode", { clip, text });
    let positive = encode(a.prompt),
      negative = encode(a.negative);
    if (a.flux)
      positive = node("FluxGuidance", {
        conditioning: positive,
        guidance: 3.5,
      });
    if (a.control) {
      if (!image) throw Error("Envie o mapa de controle");
      positive = node("ControlNetApplyAdvanced", {
        positive,
        negative,
        control_net: node("ControlNetLoader", { control_net_name: a.control }),
        image,
        strength: 1,
        start_percent: 0,
        end_percent: 1,
        vae,
      });
      negative = out(positive, 1);
    }
    let latent_image, area;
    if (mode === "Criação")
      latent_image = node("EmptyLatentImage", {
        width,
        height,
        batch_size: count,
      });
    else {
      if (mode === "Expandir") {
        const pad = a.pad;
        image = node("ImagePadForOutpaint", {
          image,
          left: pad,
          right: pad,
          top: pad,
          bottom: pad,
          feathering: Math.min(32, pad),
        });
        area = out(image, 1);
      } else if (mode === "Máscara")
        area = node("ImageToMask", { image: load(mask), channel: "red" });
      latent_image = node("VAEEncode", { pixels: image, vae });
      if (area)
        latent_image = node("SetLatentNoiseMask", {
          samples: latent_image,
          mask: area,
        });
      if (count > 1)
        latent_image = node("RepeatLatentBatch", {
          samples: latent_image,
          amount: count,
        });
    }
    const samples = node("KSampler", {
      model,
      positive,
      negative,
      latent_image,
      seed,
      steps,
      cfg: a.flux ? 1 : 7,
      sampler_name: "euler",
      scheduler: "normal",
      denoise: mode === "Edição" ? a.strength : 1,
    });
    const decoded = node("VAEDecode", { samples, vae });
    image = area
      ? node("ImageCompositeMasked", {
          destination:
            count > 1
              ? node("RepeatImageBatch", { image, amount: count })
              : image,
          source: decoded,
          mask: area,
          x: 0,
          y: 0,
          resize_source: false,
        })
      : decoded;
  }
  node("SaveImage", { images: image, filename_prefix: "MDroid" });
  return g;
}
