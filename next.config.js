/** @type {import('next').NextConfig} */
module.exports = {
  experimental: { serverActions: { bodySizeLimit: '12mb' } },
  serverExternalPackages: ['mongoose', 'firebase-admin'],
};
