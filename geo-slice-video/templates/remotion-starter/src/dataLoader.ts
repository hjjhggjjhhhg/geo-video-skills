import * as THREE from "three";
import { staticFile } from "remotion";
import { RegionVectors } from "./types";

export interface LoadedRegionAssets {
  satTexture: THREE.Texture;
  polTexture: THREE.Texture;
  demTexture: THREE.Texture;
  zonesTexture: THREE.Texture;
  demGrid: Float32Array;
  vectors: RegionVectors;
}

let cachedPromise: Promise<LoadedRegionAssets> | null = null;

function loadTexture(url: string, isData = false): Promise<THREE.Texture> {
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

export function loadRegionAssets(): Promise<LoadedRegionAssets> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    const [satTexture, polTexture, demTexture, zonesTexture, demBuf, vectors] =
      await Promise.all([
        loadTexture(staticFile("data/region_satellite.jpg"), false),
        loadTexture(staticFile("data/region_political.png"), false),
        loadTexture(staticFile("data/region_dem_16bit.png"), true),
        loadTexture(staticFile("data/region_zones.png"), true),
        fetch(staticFile("data/region_dem_float.bin")).then((r) => r.arrayBuffer()),
        fetch(staticFile("data/region_vectors.json")).then(
          (r) => r.json() as Promise<RegionVectors>
        ),
      ]);

    return {
      satTexture,
      polTexture,
      demTexture,
      zonesTexture,
      demGrid: new Float32Array(demBuf),
      vectors,
    };
  })();
  return cachedPromise;
}
