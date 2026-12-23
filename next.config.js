/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Static export → folder `out/` disajikan oleh Cloudflare Workers (static assets)
  output: 'export',
  images: {
    unoptimized: true,
  },
  webpack: (config) => {
    // Fix for ESM modules like fflate
    config.resolve.extensionAlias = {
      '.js': ['.js', '.ts', '.tsx'],
      '.mjs': ['.mjs'],
    };

    // Handle .mjs files
    config.module.rules.push({
      test: /\.mjs$/,
      include: /node_modules/,
      type: 'javascript/auto',
    });

    // onnxruntime-web menghitung URL wasm/worker sendiri saat runtime (wasmPaths = /ort/).
    // Kalau webpack ikut menulis ulang `new URL(..., import.meta.url)`, hasilnya objek
    // modul (bukan string) dan inisialisasi gagal: "e.replace is not a function".
    config.module.rules.push({
      test: /[\\/]onnxruntime-web[\\/]dist[\\/]/,
      parser: { url: false, worker: false },
    });
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      { module: /onnxruntime-web/, message: /Critical dependency/ },
    ];

    return config;
  },
}

module.exports = nextConfig
