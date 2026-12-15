const MAX_UPLOAD_DIMENSION = 1200;
const INITIAL_MAX_WIDTH = 380;
const INITIAL_MAX_HEIGHT = 320;

export function loadBoardImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Please choose a valid image file (JPG, PNG, WebP, GIF, or SVG)."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read the selected image file."));
    reader.onload = () => {
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onerror = () => reject(new Error("Could not decode the selected image."));
      img.onload = () => {
        const natW = img.naturalWidth || 320;
        const natH = img.naturalHeight || 240;

        // Compute initial board display size keeping aspect ratio
        const displayScale = Math.min(
          1,
          INITIAL_MAX_WIDTH / natW,
          INITIAL_MAX_HEIGHT / natH
        );
        const width = Math.max(80, Math.round(natW * displayScale));
        const height = Math.max(80, Math.round(natH * displayScale));

        // Keep SVG/GIF intact; resize oversized raster photos for smooth MongoDB & Socket.IO sync
        const keepOriginal =
          file.type === "image/svg+xml" ||
          file.type === "image/gif" ||
          (natW <= MAX_UPLOAD_DIMENSION &&
            natH <= MAX_UPLOAD_DIMENSION &&
            file.size <= 450 * 1024);

        if (keepOriginal) {
          resolve({ src: rawDataUrl, width, height });
          return;
        }

        const scale = Math.min(
          1,
          MAX_UPLOAD_DIMENSION / natW,
          MAX_UPLOAD_DIMENSION / natH
        );
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(natW * scale));
        canvas.height = Math.max(1, Math.round(natH * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
        const compressedSrc = canvas.toDataURL(outputType, 0.85);
        resolve({ src: compressedSrc, width, height });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
