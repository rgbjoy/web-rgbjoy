'use client'

import { useFrame, useLoader } from '@react-three/fiber/legacy'
import { useEffect, useMemo, useRef } from 'react'
import {
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'

import { stepGesture, type HandGestureState } from './gesture'
import { MOTION, type ScrollBridge } from './tuning'

const MODEL_URL = '/models/hand/hand.glb'
/** Generous iPad-scale hand so the cut wrist stays cleanly below the bottom edge at every stroke height. */
const MODEL_SCALE = 13.5
/** Rest pose in model space: fingers extend along -Z, palm faces +X, thumb sits on +Y. */
const PALM_NORMAL = new Vector3(1, 0, 0)
const DEG = Math.PI / 180

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'] as const
type Finger = (typeof FINGERS)[number]
type Segment = 'Metacarpal' | 'Proximal' | 'Intermediate' | 'Distal'

const FINGER_SEGMENTS: ReadonlyArray<readonly [Segment, number]> = [
  ['Proximal', 1],
  ['Intermediate', 1.1],
  ['Distal', 0.7],
]

/** Skin pad offset in front of `Index_Tip_L` at `MODEL_SCALE`, measured directly from hand.glb. */
const TIP_PAD_RADIUS = 0.044
/** Subtle pad compression into the glass when pushing so the curved fingertip flattens flush. */
const PRESS_FLATTEN = 0.024

/** Resting horizontal position of the index fingertip on the glass plane (world units). */
const BASE_TIP_X = -0.02

/**
 * Turns model space into screen space:
 * - model +X (palm normal) -> world +Z (palm faces the viewer inside the glass)
 * - model +Y (thumb side)  -> world -X (left)
 * - model +Z (wrist)       -> world -Y (down, entering from below the viewport)
 */
const PALM_TO_VIEWER = (() => {
  const toWorld = new Matrix4().makeBasis(
    new Vector3(0, 0, 1),
    new Vector3(-1, 0, 0),
    new Vector3(0, -1, 0),
  )
  return new Quaternion().setFromRotationMatrix(toWorld)
})()

const BASE_PITCH = 18 * DEG
const BASE_ROLL = -7 * DEG
const THUMB_TARGET_FROM_PALM = 0.02

type Joint = {
  bone: Object3D
  rest: Quaternion
  axis: Vector3
  share: number
  finger: Finger | 'Thumb'
  segment: Segment
  thumbTip?: boolean
}

function rigJoints(root: Object3D): Joint[] {
  root.updateMatrixWorld(true)
  const joints: Joint[] = []
  const position = (name: string) =>
    root.getObjectByName(name)?.getWorldPosition(new Vector3()) ?? new Vector3()

  const add = (
    name: string,
    finger: Joint['finger'],
    segment: Segment,
    share: number,
    toward?: Vector3,
    thumbTip = false,
  ) => {
    const bone = root.getObjectByName(name)
    const next = bone?.children[0]
    if (!bone || !next) return
    const from = bone.getWorldPosition(new Vector3())
    const along = next.getWorldPosition(new Vector3()).sub(from).normalize()
    const bend = toward ? toward.clone().sub(from).projectOnPlane(along) : PALM_NORMAL
    const toBone = bone.getWorldQuaternion(new Quaternion()).invert()
    const axis = along.clone().cross(bend).normalize().applyQuaternion(toBone)
    joints.push({
      bone,
      rest: bone.quaternion.clone(),
      axis: thumbTip ? axis.negate() : axis,
      share,
      finger,
      segment,
      thumbTip,
    })
  }

  for (const finger of FINGERS) {
    for (const [segment, share] of FINGER_SEGMENTS) {
      add(`${finger}_${segment}_L`, finger, segment, share)
    }
  }

  const palm = position('Middle_Metacarpal_L')
    .add(position('Middle_Proximal_L'))
    .multiplyScalar(0.5)
    .addScaledVector(PALM_NORMAL, THUMB_TARGET_FROM_PALM)

  add('Thumb_Metacarpal_L', 'Thumb', 'Metacarpal', 0.5, palm)
  add('Thumb_Proximal_L', 'Thumb', 'Proximal', 1, palm)
  add('Thumb_Distal_L', 'Thumb', 'Distal', 1, palm, true)

  return joints
}

const OTHER_CURLS: Record<Exclude<Finger, 'Index'>, number> = {
  Middle: 68,
  Ring: 74,
  Little: 80,
}

const FINGER_BREATH_PHASE: Record<Exclude<Finger, 'Index'>, number> = {
  Middle: 0,
  Ring: 0.78,
  Little: 1.65,
}

/**
 * Three incommensurate low-frequency waves summed and normalized to [-1, 1].
 * Produces slow, non-repeating organic human postural drift with zero allocations.
 */
function organicWave(
  t: number,
  f1: number,
  f2: number,
  f3: number,
  p1: number,
  p2: number,
  p3: number,
): number {
  return (
    Math.sin(t * f1 + p1) * 0.5 +
    Math.sin(t * f2 + p2) * 0.32 +
    Math.sin(t * f3 + p3) * 0.18
  )
}

type HandRigProps = {
  glassZ: number
  scrollBridge: React.RefObject<ScrollBridge>
  gesture: React.RefObject<HandGestureState>
  reducedMotion: boolean
  onReady: () => void
}

export function HandRig({
  glassZ,
  scrollBridge,
  gesture,
  reducedMotion,
  onReady,
}: HandRigProps) {
  const gltf = useLoader(GLTFLoader, MODEL_URL)
  const rootRef = useRef<Group>(null)
  const poseGroupRef = useRef<Group>(null)
  const readyRef = useRef(false)
  const lastTotalScrollRef = useRef<number | null>(null)
  const velocityRef = useRef(0)
  const lastTapContactRef = useRef(0)

  const turn = useMemo(() => new Quaternion(), [])
  const qPitch = useMemo(() => new Quaternion(), [])
  const qRoll = useMemo(() => new Quaternion(), [])
  const qYaw = useMemo(() => new Quaternion(), [])
  const tipWorld = useMemo(() => new Vector3(), [])
  const axisX = useMemo(() => new Vector3(1, 0, 0), [])
  const axisY = useMemo(() => new Vector3(0, 1, 0), [])
  const axisZ = useMemo(() => new Vector3(0, 0, 1), [])

  const { model, joints, tipBone, material } = useMemo(() => {
    const cloned = cloneSkeleton(gltf.scene)
    const mat = new MeshStandardMaterial({
      color: '#c2c2c0',
      roughness: 0.72,
      metalness: 0,
    })
    cloned.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.material = mat
      object.castShadow = true
      object.receiveShadow = true
      object.frustumCulled = false
    })
    return {
      model: cloned,
      joints: rigJoints(cloned),
      tipBone: cloned.getObjectByName('Index_Tip_L'),
      material: mat,
    }
  }, [gltf])

  useEffect(() => () => material.dispose(), [material])

  useFrame(
    (_, delta) => {
      const root = rootRef.current
      const poseGroup = poseGroupRef.current
      if (!root || !poseGroup) return

      // Read monotonic scroll position from the Lenis bridge without mutating the prop.
      const bridge = scrollBridge.current
      const prevTotal = lastTotalScrollRef.current ?? bridge.totalScroll
      const scrollDelta = bridge.totalScroll - prevTotal
      lastTotalScrollRef.current = bridge.totalScroll

      const clampedDt = Math.min(Math.max(delta, 1 / 240), 0.1)
      if (Math.abs(scrollDelta) > 0.01) {
        const instVelocity = scrollDelta / clampedDt
        velocityRef.current = velocityRef.current * 0.45 + instVelocity * 0.55
      } else {
        velocityRef.current *= Math.exp(-18 * clampedDt)
        if (Math.abs(velocityRef.current) < 1) velocityRef.current = 0
      }

      const now = performance.now()
      const activeInput = now - bridge.lastInputMs < 180

      const g = stepGesture(
        gesture.current,
        {
          scrollDelta,
          scrollVelocity: velocityRef.current,
          inputSeq: bridge.inputSeq,
          inputDistance: bridge.inputDistance,
          activeInput,
          isTouching: bridge.isTouching,
          pointerX: bridge.pointerX,
          pointerY: bridge.pointerY,
          pointerActive: bridge.pointerActive,
          reducedMotion,
          tapSeq: bridge.tapSeq,
          tapX: bridge.tapX - BASE_TIP_X,
          tapY: bridge.tapY,
        },
        delta,
        {
          idleDepth: MOTION.idleDepth,
          repositionDepth: MOTION.repositionDepth,
          strokeHalfRange: MOTION.strokeHalfRange,
          pointerFollow: MOTION.pointerFollow,
        },
      )

      if (g.tapContactSeq !== lastTapContactRef.current) {
        lastTapContactRef.current = g.tapContactSeq
        bridge.onTapContact?.(g.tapContactSeq)
      }

      const t = g.clock
      const live = reducedMotion ? 0 : 1
      // Strictly zero position sway while touching/landing so the fingertip pad stays welded
      // 1:1 to the text; ramps smoothly in as the hand separates behind the frosted glass.
      const depthClear = Math.min(1, Math.max(0, (g.depth - 0.04) / 0.22))
      const offGlass = depthClear * depthClear * (3 - 2 * depthClear) * live
      // Subtle postural & tendon life continues even while touching (pivoting around the
      // locked fingertip pad in step 3, so the palm breathes without ever sliding the pad).
      const alive = (0.38 + 0.62 * offGlass) * live

      // Layered non-repeating micro-motions across axes & joints — like a real hand held in air.
      const driftX = organicWave(t, 0.31, 0.67, 1.29, 0.4, 2.1, 4.7)
      const driftY = organicWave(t, 0.27, 0.61, 1.13, 1.8, 0.3, 3.5)
      const driftZ = organicWave(t, 0.23, 0.53, 0.97, 2.9, 5.1, 1.2)
      const wristRoll = organicWave(t, 0.37, 0.79, 1.41, 0.9, 3.8, 2.2)
      const wristYaw = organicWave(t, 0.29, 0.71, 1.33, 4.2, 1.4, 0.6)
      const wristPitch = organicWave(t, 0.33, 0.64, 1.21, 2.3, 4.9, 3.1)
      const thumbDrift = organicWave(t, 0.41, 0.83, 1.51, 1.1, 2.7, 5.4)
      const indexDrift = organicWave(t, 0.47, 0.89, 1.63, 3.4, 0.8, 2.9)

      // 1. Pose each finger joint for a natural palm-facing pointing & scrolling hand.
      for (const joint of joints) {
        let angleDeg = 0
        if (joint.finger === 'Index') {
          const engage = g.pointAmount
          // Pointer reaches straight forward toward the pane; distal pad flattens gently on press.
          if (joint.segment === 'Proximal') {
            angleDeg =
              17 +
              8 * engage +
              4.2 * g.press -
              5 * g.repositionArc +
              1.2 * g.dragDir +
              indexDrift * 1.8 * alive
          } else if (joint.segment === 'Intermediate') {
            angleDeg =
              15 -
              5.5 * engage +
              2.5 * g.press +
              4 * g.repositionArc -
              1.5 * g.dragDir +
              (indexDrift * 1.6 + driftY * 0.9) * alive
          } else {
            // Distal joint slightly hyper-extends against the rigid glass when pushing.
            angleDeg =
              8 -
              6 * engage -
              11.5 * g.press +
              3.5 * g.repositionArc -
              2.6 * g.dragDir +
              indexDrift * 1.1 * offGlass
          }
        } else if (joint.finger === 'Thumb') {
          if (joint.thumbTip) {
            angleDeg = -4 - 2 * g.press + thumbDrift * 2.4 * alive
          } else if (joint.segment === 'Metacarpal') {
            angleDeg = -9 + 2 * g.pointAmount + (thumbDrift * 3.2 + wristYaw * 1.4) * alive
          } else {
            angleDeg =
              4 +
              3 * g.pointAmount +
              2 * g.repositionArc +
              (thumbDrift * 3.6 + driftZ * 1.4) * alive
          }
        } else {
          // Middle, ring, and little fingers stay softly tucked into the palm behind the frost,
          // each breathing and shifting subtly at its own phase like real tendons.
          const base = OTHER_CURLS[joint.finger]
          const phase = FINGER_BREATH_PHASE[joint.finger]
          const ripple =
            organicWave(
              t,
              0.43 + phase * 0.05,
              0.87 + phase * 0.07,
              1.47,
              phase,
              phase * 2.3 + 1.1,
              phase * 3.7,
            ) *
            4.8 *
            alive
          const openAtIdle = -9 * (1 - g.pointAmount)
          const repoRelax = -5 * g.repositionArc
          const shearLag = -2.2 * g.dragDir
          angleDeg = (base + openAtIdle + repoRelax + shearLag + ripple) * joint.share
        }

        joint.bone.quaternion
          .copy(joint.rest)
          .multiply(turn.setFromAxisAngle(joint.axis, angleDeg * DEG))
      }

      // 2. Apply organic wrist pitch, roll, and yaw around the base palm-facing pose.
      const strokeNormY = g.fingerY / Math.max(MOTION.strokeHalfRange, 0.15)
      const pitch =
        BASE_PITCH +
        strokeNormY * 4.5 * DEG +
        g.dragDir * 2.8 * DEG -
        g.repositionArc * 4.5 * DEG +
        g.pointerLeanY * 2.6 * DEG * offGlass +
        wristPitch * 2.1 * DEG * alive
      // Reaching sideways for a tap leans the wrist toward the control a little.
      const roll =
        BASE_ROLL -
        g.strokeX * 5.5 * DEG -
        g.reachX * 9 * DEG +
        g.repositionArc * 3.5 * DEG +
        wristRoll * 2.8 * DEG * alive
      const yaw =
        g.strokeX * 6 * DEG +
        g.reachX * 10 * DEG +
        wristYaw * 3.2 * DEG * alive

      qPitch.setFromAxisAngle(axisX, pitch)
      qRoll.setFromAxisAngle(axisZ, roll)
      qYaw.setFromAxisAngle(axisY, yaw)
      poseGroup.quaternion.copy(qRoll).multiply(qYaw).multiply(qPitch).multiply(PALM_TO_VIEWER)

      // 3. Measure the posed fingertip in world space and align the hand so the finger pad
      //    kisses `glassZ` with sub-millimetre accuracy when `g.depth === 0`.
      root.position.set(0, 0, 0)
      root.updateMatrixWorld(true)

      if (tipBone) {
        tipBone.getWorldPosition(tipWorld)
        const targetX =
          BASE_TIP_X + g.strokeX * MOTION.pointerFollow + g.reachX + driftX * 0.055 * offGlass
        const targetY = g.fingerY + driftY * 0.038 * offGlass
        const idleDepthBreath = driftZ * 0.052 * offGlass
        const targetZ =
          glassZ - Math.max(0, g.depth + idleDepthBreath) - TIP_PAD_RADIUS + g.press * PRESS_FLATTEN

        root.position.set(
          targetX - tipWorld.x,
          targetY - tipWorld.y,
          targetZ - tipWorld.z,
        )
        root.updateMatrixWorld(true)
      }

      if (!readyRef.current) {
        readyRef.current = true
        onReady()
      }
    },
    { priority: 1 },
  )

  return (
    <group ref={rootRef}>
      <group ref={poseGroupRef} scale={MODEL_SCALE}>
        <primitive object={model} />
      </group>
    </group>
  )
}
