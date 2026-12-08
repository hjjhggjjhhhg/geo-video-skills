import { continueRender, delayRender, staticFile } from "remotion";

let fontsLoaded = false;

/**
 * Deterministically loads bundled SIL OFL 1.1 Simplified Chinese fonts from public/fonts/
 * using FontFace + staticFile + delayRender, preventing silent fallback to copyrighted
 * macOS/Windows system fonts (PingFang SC / Songti SC / Microsoft YaHei) and avoiding
 * webpack CSS `/fonts/...` resolution errors.
 */
export function ensureOpenSourceFontsLoaded() {
  if (fontsLoaded || typeof window === "undefined" || typeof FontFace === "undefined") {
    return;
  }
  fontsLoaded = true;
  const handle = delayRender("Loading SIL OFL 1.1 Noto Serif SC / Noto Sans SC / LXGW WenKai fonts");

  const specs: Array<{ family: string; file: string; weight: string }> = [
    { family: "Noto Serif SC", file: "fonts/NotoSerifSC-Regular.otf", weight: "400" },
    { family: "Noto Serif SC", file: "fonts/NotoSerifSC-Bold.otf", weight: "700" },
    { family: "Noto Serif SC", file: "fonts/NotoSerifSC-Bold.otf", weight: "800" },
    { family: "Noto Serif SC", file: "fonts/NotoSerifSC-Bold.otf", weight: "900" },
    { family: "Noto Sans SC", file: "fonts/NotoSansSC-Regular.otf", weight: "400" },
    { family: "Noto Sans SC", file: "fonts/NotoSansSC-Medium.otf", weight: "500" },
    { family: "Noto Sans SC", file: "fonts/NotoSansSC-Medium.otf", weight: "600" },
    { family: "Noto Sans SC", file: "fonts/NotoSansSC-Medium.otf", weight: "700" },
    { family: "Noto Sans SC", file: "fonts/NotoSansSC-Medium.otf", weight: "800" },
    { family: "LXGW WenKai", file: "fonts/LXGWWenKai-Regular.ttf", weight: "400" },
    { family: "LXGW WenKai", file: "fonts/LXGWWenKai-Regular.ttf", weight: "700" },
  ];

  Promise.all(
    specs.map(async (s) => {
      try {
        const face = new FontFace(s.family, `url(${staticFile(s.file)})`, { weight: s.weight, style: "normal" });
        const loaded = await face.load();
        document.fonts.add(loaded);
      } catch {
        // Optional font file not present in public/fonts/; continue with remaining open-source fonts.
      }
    })
  )
    .then(() => document.fonts.ready)
    .catch((err) => {
      console.error("Font loading warning:", err);
    })
    .finally(() => {
      continueRender(handle);
    });
}
