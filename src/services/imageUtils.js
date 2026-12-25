// Optimize iPad camera photos (handles large 12MP shots & converts to clean JPEG for Gemini)

export function optimizeImageFileToJpeg(file, maxDimension = 1600, quality = 0.86) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
    reader.onload = () => {
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width >= height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const jpegUrl = canvas.toDataURL('image/jpeg', quality);
          resolve({
            dataUrl: jpegUrl,
            width,
            height,
            optimized: true
          });
        } catch {
          // If canvas export fails for any reason, return raw data URL
          resolve({ dataUrl: rawDataUrl, width: img.width, height: img.height, optimized: false });
        }
      };
      img.onerror = () => {
        // Fallback for formats not decoded by <img> (send raw)
        resolve({ dataUrl: rawDataUrl, width: 0, height: 0, optimized: false });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
