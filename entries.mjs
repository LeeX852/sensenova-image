const BASE = "https://token.sensenova.cn/v1/images";
const KEY = { authorization: "Bearer {{secret:apiKey}}" };

const RATIOS = ["1:1", "3:2", "2:3", "4:3", "3:4", "4:5", "5:4", "16:9", "9:16", "21:9"];
const WIDE_RATIOS = ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"];

function sizesFor(ratios, table) {
  return Object.fromEntries(
    Object.entries(table).flatMap(([resolution, sizes]) =>
      ratios.map((ratio, index) => [`${resolution}:${ratio}`, sizes[index]]),
    ),
  );
}

const MODELS = {
  "sensenova-u1.6-lite": {
    title: "SenseNova U1.6 Lite",
    resolutions: ["2K", "4K"],
    aspectRatios: RATIOS,
    maxReferences: 5,
    sizes: sizesFor(RATIOS, {
      "2K": [
        "2048x2048",
        "2496x1664",
        "1664x2496",
        "2304x1728",
        "1728x2304",
        "1824x2272",
        "2272x1824",
        "2720x1536",
        "1536x2720",
        "3072x1312",
      ],
      "4K": [
        "4096x4096",
        "3840x2560",
        "2560x3840",
        "3584x2688",
        "2688x3584",
        "2688x3360",
        "3360x2688",
        "4096x2304",
        "2304x4096",
        "3584x1536",
      ],
    }),
  },
  "sensenova-u1-pro": {
    title: "SenseNova U1 Pro",
    resolutions: ["2K", "4K"],
    aspectRatios: WIDE_RATIOS,
    maxReferences: 5,
    sizes: sizesFor(WIDE_RATIOS, {
      "2K": [
        "2048x2048",
        "2496x1664",
        "1664x2496",
        "2304x1728",
        "1728x2304",
        "2720x1536",
        "1536x2720",
        "3072x1312",
      ],
      "4K": [
        "4096x4096",
        "3840x2560",
        "2560x3840",
        "4096x3072",
        "3072x4096",
        "4096x2304",
        "2304x4096",
        "3584x1536",
      ],
    }),
  },
  "sensenova-u1-fast": {
    title: "SenseNova U1 Fast",
    resolutions: ["2K"],
    aspectRatios: RATIOS,
    maxReferences: 0,
    sizes: sizesFor(RATIOS, {
      "2K": [
        "2048x2048",
        "2496x1664",
        "1664x2496",
        "2368x1760",
        "1760x2368",
        "1824x2272",
        "2272x1824",
        "2752x1536",
        "1536x2752",
        "3072x1376",
      ],
    }),
  },
};

const DEFAULT_MODEL = "sensenova-u1.6-lite";
const MODEL_CHOICES = Object.entries(MODELS).map(([id, model]) => ({ const: id, title: model.title }));

function typeOf(bytes, file) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return "image/webp";
  if (/\.jpe?g$/i.test(file)) return "image/jpeg";
  if (/\.webp$/i.test(file)) return "image/webp";
  if (/\.png$/i.test(file)) return "image/png";
  return undefined;
}

function extensionOf(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return "webp";
  return "png";
}

async function dataUrl(host, file) {
  const bytes = await host.read(file);
  const mediaType = typeOf(bytes, file);
  if (!mediaType) throw new Error(`SenseNova takes PNG, JPEG or WebP pictures, not ${file}`);
  return `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;
}

function detail(error, fallback) {
  if (typeof error === "string" && error) return error.slice(0, 500);
  if (error && typeof error.message === "string" && error.message) return error.message.slice(0, 500);
  return fallback;
}

async function read(response) {
  let answer;
  try {
    answer = JSON.parse(await response.text());
  } catch {
    answer = undefined;
  }
  return {
    answer,
    message: detail(answer && answer.error, `SenseNova answered HTTP ${response.status}`),
  };
}

function imageResult(answer) {
  const result = answer && Array.isArray(answer.data) && answer.data[0];
  if (!result) return undefined;
  if (typeof result.b64_json === "string" && result.b64_json) {
    const value = result.b64_json;
    return {
      base64: value.startsWith("data:") ? value.slice(value.indexOf(",") + 1) : value,
    };
  }
  if (typeof result.url === "string" && result.url) return { url: result.url };
  return undefined;
}

function modelSettings(model) {
  return {
    properties: {
      resolution: {
        enum: model.resolutions,
        description: model.resolutions.length > 1 ? `${model.title} makes 2K or 4K pictures` : `${model.title} makes 2K pictures only`,
      },
      aspectRatio: {
        enum: model.aspectRatios,
        description:
          model.aspectRatios.length === RATIOS.length
            ? "Width to height; 1:1 when left out"
            : `${model.title} takes ${model.aspectRatios.join(", ")}; 1:1 when left out`,
      },
      images: model.maxReferences > 0
        ? {
            type: "array",
            items: { type: "string", minLength: 1 },
            minItems: 1,
            maxItems: model.maxReferences,
            description: `Reference pictures in the project (up to ${model.maxReferences})`,
          }
        : {
            type: "array",
            items: { type: "string", minLength: 1 },
            minItems: 0,
            maxItems: 0,
            description: `${model.title} doesn't take reference pictures`,
          },
    },
  };
}

