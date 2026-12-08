import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const DIST_DIR = path.resolve(__dirname, 'dist');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const app = express();

app.post(
  '/api/upload-video',
  express.raw({
    type: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v'],
    limit: '25mb',
  }),
  (req, res) => {
    try {
      const contentType = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const extMap: Record<string, string> = {
        'video/mp4': 'mp4',
        'video/webm': 'webm',
        'video/quicktime': 'mov',
        'video/x-m4v': 'mp4',
      };
      const ext = extMap[contentType];
      if (!ext) {
        res.status(400).json({ error: 'Formato de video no permitido. Usa MP4, WebM o MOV.' });
        return;
      }

      const buffer = req.body;
      if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
        res.status(400).json({ error: 'El video debe pesar entre 1 byte y 25 MB.' });
        return;
      }

      const filename = `video-${crypto.randomUUID()}.${ext}`;
      const targetPath = path.join(UPLOADS_DIR, filename);
      fs.writeFileSync(targetPath, buffer);

      res.status(201).json({ url: `/uploads/${filename}` });
    } catch (err) {
      console.error('Video upload error:', err);
      res.status(500).json({ error: 'No se pudo guardar el video.' });
    }
  }
);

app.use(express.json({ limit: '7mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/upload', (req, res) => {
  try {
    const body = req.body as { dataUrl?: unknown };
    if (!body || typeof body.dataUrl !== 'string') {
      res.status(400).json({ error: 'Se requiere una imagen válida.' });
      return;
    }

    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(body.dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Formato no permitido. Usa JPG, PNG o WEBP.' });
      return;
    }

    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'La imagen excede el límite de 2 MB.' });
      return;
    }

    const filename = `${crypto.randomUUID()}.${ext}`;
    const targetPath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(targetPath, buffer);

    res.status(201).json({ url: `/uploads/${filename}` });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'No se pudo guardar la imagen.' });
  }
});

app.post('/api/upload-audio', (req, res) => {
  try {
    const body = req.body as { dataUrl?: unknown };
    if (!body || typeof body.dataUrl !== 'string') {
      res.status(400).json({ error: 'Se requiere un archivo de audio válido.' });
      return;
    }

    const match = /^data:audio\/(mpeg|mp3|wav|ogg|webm|mp4|x-m4a|aac);base64,([A-Za-z0-9+/=]+)$/.exec(
      body.dataUrl
    );
    if (!match) {
      res.status(400).json({ error: 'Formato no permitido. Usa MP3, WAV, OGG o M4A.' });
      return;
    }

    const extMap: Record<string, string> = {
      mpeg: 'mp3',
      mp3: 'mp3',
      wav: 'wav',
      ogg: 'ogg',
      webm: 'webm',
      mp4: 'm4a',
      'x-m4a': 'm4a',
      aac: 'aac',
    };
    const ext = extMap[match[1]] || 'mp3';
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'El audio excede el límite de 4 MB.' });
      return;
    }

    const filename = `audio-${crypto.randomUUID()}.${ext}`;
    const targetPath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(targetPath, buffer);

    res.status(201).json({ url: `/uploads/${filename}` });
  } catch (err) {
    console.error('Audio upload error:', err);
    res.status(500).json({ error: 'No se pudo guardar el audio.' });
  }
});

app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*splat', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VibeGraNM server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
