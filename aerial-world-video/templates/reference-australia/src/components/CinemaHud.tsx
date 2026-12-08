import React, { useMemo } from "react";
import * as THREE from "three";
import { Img, Sequence, staticFile, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import { LoadedAusAssets } from "../dataLoader";
import {
  lerp,
  projectToScreen,
  shapeElevation,
  smoothstep,
  uvToWorldXZ,
} from "../geo";
import {
  DocFrameState,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
} from "../timeline";

interface Props {
  assets: LoadedAusAssets;
  state: DocFrameState;
}

const FONT_STACK =
  '"Noto Sans CJK SC", "Source Han Sans SC", "Source Han Sans CN", "Noto Sans SC", "WenQuanYi Micro Hei", sans-serif';

export const CinemaHud: React.FC<Props> = ({ assets, state }) => {
  const { places: placesDict } = assets.vectors;
  const { fps } = useVideoConfig();

  const camera = useMemo(() => {
    const cam = new THREE.PerspectiveCamera(
      state.camera.fov,
      VIDEO_WIDTH / VIDEO_HEIGHT,
      0.1,
      200
    );
    cam.position.set(...state.camera.pos);
    cam.lookAt(...state.camera.target);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    return cam;
  }, [state.camera.fov, state.camera.pos, state.camera.target]);

  const projectedPlaces = useMemo(() => {
    if (state.maxPhotoOpacity > 0.96 || state.endCredit.opacity > 0.9) return [];
    return state.places
      .map((cfg) => {
        const pl = placesDict[cfg.id];
        if (!pl) return null;
        const [x, z] = uvToWorldXZ(pl.u, pl.v);
        const y = shapeElevation(pl.elev) * state.elevationScale + 0.06;
        const p = projectToScreen(
          new THREE.Vector3(x, y, z),
          camera,
          VIDEO_WIDTH,
          VIDEO_HEIGHT
        );
        if (!p.visible) return null;
        // Safe HUD borders (avoid top header & bottom subtitle zone!)
        const edgeX = Math.min(p.x - 80, VIDEO_WIDTH - 80 - p.x) / 48;
        const edgeY = Math.min(p.y - 108, VIDEO_HEIGHT - 125 - p.y) / 42;
        const safeMult = Math.max(0, Math.min(1, Math.min(edgeX, edgeY)));
        const op = cfg.opacity * safeMult * (1 - state.maxPhotoOpacity);
        if (op <= 0.02) return null;
        return { ...cfg, zh: pl.zh, en: pl.en, x: p.x, y: p.y, opacity: op };
      })
      .filter(Boolean) as Array<{
      id: string;
      zh: string;
      en: string;
      x: number;
      y: number;
      opacity: number;
      highlight?: boolean;
      sublabel?: string;
    }>;
  }, [state.places, state.maxPhotoOpacity, state.endCredit.opacity, state.elevationScale, placesDict, camera]);

  const ecLineW = smoothstep(0.06, 0.45, state.endCredit.progress) * 320;
  const ecTextOp = smoothstep(0.08, 0.36, state.endCredit.progress);
  const ecSubOp = smoothstep(0.24, 0.56, state.endCredit.progress);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        fontFamily: FONT_STACK,
        overflow: "hidden",
      }}
    >
      {/* 1. Projected 3D Landmark & City Pins on Satellite Cloud Map */}
      {projectedPlaces.map((pl) => (
        <div
          key={pl.id}
          style={{
            position: "absolute",
            left: pl.x,
            top: pl.y,
            transform: "translate(-50%, -100%)",
            opacity: pl.opacity,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            whiteSpace: "nowrap",
          }}
        >
          <div
            style={{
              fontSize: pl.highlight ? 20 : 15,
              fontWeight: pl.highlight ? 700 : 600,
              color: pl.highlight ? "#ffe596" : "#f4f8ff",
              letterSpacing: "0.06em",
              textShadow: "0 2px 10px rgba(0,0,0,0.95), 0 0 5px rgba(0,0,0,0.95)",
              padding: pl.highlight ? "3px 11px" : "0px",
              borderRadius: 6,
              background: pl.highlight ? "rgba(8, 16, 28, 0.56)" : "transparent",
              border: pl.highlight ? "1px solid rgba(246,204,104,0.45)" : "none",
            }}
          >
            {pl.zh}
          </div>
          {pl.sublabel && (
            <div
              style={{
                marginTop: 3,
                fontSize: 12,
                fontWeight: 500,
                color: "#f4d27c",
                textShadow: "0 2px 8px rgba(0,0,0,0.95)",
              }}
            >
              {pl.sublabel}
            </div>
          )}
          <div
            style={{
              marginTop: 5,
              width: pl.highlight ? 10 : 7,
              height: pl.highlight ? 10 : 7,
              borderRadius: "50%",
              background: pl.highlight ? "#ffd96e" : "#ffffff",
              border: "1.5px solid rgba(255,255,255,0.9)",
              boxShadow: pl.highlight
                ? "0 0 14px rgba(255, 217, 110, 0.95)"
                : "0 0 6px rgba(0,0,0,0.85)",
            }}
          />
        </div>
      ))}

      {/* 2. Real-World Landmark & Cute Wildlife Fullscreen Cinema Cutaways */}
      {state.activePhotos.map((layer) => {
        const { event, opacity, progress } = layer;
        const scale = lerp(event.zoomFrom, event.zoomTo, progress);
        const panX = lerp(0, event.panX, progress);
        return (
          <div
            key={event.beatId}
            style={{
              position: "absolute",
              inset: 0,
              opacity,
              overflow: "hidden",
              background: "#060c15",
            }}
          >
            {event.type === "video" ? (
              <Sequence
                from={Math.round(event.start * fps)}
                durationInFrames={Math.max(1, Math.round((event.end - event.start) * fps))}
                layout="none"
              >
                <Video
                  src={staticFile(event.file)}
                  muted
                  trimBefore={Math.round((event.videoStart ?? 0) * fps)}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    transform: `scale(${scale.toFixed(4)}) translateX(${panX.toFixed(2)}%)`,
                    transformOrigin: "center center",
                  }}
                />
              </Sequence>
            ) : (
              <Img
                src={staticFile(event.file)}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${scale.toFixed(4)}) translateX(${panX.toFixed(2)}%)`,
                  transformOrigin: "center center",
                }}
              />
            )}
            {/* Soft cinema bottom/top scrim so captions & location plaque pop without hurting vibrant photography */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(180deg, rgba(6,10,18,0.42) 0%, rgba(6,10,18,0.0) 20%, rgba(6,10,18,0.0) 64%, rgba(5,9,16,0.78) 100%)",
              }}
            />

            {/* Elegant Bottom-Left Documentary Plaque (sits cleanly above subtitle band, never blocks animal faces!) */}
            <div
              style={{
                position: "absolute",
                left: 44,
                bottom: 102,
                transform: `translateY(${(1 - opacity) * 14}px)`,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
              }}
            >
              <div
                style={{
                  padding: "3px 12px",
                  borderRadius: 4,
                  background: "rgba(244, 201, 97, 0.92)",
                  color: "#111824",
                  fontSize: 12.5,
                  fontWeight: 700,
                  letterSpacing: "0.1em",
                  marginBottom: 8,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
                }}
              >
                {event.tag}
              </div>
              <div
                style={{
                  fontSize: 30,
                  fontWeight: 800,
                  color: "#ffffff",
                  letterSpacing: "0.06em",
                  textShadow: "0 3px 14px rgba(0,0,0,0.92)",
                  lineHeight: 1.15,
                }}
              >
                {event.title}
              </div>
              <div
                style={{
                  marginTop: 4,
                  fontSize: 14.5,
                  fontWeight: 500,
                  color: "rgba(236, 242, 252, 0.88)",
                  letterSpacing: "0.04em",
                  textShadow: "0 2px 10px rgba(0,0,0,0.95)",
                }}
              >
                {event.sub}
              </div>
            </div>
          </div>
        );
      })}

      {/* 3. Subtle Global Top/Bottom Cinema Scrim for Satellite Mode */}
      {state.maxPhotoOpacity < 0.98 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: 1 - state.maxPhotoOpacity,
            background:
              "linear-gradient(180deg, rgba(4,9,18,0.52) 0%, rgba(4,9,18,0.0) 18%, rgba(4,9,18,0.0) 76%, rgba(4,9,18,0.68) 100%)",
          }}
        />
      )}

      {/* 4. Prologue Grand Documentary Title ("航拍澳大利亚") */}
      {state.introTitleOpacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            opacity: state.introTitleOpacity,
            transform: `scale(${lerp(0.96, 1.02, state.introTitleOpacity).toFixed(4)})`,
          }}
        >
          <div
            style={{
              padding: "5px 18px",
              borderRadius: 999,
              background: "rgba(7, 15, 28, 0.56)",
              border: "1px solid rgba(244, 201, 97, 0.55)",
              color: "#f7d782",
              fontSize: 14,
              fontWeight: 600,
              letterSpacing: "0.26em",
              marginBottom: 18,
              backdropFilter: "blur(4px)",
            }}
          >
            SATELLITE CLOUD DOCUMENTARY · 卫星云图空中纪录片
          </div>
          <div
            style={{
              fontSize: 78,
              fontWeight: 900,
              letterSpacing: "0.18em",
              paddingLeft: "0.18em",
              background:
                "linear-gradient(180deg, #ffffff 0%, #fff3cf 55%, #f2c35a 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 8px 28px rgba(0,0,0,0.88))",
            }}
          >
            航拍澳大利亚
          </div>
          <div
            style={{
              width: 340,
              height: 2,
              marginTop: 14,
              marginBottom: 14,
              background:
                "linear-gradient(90deg, rgba(244,201,97,0) 0%, rgba(244,201,97,0.95) 50%, rgba(244,201,97,0) 100%)",
            }}
          />
          <div
            style={{
              fontSize: 20,
              fontWeight: 500,
              color: "rgba(242, 246, 255, 0.92)",
              letterSpacing: "0.28em",
              textShadow: "0 3px 14px rgba(0,0,0,0.95)",
            }}
          >
            AERIAL AUSTRALIA · 地标建筑与自然生灵
          </div>
        </div>
      )}

      {/* 5. Top-Left Minimalist Chapter Indicator ("航拍中国" signature corner stamp) */}
      {state.chapterBadgeOpacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            left: 38,
            top: 28,
            display: "flex",
            alignItems: "center",
            gap: 12,
            opacity: state.chapterBadgeOpacity,
          }}
        >
          <div
            style={{
              width: 4,
              height: 36,
              borderRadius: 2,
              background: "linear-gradient(180deg, #ffe699 0%, #e0a73c 100%)",
              boxShadow: "0 0 12px rgba(244,201,97,0.65)",
            }}
          />
          <div>
            <div
              style={{
                fontSize: 20,
                fontWeight: 700,
                color: "#ffffff",
                letterSpacing: "0.08em",
                textShadow: "0 2px 10px rgba(0,0,0,0.9)",
              }}
            >
              {state.chapterTitle}
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: "rgba(244, 212, 128, 0.88)",
                letterSpacing: "0.16em",
                marginTop: 2,
                textShadow: "0 2px 8px rgba(0,0,0,0.9)",
              }}
            >
              {state.chapterEn}
            </div>
          </div>
        </div>
      )}

      {/* 6. Top-Right Live Satellite Telemetry HUD (visible during orbital cloud-map flying) */}
      {state.telemetry.opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            right: 38,
            top: 30,
            opacity: state.telemetry.opacity,
            padding: "8px 16px",
            borderRadius: 8,
            background: "rgba(7, 14, 26, 0.62)",
            border: "1px solid rgba(130, 195, 255, 0.28)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            gap: 14,
            fontSize: 12.5,
            color: "#dcecff",
            letterSpacing: "0.08em",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#7fe6c5", fontWeight: 700 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "#5df2bd",
                boxShadow: "0 0 8px #5df2bd",
              }}
            />
            卫星云图
          </span>
          <span style={{ opacity: 0.35 }}>|</span>
          <span>
            {state.telemetry.latText} &nbsp; {state.telemetry.lonText}
          </span>
          <span style={{ opacity: 0.35 }}>|</span>
          <span style={{ color: "#f6d47a" }}>ALT {state.telemetry.altKm} km</span>
        </div>
      )}

      {/* 7. Cinema Synchronized Chinese Subtitles (Bottom Center) */}
      {state.subtitleText && state.endCredit.opacity < 0.4 && (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            bottom: 30,
            display: "flex",
            justifyContent: "center",
            textAlign: "center",
          }}
        >
          <div
            style={{
              padding: "7px 22px",
              borderRadius: 8,
              background: "rgba(5, 10, 18, 0.56)",
              backdropFilter: "blur(4px)",
              fontSize: 23,
              fontWeight: 600,
              color: "#fbfdff",
              letterSpacing: "0.06em",
              lineHeight: 1.4,
              textShadow: "0 2px 10px rgba(0,0,0,0.95)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            {state.subtitleText}
          </div>
        </div>
      )}

      {/* 8. Finale Co-Production End Credit Screen */}
      {(state.endCredit.opacity > 0.005 || state.endCredit.blackout > 0.005) && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              opacity: state.endCredit.opacity,
              background:
                "radial-gradient(ellipse at 50% 48%, rgba(10, 22, 40, 0.86) 0%, rgba(5, 9, 18, 0.96) 72%)",
              backdropFilter: "blur(6px)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              padding: "0 80px",
            }}
          >
            <div
              style={{
                opacity: ecTextOp,
                transform: `translateY(${(1 - ecTextOp) * 16}px)`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  padding: "5px 18px",
                  borderRadius: 999,
                  border: "1px solid rgba(244,201,97,0.45)",
                  background: "rgba(244,201,97,0.08)",
                  color: "#f4cf72",
                  fontSize: 13.5,
                  fontWeight: 600,
                  letterSpacing: "0.24em",
                  marginBottom: 22,
                }}
              >
                CO-PRODUCTION · 联合出品
              </div>

              <div
                style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: "#f2f6ff",
                  letterSpacing: "0.18em",
                  marginBottom: 22,
                }}
              >
                《航拍澳大利亚 · AERIAL AUSTRALIA》
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 18,
                }}
              >
                <span
                  style={{
                    fontSize: 46,
                    fontWeight: 900,
                    background:
                      "linear-gradient(135deg, #fff3c4 0%, #f4c961 52%, #d99b38 100%)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    filter: "drop-shadow(0 4px 18px rgba(244,201,97,0.3))",
                  }}
                >
                  Gemini 4 Neon
                </span>
                <span style={{ fontSize: 32, fontWeight: 300, color: "rgba(244,201,97,0.75)" }}>
                  ×
                </span>
                <span style={{ fontSize: 46, fontWeight: 900, color: "#ffffff" }}>
                  cancan
                </span>
              </div>

              <div
                style={{
                  marginTop: 22,
                  marginBottom: 20,
                  width: ecLineW,
                  height: 2,
                  background:
                    "linear-gradient(90deg, rgba(244,201,97,0) 0%, rgba(244,201,97,0.95) 50%, rgba(244,201,97,0) 100%)",
                }}
              />

              <div
                style={{
                  opacity: ecSubOp,
                  fontSize: 22,
                  fontWeight: 600,
                  color: "#f5ebd2",
                  letterSpacing: "0.14em",
                }}
              >
                由 Gemini 4 Neon 与 cancan 联合制作
              </div>
              <div
                style={{
                  opacity: ecSubOp * 0.72,
                  marginTop: 10,
                  fontSize: 14,
                  color: "rgba(205, 218, 236, 0.8)",
                  letterSpacing: "0.08em",
                }}
              >
                Three.js 3D 卫星云图引擎 · Remotion 全程代码生成 · AI 纪录片解说
              </div>
            </div>

            <div
              style={{
                position: "absolute",
                bottom: 28,
                opacity: ecSubOp * 0.72,
                fontSize: 12.5,
                color: "rgba(195, 210, 230, 0.75)",
                letterSpacing: "0.05em",
              }}
            >
              <div style={{ maxWidth: 1150, lineHeight: 1.6 }}>
                实景影像：Wikimedia Commons（CC0 / CC BY 2.0 / 2.5 / 3.0）· Mixkit Free License
                <br />
                鸣谢：Tim Astor · SIB technology · HypoMix · Gnangarra · Debra McDougall · Steelkamp · Fabian Mardi · Steven Penton
                <br />
                卫星影像与高程：Esri World Imagery · Mapzen Terrarium DEM · Natural Earth
              </div>
            </div>
          </div>

          {state.endCredit.blackout > 0.005 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "#03070e",
                opacity: state.endCredit.blackout,
              }}
            />
          )}
        </>
      )}

      {/* Intro gentle fade from deep space black */}
      {state.introFadeBlack > 0.005 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "#03070e",
            opacity: state.introFadeBlack,
          }}
        />
      )}
    </div>
  );
};
