import * as THREE from "three";
import { staticFile } from "remotion";
import { AusVectors } from "./types";

export interface LoadedAusAssets {
  satTexture: THREE.Texture;
  demTexture: THREE.Texture;
  vectors: AusVectors;
}

let cached: Promise<LoadedAusAssets> | null = null;

function loadTex(url: string, isData = false): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      url,
      (tex) => {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        if (isData) {
          tex.colorSpace = THREE.NoColorSpace;
          tex.generateMipmaps = false;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
        } else {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 8;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
        }
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

export function loadAusAssets(): Promise<LoadedAusAssets> {
  if (cached) return cached;
  cached = (async () => {
    const [satTexture, demTexture, vectors] = await Promise.all([
      loadTex(staticFile("data/australia_satellite.jpg"), false),
      loadTex(staticFile("data/australia_dem_16bit.png"), true),
      fetch(staticFile("data/australia_vectors.json")).then(
        (r) => r.json() as Promise<AusVectors>
      ),
    ]);
    return { satTexture, demTexture, vectors };
  })();
  return cached;
}
