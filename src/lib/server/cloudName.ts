/** Our account at Cloudinary. It is part of every picture's address. */
export const cloudName = () => process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || '';
