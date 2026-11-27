const cloudinary = require('cloudinary').v2;

const storeImage = async (file) => {
  if (!file) return null;
  if (process.env.UPLOAD_PROVIDER !== 'cloudinary') return `/uploads/${file.filename}`;
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary upload credentials are missing');
  }
  cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET, secure: true });
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ folder: 'doubtsolve', resource_type: 'image' }, (err, result) => {
      if (err) return reject(err);
      resolve(result.secure_url);
    });
    stream.on('error', reject);
    stream.end(file.buffer);
  });
};
async function removeImage(url) {
  if (!url) return;
  if (url.startsWith('/uploads/')) {
    const path = require('node:path');
    const fs = require('node:fs/promises');
    const root = path.resolve(__dirname, '../../uploads');
    const target = path.resolve(root, url.slice('/uploads/'.length));
    if (!target.startsWith(root + path.sep)) throw new Error('Invalid upload path');
    await fs.unlink(target).catch(err => { if (err.code !== 'ENOENT') throw err; });
    return;
  }
  const parsed = new URL(url);
  const prefix = `/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`;
  if (parsed.hostname !== 'res.cloudinary.com' || !parsed.pathname.startsWith(prefix)) throw new Error('Unsupported media location');
  const publicId = decodeURIComponent(parsed.pathname.slice(prefix.length)).replace(/^v[0-9]+\//, '').replace(/\.[^/.]+$/, '');
  if (!publicId.startsWith('doubtsolve/')) throw new Error('Unsupported media folder');
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });
  const result = await cloudinary.uploader.destroy(publicId, { invalidate: true, resource_type: 'image' });
  if (!['ok', 'not found'].includes(result.result)) throw new Error('Media deletion failed');
}
module.exports = { storeImage, removeImage };
