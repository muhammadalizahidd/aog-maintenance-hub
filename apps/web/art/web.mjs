import sharp from 'sharp';const o=process.argv[2];
for(const m of ['base','attach','brake','torque'])await sharp(`${m}.png`).resize(1000,1200).webp({quality:86,alphaQuality:90}).toFile(`${o}/${m}.webp`);
