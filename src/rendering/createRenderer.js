import { WebGLRenderer } from 'three'
export function createRenderer() {
  const renderer = new WebGLRenderer({ powerPreference: 'high-performance', antialias: false, stencil: false, depth: false })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.setSize(innerWidth, innerHeight)
  document.body.prepend(renderer.domElement)
  return renderer
}
