export default {
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/')
          if (!normalized.includes('/node_modules/')) return
          if (normalized.includes('/node_modules/three/') || normalized.includes('/node_modules/postprocessing/')) {
            return 'vendor-three'
          }
          if (normalized.includes('/node_modules/cannon-es/')) return 'vendor-physics'
          if (normalized.includes('/node_modules/nipplejs/')) return 'vendor-touch'
          return 'vendor'
        },
      },
    },
  },
}
