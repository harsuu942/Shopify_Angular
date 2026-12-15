package com.hearth.admin;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;

/**
 * Shrinks oversized product photos on upload (camera originals are often 3–8 MB), so pages load quickly.
 * Only JPEG and PNG are touched; GIF (animation) and WebP pass through unchanged. If anything about the
 * file is unusual (CMYK, rotated phone photo, unreadable), or the result is not smaller, the original is kept.
 */
final class ImageOptimizer {
  static final int MAX_SIDE = 2000;
  static final int RECOMPRESS_ABOVE_BYTES = 600 * 1024;
  private ImageOptimizer() {}

  static byte[] optimize(byte[] original, String extension) {
    try {
      boolean jpeg = ".jpg".equals(extension), png = ".png".equals(extension);
      if (!jpeg && !png) return original;
      if (jpeg && hasRotationTag(original)) return original;        // re-encoding would drop the rotation
      BufferedImage image = ImageIO.read(new ByteArrayInputStream(original));
      if (image == null) return original;
      int w = image.getWidth(), h = image.getHeight();
      boolean tooBig = Math.max(w, h) > MAX_SIDE;
      if (!tooBig && !(jpeg && original.length > RECOMPRESS_ABOVE_BYTES)) return original;
      if (tooBig) {
        double scale = (double) MAX_SIDE / Math.max(w, h);
        int nw = Math.max(1, (int) Math.round(w * scale)), nh = Math.max(1, (int) Math.round(h * scale));
        int type = png ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
        BufferedImage scaled = new BufferedImage(nw, nh, type);
        var g = scaled.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        if (!png) { g.setColor(java.awt.Color.WHITE); g.fillRect(0, 0, nw, nh); }
        g.drawImage(image, 0, 0, nw, nh, null);
        g.dispose();
        image = scaled;
      } else if (image.getType() != BufferedImage.TYPE_INT_RGB && image.getType() != BufferedImage.TYPE_3BYTE_BGR) {
        return original;                                               // unusual colour model: leave it alone
      }
      byte[] out = png ? writePng(image) : writeJpeg(image, 0.85f);
      return out != null && out.length < original.length ? out : original;
    } catch (Exception | OutOfMemoryError e) {
      return original;
    }
  }

  private static byte[] writePng(BufferedImage image) throws java.io.IOException {
    var bytes = new ByteArrayOutputStream();
    return ImageIO.write(image, "png", bytes) ? bytes.toByteArray() : null;
  }

  private static byte[] writeJpeg(BufferedImage image, float quality) throws java.io.IOException {
    var writers = ImageIO.getImageWritersByFormatName("jpeg");
    if (!writers.hasNext()) return null;
    var writer = writers.next();
    var bytes = new ByteArrayOutputStream();
    try (var out = ImageIO.createImageOutputStream(bytes)) {
      writer.setOutput(out);
      ImageWriteParam param = writer.getDefaultWriteParam();
      param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
      param.setCompressionQuality(quality);
      writer.write(null, new IIOImage(image, null, null), param);
    } finally {
      writer.dispose();
    }
    return bytes.toByteArray();
  }

  /** True when a JPEG's EXIF data says it must be rotated or flipped for display (orientation 2–8). */
  static boolean hasRotationTag(byte[] b) {
    int i = 2;
    while (i + 4 < b.length && (b[i] & 0xFF) == 0xFF) {
      int marker = b[i + 1] & 0xFF, len = ((b[i + 2] & 0xFF) << 8) | (b[i + 3] & 0xFF);
      if (marker == 0xE1 && i + 10 < b.length && b[i + 4] == 'E' && b[i + 5] == 'x' && b[i + 6] == 'i' && b[i + 7] == 'f') {
        int t = i + 10;                                                // TIFF header
        boolean le = b[t] == 'I';
        int ifd = t + read(b, t + 4, 4, le);
        if (ifd + 2 > b.length) return false;
        int n = read(b, ifd, 2, le);
        for (int k = 0; k < n; k++) {
          int e = ifd + 2 + k * 12;
          if (e + 10 > b.length) return false;
          if (read(b, e, 2, le) == 0x0112) { int v = read(b, e + 8, 2, le); return v > 1 && v <= 8; }
        }
        return false;
      }
      if (marker == 0xDA) return false;                                // image data starts: no EXIF
      i += 2 + len;
    }
    return false;
  }

  private static int read(byte[] b, int off, int n, boolean le) {
    int v = 0;
    for (int k = 0; k < n; k++) v |= (b[off + k] & 0xFF) << (8 * (le ? k : n - 1 - k));
    return v;
  }
}
