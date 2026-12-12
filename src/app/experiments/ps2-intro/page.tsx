"use client"

import dynamic from "next/dynamic"
import { preload } from "react-dom"

import { CONCRETE_TEXTURE, ENVIRONMENT_HDR } from "./assets"

// Three.js decoder modules require browser URLs during initialization.
const Scene = dynamic(() => import("./Scene"), { ssr: false })

export default function Page() {
  // Start the downloads from the HTML, while the 3D code is still on its way.
  // three's loaders fetch with anonymous CORS, so the preloads must match.
  preload(CONCRETE_TEXTURE, { as: "image", crossOrigin: "anonymous" })
  preload(ENVIRONMENT_HDR, { as: "fetch", crossOrigin: "anonymous" })
  return <Scene />
}
