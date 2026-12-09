import { useCallback, useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import {
  Brush,
  ImagePlus,
  Loader2,
  Smile,
  Star,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { createUserSticker } from '../services/vibegranmService';
import { MAX_LIMITS, type UserProfile, type UserStickerItem } from '../types/vibegranm';

interface StickerCreatorModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  onCreated: (sticker: UserStickerItem) => void;
}

type MaskShape = 'circle' | 'rounded' | 'heart' | 'star' | 'original';
type BorderStyle = 'white' | 'teal' | 'gold' | 'none';
type CanvasTool = 'brush' | 'emoji';

interface DrawStroke {
  kind: 'stroke';
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

interface EmojiStamp {
  kind: 'emoji';
  emoji: string;
  x: number;
  y: number;
  size: number;
}

type CanvasAction = DrawStroke | EmojiStamp;

const CANVAS_SIZE = 512;

const MASK_OPTIONS: { id: MaskShape; label: string }[] = [
  { id: 'circle', label: 'Círculo' },
  { id: 'rounded', label: 'Redondo' },
  { id: 'heart', label: 'Corazón' },
  { id: 'star', label: 'Estrella' },
  { id: 'original', label: 'Cuadro' },
];

const BORDER_OPTIONS: { id: BorderStyle; label: string; strokeColor: string }[] = [
  { id: 'white', label: 'Blanco', strokeColor: '#FFFFFF' },
  { id: 'teal', label: 'Vibe', strokeColor: '#0F766E' },
  { id: 'gold', label: 'Dorado', strokeColor: '#F59E0B' },
  { id: 'none', label: 'Sin borde', strokeColor: 'transparent' },
];

const BRUSH_COLORS: { hex: string; bgClass: string; label: string }[] = [
  { hex: '#FFFFFF', bgClass: 'bg-white', label: 'Blanco' },
  { hex: '#0F172A', bgClass: 'bg-slate-900', label: 'Negro' },
  { hex: '#0F766E', bgClass: 'bg-teal-700', label: 'Vibe' },
  { hex: '#EF4444', bgClass: 'bg-red-500', label: 'Rojo' },
  { hex: '#F59E0B', bgClass: 'bg-amber-500', label: 'Ámbar' },
  { hex: '#EC4899', bgClass: 'bg-pink-500', label: 'Rosa' },
  { hex: '#38BDF8', bgClass: 'bg-sky-400', label: 'Cielo' },
];

const TEXT_COLORS: { hex: string; bgClass: string; label: string }[] = [
  { hex: '#FFFFFF', bgClass: 'bg-white', label: 'Blanco' },
  { hex: '#FDE047', bgClass: 'bg-yellow-300', label: 'Amarillo' },
  { hex: '#2DD4BF', bgClass: 'bg-teal-400', label: 'Turquesa' },
  { hex: '#FB7185', bgClass: 'bg-rose-400', label: 'Coral' },
];

const EMOJI_CHOICES = ['😂', '❤️', '🔥', '😎', '🥳', '✨', '💀', '🫶'];

function traceMaskPath(ctx: CanvasRenderingContext2D, shape: MaskShape, pad = 24) {
  const size = CANVAS_SIZE;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - pad;

  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (shape === 'rounded') {
    const x = pad;
    const y = pad;
    const w = size - pad * 2;
    const h = size - pad * 2;
    const radius = 84;
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  } else if (shape === 'heart') {
    const topY = pad + r * 0.48;
    ctx.moveTo(cx, size - pad - 12);
    ctx.bezierCurveTo(pad - 12, cy + r * 0.35, pad + 6, pad + 18, cx, topY);
    ctx.bezierCurveTo(size - pad - 6, pad + 18, size - pad + 12, cy + r * 0.35, cx, size - pad - 12);
    ctx.closePath();
  } else if (shape === 'star') {
    const spikes = 5;
    const outerRadius = r;
    const innerRadius = r * 0.46;
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.moveTo(cx, cy - outerRadius);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
      rot += step;
    }
    ctx.closePath();
  } else {
    ctx.rect(pad, pad, size - pad * 2, size - pad * 2);
  }
}

export function StickerCreatorModal({
  currentUser,
  onClose,
  onCreated,
}: StickerCreatorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeStrokeRef = useRef<DrawStroke | null>(null);

  const [baseImage, setBaseImage] = useState<HTMLImageElement | null>(null);
  const [maskShape, setMaskShape] = useState<MaskShape>('circle');
  const [borderStyle, setBorderStyle] = useState<BorderStyle>('white');
  const [tool, setTool] = useState<CanvasTool>('brush');
  const [brushColor, setBrushColor] = useState('#0F766E');
  const [brushSize, setBrushSize] = useState<number>(14);
  const [selectedEmoji, setSelectedEmoji] = useState('🔥');
  const [actions, setActions] = useState<CanvasAction[]>([]);
  const [stickerText, setStickerText] = useState('');
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [saveAsFavorite, setSaveAsFavorite] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const renderCanvas = useCallback(
    (pendingStroke?: DrawStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      // Draw optional uploaded photo masked into sticker shape
      if (baseImage) {
        ctx.save();
        traceMaskPath(ctx, maskShape, 24);
        ctx.clip();

        const imgW = baseImage.naturalWidth || baseImage.width;
        const imgH = baseImage.naturalHeight || baseImage.height;
        const scale = Math.max(CANVAS_SIZE / imgW, CANVAS_SIZE / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const offsetX = (CANVAS_SIZE - drawW) / 2;
        const offsetY = (CANVAS_SIZE - drawH) / 2;
        ctx.drawImage(baseImage, offsetX, offsetY, drawW, drawH);
        ctx.restore();

        // Die-cut border around image shape
        const borderOpt = BORDER_OPTIONS.find((b) => b.id === borderStyle);
        if (borderOpt && borderOpt.id !== 'none') {
          ctx.save();
          traceMaskPath(ctx, maskShape, 24);
          ctx.lineWidth = 16;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = borderOpt.strokeColor;
          ctx.stroke();
          ctx.restore();
        }
      } else if (borderStyle !== 'none') {
        // Subtle sticker frame outline even without background photo when user selects a border
        const borderOpt = BORDER_OPTIONS.find((b) => b.id === borderStyle);
        if (borderOpt && actions.length === 0 && !stickerText.trim() && !pendingStroke) {
          ctx.save();
          traceMaskPath(ctx, maskShape, 28);
          ctx.lineWidth = 10;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = borderOpt.strokeColor;
          ctx.stroke();
          ctx.restore();
        }
      }

      const drawSingleStroke = (stroke: DrawStroke) => {
        if (stroke.points.length === 0) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = stroke.color;
        ctx.fillStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        if (stroke.points.length === 1) {
          ctx.beginPath();
          ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.width / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
          for (let i = 1; i < stroke.points.length; i++) {
            ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
          }
          ctx.stroke();
        }
        ctx.restore();
      };

      for (const act of actions) {
        if (act.kind === 'stroke') {
          drawSingleStroke(act);
        } else {
          ctx.save();
          ctx.font = `${act.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(act.emoji, act.x, act.y);
          ctx.restore();
        }
      }

      if (pendingStroke) {
        drawSingleStroke(pendingStroke);
      }

      const trimmedText = stickerText.trim();
      if (trimmedText) {
        ctx.save();
        const fontSize = trimmedText.length > 18 ? 40 : trimmedText.length > 10 ? 50 : 62;
        ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 14;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText(trimmedText, CANVAS_SIZE / 2, CANVAS_SIZE - 34, CANVAS_SIZE - 56);
        ctx.fillStyle = textColor;
        ctx.fillText(trimmedText, CANVAS_SIZE / 2, CANVAS_SIZE - 34, CANVAS_SIZE - 56);
        ctx.restore();
      }
    },
    [actions, baseImage, borderStyle, maskShape, stickerText, textColor]
  );

  useEffect(() => {
    renderCanvas(activeStrokeRef.current);
  }, [renderCanvas]);

  function getCanvasCoords(e: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: CANVAS_SIZE / 2, y: CANVAS_SIZE / 2 };
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE;
    const y = ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE;
    return {
      x: Math.max(0, Math.min(CANVAS_SIZE, x)),
      y: Math.max(0, Math.min(CANVAS_SIZE, y)),
    };
  }

  function handlePointerDown(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const pos = getCanvasCoords(e);

    if (tool === 'emoji') {
      setActions((prev) => [
        ...prev,
        {
          kind: 'emoji',
          emoji: selectedEmoji,
          x: pos.x,
          y: pos.y,
          size: 112,
        },
      ]);
      setError('');
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const stroke: DrawStroke = {
      kind: 'stroke',
      color: brushColor,
      width: brushSize,
      points: [pos],
    };
    activeStrokeRef.current = stroke;
    renderCanvas(stroke);
    setError('');
  }

  function handlePointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!activeStrokeRef.current) return;
    e.preventDefault();
    const pos = getCanvasCoords(e);
    activeStrokeRef.current.points.push(pos);
    renderCanvas(activeStrokeRef.current);
  }

  function handlePointerUp(e: PointerEvent<HTMLCanvasElement>) {
    if (!activeStrokeRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setActions((prev) => [...prev, finished]);
  }

  function handlePickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        setBaseImage(img);
        setError('');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function handleQuickStampCenter(emoji: string) {
    setSelectedEmoji(emoji);
    setTool('emoji');
    const offset = (actions.length % 4) * 18 - 27;
    setActions((prev) => [
      ...prev,
      {
        kind: 'emoji',
        emoji,
        x: CANVAS_SIZE / 2 + offset,
        y: CANVAS_SIZE / 2 + offset,
        size: 120,
      },
    ]);
    setError('');
  }

  async function handleSave() {
    const hasContent =
      Boolean(baseImage) || actions.length > 0 || stickerText.trim().length > 0;
    if (!hasContent) {
      setError('Dibuja algo, sube una foto o agrega texto/emoji para tu sticker.');
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    setSaving(true);
    setError('');
    try {
      renderCanvas(null);
      const imageDataUrl = canvas.toDataURL('image/png');
      const created = await createUserSticker(currentUser, {
        imageDataUrl,
        label: stickerText.trim() || 'Mi sticker',
        isFavorite: saveAsFavorite,
      });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No pudimos guardar tu sticker. Intenta de nuevo.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Creador de stickers"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] shadow-2xl">
        <div className="sticky top-0 z-10 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Crear sticker personalizado
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dibuja, agrega foto o emojis y guárdalo para enviar al instante
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar creador de stickers"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Transparent Canvas Preview */}
          <div className="flex flex-col items-center gap-2.5">
            <div
              data-no-swipe="true"
              className="relative w-full max-w-[260px] aspect-square rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#0B0F12] overflow-hidden shadow-inner"
            >
              <canvas
                ref={canvasRef}
                width={CANVAS_SIZE}
                height={CANVAS_SIZE}
                data-no-swipe="true"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-full touch-none cursor-crosshair block"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePickPhoto}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="h-4 w-4 text-teal-600" />
                <span>{baseImage ? 'Cambiar foto' : 'Subir foto'}</span>
              </button>
              {baseImage && (
                <button
                  type="button"
                  onClick={() => setBaseImage(null)}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
                >
                  Quitar foto
                </button>
              )}
              <button
                type="button"
                onClick={() => setActions((prev) => prev.slice(0, -1))}
                disabled={actions.length === 0}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Undo2 className="h-4 w-4" />
                <span>Deshacer</span>
              </button>
              <button
                type="button"
                onClick={() => setActions([])}
                disabled={actions.length === 0}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" />
                <span>Limpiar</span>
              </button>
            </div>
          </div>

          {/* Shape & Border Controls */}
          {baseImage && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-[#0B0F12] p-3 border border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                  Recorte
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {MASK_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMaskShape(opt.id)}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                        maskShape === opt.id
                          ? 'bg-teal-700 text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                  Borde
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {BORDER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBorderStyle(opt.id)}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                        borderStyle === opt.id
                          ? 'bg-teal-700 text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tool Selector: Pincel vs Emoji */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F12] p-3 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTool('brush')}
                className={`flex-1 min-h-[44px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tool === 'brush'
                    ? 'bg-teal-700 text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Brush className="h-4 w-4" />
                <span>Dibujar con pincel</span>
              </button>
              <button
                type="button"
                onClick={() => setTool('emoji')}
                className={`flex-1 min-h-[44px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tool === 'emoji'
                    ? 'bg-teal-700 text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Smile className="h-4 w-4" />
                <span>Estampar emoji</span>
              </button>
            </div>

            {tool === 'brush' ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {BRUSH_COLORS.map((color) => (
                    <button
                      key={color.hex}
                      type="button"
                      onClick={() => setBrushColor(color.hex)}
                      aria-label={`Color ${color.label}`}
                      className={`h-8 w-8 rounded-full border-2 cursor-pointer transition-transform ${color.bgClass} ${
                        brushColor === color.hex
                          ? 'scale-110 border-teal-600 ring-2 ring-teal-500/40'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {[
                    { label: 'Fino', size: 8 },
                    { label: 'Medio', size: 14 },
                    { label: 'Grueso', size: 24 },
                  ].map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() => setBrushSize(b.size)}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium cursor-pointer ${
                        brushSize === b.size
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {EMOJI_CHOICES.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleQuickStampCenter(emoji)}
                    className={`min-h-[44px] min-w-[44px] rounded-xl text-xl flex items-center justify-center cursor-pointer transition-colors ${
                      selectedEmoji === emoji
                        ? 'bg-teal-100 dark:bg-teal-950/60 border-2 border-teal-600'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
                <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">
                  Toca el lienzo para colocar más
                </span>
              </div>
            )}
          </div>

          {/* Sticker Text + Color */}
          <div className="space-y-2">
            <label
              htmlFor="sticker-text-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Texto del sticker (opcional)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="sticker-text-input"
                type="text"
                value={stickerText}
                onChange={(e) => setStickerText(e.target.value.slice(0, MAX_LIMITS.STICKER_LABEL_MAX))}
                placeholder="Ej: ¡Vibe total!, Jajaja, Buenos días..."
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <div className="flex items-center gap-1">
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setTextColor(c.hex)}
                    aria-label={`Color de texto ${c.label}`}
                    className={`h-8 w-8 rounded-lg border-2 cursor-pointer ${c.bgClass} ${
                      textColor === c.hex
                        ? 'border-teal-600 scale-105'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Save to Favorites Toggle */}
          <button
            type="button"
            onClick={() => setSaveAsFavorite((prev) => !prev)}
            className={`w-full min-h-[44px] px-3.5 rounded-xl border flex items-center justify-between text-sm font-medium cursor-pointer transition-colors ${
              saveAsFavorite
                ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] text-slate-700 dark:text-slate-300'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Star
                className={`h-4 w-4 ${
                  saveAsFavorite ? 'text-amber-500 fill-amber-500' : 'text-slate-400'
                }`}
              />
              <span>Guardar también en mis stickers Favoritos</span>
            </span>
            <span className="text-xs font-bold">
              {saveAsFavorite ? 'Sí' : 'No'}
            </span>
          </button>

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{saving ? 'Guardando...' : 'Crear sticker'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
