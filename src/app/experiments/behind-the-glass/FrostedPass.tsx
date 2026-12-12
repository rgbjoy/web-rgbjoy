'use client'

import { useFrame, useThree } from '@react-three/fiber/legacy'
import { useEffect, useRef } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  DepthFormat,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three'

import blurFrag from './blur.frag'
import extractStratumFrag from './extractStratum.frag'
import frostedCompositeFrag from './frostedComposite.frag'
import type { HandGestureState } from './gesture'
import { LOOK } from './tuning'

/** Depth knots (world units behind the glass plane) for the 5 frosted strata. */
const DEPTH_KNOTS = [0.0, 0.14, 0.36, 0.68, 1.15] as const

/** Film grain re-seeds at 24fps so it breathes like analog film rather than static. */
const GRAIN_FPS = 24

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`

function hexToRgbVec(hex: string, out = new Vector3()): Vector3 {
  const value = Number.parseInt(hex.slice(1), 16)
  return out.set(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255)
}

function makeTarget(type: typeof HalfFloatType | typeof UnsignedByteType, name: string) {
  const target = new WebGLRenderTarget(1, 1, {
    type,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  })
  target.texture.name = name
  return target
}

type PassResources = {
  sceneTarget: WebGLRenderTarget
  quarterScratch: WebGLRenderTarget
  eighthScratch: WebGLRenderTarget
  ping: WebGLRenderTarget[]
  pong: WebGLRenderTarget[]
  quadScene: Scene
  quadMesh: Mesh
  quadCamera: OrthographicCamera
  extractMaterial: ShaderMaterial
  blurMaterial: ShaderMaterial
  compositeMaterial: ShaderMaterial
  clearColor: Color
}

type FrostedPassProps = {
  glassZ: number
  gesture: React.RefObject<HandGestureState>
  frozen: boolean
}

export function FrostedPass({ glassZ, gesture, frozen }: FrostedPassProps) {
  const { gl } = useThree()
  const resources = useRef<PassResources | null>(null)
  const drawingSize = useRef(new Vector2())
  const clock = useRef(0)

  useEffect(() => {
    const floatType = gl.extensions.has('EXT_color_buffer_float')
      ? HalfFloatType
      : UnsignedByteType

    const initialSize = gl.getDrawingBufferSize(new Vector2())
    const initW = Math.max(1, initialSize.x)
    const initH = Math.max(1, initialSize.y)

    const sceneTarget = new WebGLRenderTarget(initW, initH, {
      type: floatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
      depthBuffer: true,
      stencilBuffer: false,
    })
    sceneTarget.texture.name = 'BehindTheGlass scene'
    const depthTexture = new DepthTexture(initW, initH, UnsignedIntType)
    depthTexture.format = DepthFormat
    depthTexture.minFilter = NearestFilter
    depthTexture.magFilter = NearestFilter
    sceneTarget.depthTexture = depthTexture

    const quarterScratch = makeTarget(floatType, 'BehindTheGlass quarter scratch')
    const eighthScratch = makeTarget(floatType, 'BehindTheGlass eighth scratch')
    const ping = DEPTH_KNOTS.map((_, i) => makeTarget(floatType, `BehindTheGlass ping ${i}`))
    const pong = DEPTH_KNOTS.map((_, i) => makeTarget(floatType, `BehindTheGlass pong ${i}`))

    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    )
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2))

    const extractMaterial = new ShaderMaterial({
      uniforms: {
        uScene: { value: sceneTarget.texture },
        uDepth: { value: depthTexture },
        uTexel: { value: new Vector2(1, 1) },
        uBoxFilter: { value: 0 },
        uNear: { value: 0.1 },
        uFar: { value: 20 },
        uCameraZ: { value: 5 },
        uGlassZ: { value: glassZ },
        uBlurScale: { value: LOOK.blurScale },
        uHaze: { value: LOOK.haze },
        uMinDensity: { value: LOOK.deepDensity },
        uContactShade: { value: LOOK.contactShade },
        uBandPrev: { value: 0 },
        uBandCenter: { value: 0 },
        uBandNext: { value: 0.14 },
        uIsFirst: { value: 1 },
        uIsLast: { value: 0 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: extractStratumFrag,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    })

    const blurMaterial = new ShaderMaterial({
      uniforms: {
        uSource: { value: null },
        uStep: { value: new Vector2(0, 0) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: blurFrag,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    })

    const compositeMaterial = new ShaderMaterial({
      uniforms: {
        uStratum0: { value: pong[0].texture },
        uStratum1: { value: pong[1].texture },
        uStratum2: { value: pong[2].texture },
        uStratum3: { value: pong[3].texture },
        uStratum4: { value: pong[4].texture },
        uResolution: { value: new Vector2(1, 1) },
        uFrame: { value: 0 },
        uGrainSize: { value: 1 },
        uPress: { value: 0 },
        uGlassTop: { value: hexToRgbVec(LOOK.glassTop) },
        uGlassBottom: { value: hexToRgbVec(LOOK.glassBottom) },
        uInkDark: { value: hexToRgbVec(LOOK.inkDark) },
        uInkLight: { value: hexToRgbVec(LOOK.inkLight) },
        uContactTone: { value: hexToRgbVec(LOOK.contactTone) },
        uFrost: { value: LOOK.frost },
        uRefraction: { value: LOOK.refraction },
        uContactBoost: { value: LOOK.contactBoost },
        uGrain: { value: LOOK.grain },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: frostedCompositeFrag,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    })

    const quadScene = new Scene()
    const quadMesh = new Mesh(geometry, compositeMaterial)
    quadMesh.frustumCulled = false
    quadScene.add(quadMesh)

    resources.current = {
      sceneTarget,
      quarterScratch,
      eighthScratch,
      ping,
      pong,
      quadScene,
      quadMesh,
      quadCamera: new OrthographicCamera(),
      extractMaterial,
      blurMaterial,
      compositeMaterial,
      clearColor: new Color(),
    }

    return () => {
      resources.current = null
      quadScene.remove(quadMesh)
      geometry.dispose()
      extractMaterial.dispose()
      blurMaterial.dispose()
      compositeMaterial.dispose()
      depthTexture.dispose()
      sceneTarget.dispose()
      quarterScratch.dispose()
      eighthScratch.dispose()
      for (const target of ping) target.dispose()
      for (const target of pong) target.dispose()
    }
  }, [gl, glassZ])

  useFrame(
    ({ gl: renderer, scene, camera }, delta) => {
      const pass = resources.current
      if (!pass || !(camera instanceof PerspectiveCamera)) {
        renderer.render(scene, camera)
        return
      }

      renderer.getDrawingBufferSize(drawingSize.current)
      const width = Math.max(1, drawingSize.current.x)
      const height = Math.max(1, drawingSize.current.y)
      const dpr = Math.max(1, renderer.getPixelRatio())
      const cssW = width / dpr
      const cssH = height / dpr

      // Size full-res scene + stratum 0 in device pixels, and coarser frost strata in
      // CSS-pixel ratios so physical blur radii match identically across 1x and Retina DPRs.
      const stratumSizes: [number, number][] = [
        [width, height],
        [Math.max(1, Math.ceil(cssW / 1.5)), Math.max(1, Math.ceil(cssH / 1.5))],
        [Math.max(1, Math.ceil(cssW / 3.5)), Math.max(1, Math.ceil(cssH / 3.5))],
        [Math.max(1, Math.ceil(cssW / 7.5)), Math.max(1, Math.ceil(cssH / 7.5))],
        [Math.max(1, Math.ceil(cssW / 15)), Math.max(1, Math.ceil(cssH / 15))],
      ]

      if (pass.sceneTarget.width !== width || pass.sceneTarget.height !== height) {
        if (pass.sceneTarget.depthTexture) {
          pass.sceneTarget.depthTexture.dispose()
          pass.sceneTarget.depthTexture.image.width = width
          pass.sceneTarget.depthTexture.image.height = height
          pass.sceneTarget.depthTexture.needsUpdate = true
        }
        pass.sceneTarget.setSize(width, height)
      }
      const [qW, qH] = stratumSizes[2]
      if (pass.quarterScratch.width !== qW || pass.quarterScratch.height !== qH) {
        pass.quarterScratch.setSize(qW, qH)
      }
      const [eW, eH] = stratumSizes[3]
      if (pass.eighthScratch.width !== eW || pass.eighthScratch.height !== eH) {
        pass.eighthScratch.setSize(eW, eH)
      }
      for (let i = 0; i < stratumSizes.length; i++) {
        const [sw, sh] = stratumSizes[i]
        if (pass.ping[i].width !== sw || pass.ping[i].height !== sh) {
          pass.ping[i].setSize(sw, sh)
          pass.pong[i].setSize(sw, sh)
        }
      }

      if (!frozen) clock.current += Math.min(delta, 0.1)

      const prevTarget = renderer.getRenderTarget()
      const prevAlpha = renderer.getClearAlpha()
      renderer.getClearColor(pass.clearColor)
      const prevBackground = scene.background

      // 1. Render the 3D hand with transparent background and hardware depth texture.
      scene.background = null
      renderer.setRenderTarget(pass.sceneTarget)
      renderer.setClearColor(0x000000, 0)
      renderer.clear(true, true, false)
      renderer.render(scene, camera)
      scene.background = prevBackground

      const runBlur = (
        src: WebGLRenderTarget,
        dst: WebGLRenderTarget,
        stepX: number,
        stepY: number,
      ) => {
        pass.quadMesh.material = pass.blurMaterial
        pass.blurMaterial.uniforms.uSource.value = src.texture
        pass.blurMaterial.uniforms.uStep.value.set(stepX, stepY)
        renderer.setRenderTarget(dst)
        renderer.render(pass.quadScene, pass.quadCamera)
      }

      // 2. Extract and blur each depth stratum.
      const extract = pass.extractMaterial.uniforms
      extract.uNear.value = camera.near
      extract.uFar.value = camera.far
      extract.uCameraZ.value = camera.position.z
      extract.uGlassZ.value = glassZ
      extract.uBlurScale.value = LOOK.blurScale
      extract.uHaze.value = LOOK.haze
      extract.uMinDensity.value = LOOK.deepDensity
      extract.uContactShade.value = LOOK.contactShade
      extract.uTexel.value.set(1 / width, 1 / height)

      const extractInto = (index: number, dst: WebGLRenderTarget, boxFilter: boolean) => {
        extract.uBandPrev.value = index > 0 ? DEPTH_KNOTS[index - 1] : -1
        extract.uBandCenter.value = DEPTH_KNOTS[index]
        extract.uBandNext.value =
          index < DEPTH_KNOTS.length - 1 ? DEPTH_KNOTS[index + 1] : DEPTH_KNOTS[index] + 1
        extract.uIsFirst.value = index === 0 ? 1 : 0
        extract.uIsLast.value = index === DEPTH_KNOTS.length - 1 ? 1 : 0
        extract.uBoxFilter.value = boxFilter ? 1 : 0
        extract.uTexel.value.set(0.5 / dst.width, 0.5 / dst.height)

        pass.quadMesh.material = pass.extractMaterial
        renderer.setRenderTarget(dst)
        renderer.render(pass.quadScene, pass.quadCamera)
      }

      // Stratum 0 (contact): crisp with subtle 0.7 CSS px micro-frost antialiasing.
      extractInto(0, pass.pong[0], false)
      const s0Step = 0.7 * dpr
      runBlur(pass.pong[0], pass.ping[0], s0Step / width, 0)
      runBlur(pass.ping[0], pass.pong[0], 0, s0Step / height)

      // Stratum 1 (very near glass): gentle soft focus (~4 CSS px).
      extractInto(1, pass.pong[1], true)
      {
        const [w1, h1] = stratumSizes[1]
        runBlur(pass.pong[1], pass.ping[1], 1.25 / w1, 0)
        runBlur(pass.ping[1], pass.pong[1], 0, 1.25 / h1)
      }

      // Stratum 2 (mid-close): smooth frosted blur (~14 CSS px).
      extractInto(2, pass.pong[2], true)
      {
        const [w2, h2] = stratumSizes[2]
        for (let iter = 0; iter < 2; iter++) {
          runBlur(pass.pong[2], pass.ping[2], 1.35 / w2, 0)
          runBlur(pass.ping[2], pass.pong[2], 0, 1.35 / h2)
        }
      }

      // Stratum 3 (mid-far palm): extract at 1/3.5, pyramid-blur to 1/7.5 (~30 CSS px).
      extractInto(3, pass.quarterScratch, true)
      {
        const [w3, h3] = stratumSizes[3]
        runBlur(pass.quarterScratch, pass.ping[3], 1.15 / qW, 0)
        runBlur(pass.ping[3], pass.pong[3], 0, 1.15 / h3)
        for (let iter = 0; iter < 2; iter++) {
          runBlur(pass.pong[3], pass.ping[3], 1.45 / w3, 0)
          runBlur(pass.ping[3], pass.pong[3], 0, 1.45 / h3)
        }
      }

      // Stratum 4 (deep fog): extract at 1/3.5, pyramid-downsample through 1/7.5 to 1/15 (~64 CSS px).
      extractInto(4, pass.quarterScratch, true)
      {
        const [w4, h4] = stratumSizes[4]
        runBlur(pass.quarterScratch, pass.eighthScratch, 1.2 / qW, 0)
        runBlur(pass.eighthScratch, pass.pong[4], 0, 1.2 / eH)
        for (let iter = 0; iter < 2; iter++) {
          runBlur(pass.pong[4], pass.ping[4], 1.55 / w4, 0)
          runBlur(pass.ping[4], pass.pong[4], 0, 1.55 / h4)
        }
      }

      // 3. Final monochrome frosted glass composite to screen.
      const comp = pass.compositeMaterial.uniforms
      comp.uResolution.value.set(width, height)
      comp.uFrame.value = Math.floor(clock.current * GRAIN_FPS) % 997
      comp.uGrainSize.value = dpr
      comp.uPress.value = gesture.current.press
      hexToRgbVec(LOOK.glassTop, comp.uGlassTop.value)
      hexToRgbVec(LOOK.glassBottom, comp.uGlassBottom.value)
      hexToRgbVec(LOOK.inkDark, comp.uInkDark.value)
      hexToRgbVec(LOOK.inkLight, comp.uInkLight.value)
      hexToRgbVec(LOOK.contactTone, comp.uContactTone.value)
      comp.uFrost.value = LOOK.frost
      comp.uRefraction.value = LOOK.refraction
      comp.uContactBoost.value = LOOK.contactBoost
      comp.uGrain.value = LOOK.grain

      pass.quadMesh.material = pass.compositeMaterial
      renderer.setRenderTarget(prevTarget)
      renderer.setClearColor(pass.clearColor, prevAlpha)
      renderer.render(pass.quadScene, pass.quadCamera)
    },
    { phase: 'render' },
  )

  return null
}
