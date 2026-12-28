// Compare each pixel to the light around it, so a washed-out phone screen
// still stands out even when the rest of the camera image is much darker.
export function boostQrContrast({ data, width, height }: ImageData) {
  const stride = width + 1
  const sums = new Uint32Array(stride * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const gray = (data[i] + 2 * data[i + 1] + data[i + 2]) >> 2
      data[i] = gray
      row += gray
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row
    }
  }

  // The summed-area table keeps the cost independent of the window size.
  const radius = Math.max(1, Math.round(Math.min(width, height) / 14))
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius)
    const bottom = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius)
      const right = Math.min(width, x + radius + 1)
      const sum = sums[bottom * stride + right] - sums[top * stride + right]
        - sums[bottom * stride + left] + sums[top * stride + left]
      const i = (y * width + x) * 4
      const dark = (data[i] + 2) * (right - left) * (bottom - top) < sum
      data[i] = data[i + 1] = data[i + 2] = dark ? 0 : 255
    }
  }
}
