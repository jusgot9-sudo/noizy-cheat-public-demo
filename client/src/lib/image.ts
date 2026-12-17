const MAX_BYTES = 2_000_000;

export function resizeImageToDataUrl(file: File, maxSide = 1200, keepTransparency = false): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith("image/")) {
      reject(new Error("Choose a JPG, PNG or WebP image."));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(url);
        reject(new Error("Could not process this image."));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const data = keepTransparency ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.85);
      const base64 = data.split(",")[1] || "";
      const bytes = Math.ceil((base64.length * 3) / 4);
      if (bytes > MAX_BYTES) {
        reject(new Error("Image is too large after resizing. Try a smaller photo."));
        return;
      }
      resolve(data);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Cannot read this image (try JPG/PNG/WebP)."));
    };
    image.src = url;
  });
}
