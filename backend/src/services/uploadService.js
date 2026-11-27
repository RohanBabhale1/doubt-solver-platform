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
module.exports = { storeImage };
