import type { Face } from './types'

// Lazy-loaded: ~10 MB of wasm + model on first use, then cached by the service worker.
const WASM = import.meta.env.BASE_URL + 'wasm' // bundled, version-locked to the npm package
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task'

type FL = import('@mediapipe/tasks-vision').FaceLandmarker
let landmarker: Promise<FL> | null = null

export function loadFaceLandmarker(): Promise<FL> {
  if (!landmarker) {
    landmarker = (async () => {
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision')
      const vision = await FilesetResolver.forVisionTasks(WASM)
      const mk = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'IMAGE', numFaces: 4, outputFaceBlendshapes: false, outputFacialTransformationMatrixes: false,
      })
      try { return await mk('GPU') } catch (e) { console.warn('GPU delegate failed, using CPU', e); return mk('CPU') }
    })().catch(e => { landmarker = null; throw e })
  }
  return landmarker
}

export async function detectFaces(img: ImageBitmap | HTMLCanvasElement | HTMLImageElement): Promise<Face[]> {
  const fl = await loadFaceLandmarker()
  await fl.setOptions({ runningMode: 'IMAGE' })
  // Detect on a downscaled canvas: reliable input type on Android, and faster.
  const k = Math.min(1, 1024 / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  const res = fl.detect(c)
  return (res.faceLandmarks ?? []).map(f => f.map(p => ({ x: p.x, y: p.y, z: p.z })))
}

// Landmark index groups (MediaPipe 478-point mesh)
export const IDX = {
  faceOval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  lipsOuter: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146],
  lipsInner: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95],
  leftEye: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
  rightEye: [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382],
  leftBrow: [70, 63, 105, 66, 107, 55, 65, 52, 53, 46],
  rightBrow: [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
  leftEyeUpper: [33, 246, 161, 160, 159, 158, 157, 173, 133],
  rightEyeUpper: [362, 398, 384, 385, 386, 387, 388, 466, 263],
  // single points
  noseTip: 1, noseBridge: 6, noseL: 48, noseR: 278, chin: 152, forehead: 10,
  leftEyeC: 468, rightEyeC: 473,
  leftCheek: 50, rightCheek: 280,
  jawL: 172, jawR: 397, cheekL: 234, cheekR: 454, cheekL2: 132, cheekR2: 361,
  mouthL: 61, mouthR: 291, lipTop: 0, lipBot: 17,
  leftUnderEye: [33, 7, 163, 144, 145, 153, 154, 155, 133, 112, 232, 231, 230, 229, 228, 31],
  rightUnderEye: [362, 382, 381, 380, 374, 373, 390, 249, 263, 261, 448, 449, 450, 451, 452, 453],
}
