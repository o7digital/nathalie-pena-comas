export const PHOTO_LIMIT=25*1024*1024;
export const PHOTO_TYPES=['image/jpeg','image/png','image/webp','image/avif'];
export function validatePhotoFile(file){
 if(!file||!PHOTO_TYPES.includes(file.type))throw Error('Selecciona una fotografía JPG, PNG, WebP o AVIF. Convierte las fotos HEIC/HEIF del teléfono a JPG antes de subirlas.');
 if(!file.size)throw Error('Esta fotografía está vacía. Selecciona el archivo original.');
 if(file.size>PHOTO_LIMIT)throw Error('La fotografía supera los 25 MB. Reduce su tamaño y vuelve a seleccionarla.');
 return file.type;
}
export function matchesPhotoSignature(bytes,mime){
 const ascii=(start,end)=>String.fromCharCode(...bytes.subarray(start,end));
 if(mime==='image/jpeg')return bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==='image/png')return [137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
 if(mime==='image/webp')return bytes.length>=12&&ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP';
 if(mime==='image/avif'&&ascii(4,8)==='ftyp'){
  for(let i=8;i+4<=Math.min(bytes.length,64);i+=4)if(i!==12&&['avif','avis'].includes(ascii(i,i+4)))return true;
 }
 return false;
}