export default [
  {
    name: "image",
    summary: "Make or edit a picture with SenseNova (U1.6 Lite, U1 Pro, U1 Fast)",
    description:
      "U1.6 Lite and U1 Pro handle text-to-image and reference-image editing (up to 5 reference pictures); U1 Fast is built for infographics and takes no reference pictures. Your SenseNova account pays per picture; see platform.sensenova.cn for pricing.",
    risk: "paid",
    scope: "project",
    provides: "image",
    positional: ["prompt"],
    input: {
      type: "object",
      properties: {
        prompt: { type: "string", minLength: 1, description: "What to make or how to change the picture" },
        model: {
          anyOf: MODEL_CHOICES,
          default: DEFAULT_MODEL,
          description: "SenseNova model; U1.6 Lite when left out",
        },
        resolution: {
          enum: ["2K", "4K"],
          default: "2K",
          description: "U1.6 Lite and U1 Pro make 2K or 4K pictures; U1 Fast makes 2K only",
        },
        aspectRatio: {
          enum: RATIOS,
          default: "1:1",
          description: "Width to height; 1:1 when left out",
        },
        images: {
          type: "array",
          items: { type: "string", minLength: 1 },
          minItems: 1,
          maxItems: 5,
          description: "Reference pictures in the project; with them, the model edits them",
        },
      },
      required: ["prompt"],
      allOf: Object.entries(MODELS).map(([id, model]) => ({
        if: { properties: { model: { const: id } }, required: ["model"] },
        then: modelSettings(model),
      })),
    },
    examples: [
      {
        about: "Draw a picture with SenseNova U1.6 Lite",
        input: {
          prompt: "A cozy forest clearing at dawn",
          model: "sensenova-u1.6-lite",
          resolution: "2K",
          aspectRatio: "16:9",
        },
      },
      {
        about: "Edit a picture with reference images",
        input: {
          prompt: "Replace the background with snowy mountains, keeping the subject",
          model: "sensenova-u1.6-lite",
          images: ["character.png"],
        },
      },
      {
        about: "Make an infographic with SenseNova U1 Fast",
        input: {
          prompt: "A one-page infographic about the water cycle",
          model: "sensenova-u1-fast",
          aspectRatio: "4:3",
        },
      },
    ],
    async run(input, host) {
      const id = input.model ?? DEFAULT_MODEL;
      const model = MODELS[id];
      if (!model) throw new Error(`SenseNova has no model ${id}; it has ${Object.keys(MODELS).join(", ")}`);
      const resolution = input.resolution ?? "2K";
      const aspectRatio = input.aspectRatio ?? "1:1";
      const size = model.sizes[`${resolution}:${aspectRatio}`];
      if (!size) throw new Error("请选择该模型支持的尺寸与比例。");
      const references = Array.isArray(input.images) ? input.images : [];
      if (references.length > model.maxReferences)
        throw new Error(
          model.maxReferences === 0 ? "此模型不支持参考图片。" : `此模型最多接受 ${model.maxReferences} 张参考图片。`,
        );
      if (!input.prompt || !input.prompt.trim()) throw new Error("请输入图像提示词。");

      const editing = references.length > 0;
      const body = {
        model: id,
        prompt: input.prompt,
        n: 1,
        size,
        output_format: "png",
        response_format: "b64_json",
        watermark: false,
      };
      if (editing) {
        body.images = await Promise.all(
          references.map(async (file) => ({ image_url: await dataUrl(host, file) })),
        );
      }

      host.progress("Sending to SenseNova");
      const response = await host.fetch(BASE + (editing ? "/edits" : "/generations"), {
        method: "POST",
        headers: { ...KEY, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: host.signal,
      });
      const { answer, message } = await read(response);
      if (!response.ok || (answer && answer.error)) throw new Error(message);
      const output = imageResult(answer);
      if (!output) throw new Error("SenseNova 没有返回图片。请先检查账户，再决定是否重新生成。");

      let bytes;
      if (output.base64) {
        bytes = Buffer.from(output.base64, "base64");
      } else if (output.url.startsWith("data:")) {
        bytes = Buffer.from(output.url.slice(output.url.indexOf(",") + 1), "base64");
      } else {
        host.progress("Downloading");
        const file = await host.fetch(output.url, { signal: host.signal });
        if (!file.ok) throw new Error(`Could not download SenseNova's picture (HTTP ${file.status})`);
        bytes = Buffer.from(await file.arrayBuffer());
      }
      await host.save(`sensenova-${Date.now()}.${extensionOf(bytes)}`, bytes);
      return { text: `Made it with ${model.title}:`, data: { model: id, size } };
    },
  },
];
