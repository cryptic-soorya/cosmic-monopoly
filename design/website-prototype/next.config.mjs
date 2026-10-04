/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // three.js ships modern ESM; this tells Next to compile it alongside our code
  transpilePackages: ["three"],
};
export default nextConfig;
