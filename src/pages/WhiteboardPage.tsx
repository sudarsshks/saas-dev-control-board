import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { anyApi } from 'convex/server';
import {
  ArrowUpRight,
  Circle,
  Eraser,
  MapPin,
  MousePointer,
  PenTool,
  Square,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatRelativeTime } from '@/lib/utils';

type Tool = 'select' | 'pen' | 'rect' | 'circle' | 'arrow' | 'text' | 'pin' | 'eraser';
type PinColor = 'amber' | 'red' | 'blue' | 'emerald';

interface Point {
  x: number;
  y: number;
}

interface WhiteboardElement {
  id: string;
  type: 'pen' | 'rect' | 'circle' | 'arrow' | 'text';
  points: Point[];
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  strokeWidth: number;
  text: string;
  createdBy: string;
  createdByName: string;
  createdAt: number;
}

interface WhiteboardPin {
  id: string;
  x: number;
  y: number;
  title: string;
  note: string;
  color: PinColor;
  createdBy: string;
  createdByName: string;
  createdAt: number;
  updatedAt: number;
}

const COLORS = ['#0f172a', '#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed'];
const PIN_COLOR_STYLES: Record<PinColor, { bg: string; border: string; dot: string }> = {
  amber: { bg: 'bg-amber-50', border: 'border-amber-300', dot: 'bg-amber-500' },
  red: { bg: 'bg-red-50', border: 'border-red-300', dot: 'bg-red-500' },
  blue: { bg: 'bg-blue-50', border: 'border-blue-300', dot: 'bg-blue-500' },
  emerald: { bg: 'bg-emerald-50', border: 'border-emerald-300', dot: 'bg-emerald-500' },
};

const CANVAS_WIDTH = 1400;
const CANVAS_HEIGHT = 820;

export function WhiteboardPage() {
  const { sessionToken, profile } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const data = useQuery(
    anyApi.whiteboard.getWhiteboard,
    sessionToken ? { sessionToken } : 'skip'
  ) as { elements: WhiteboardElement[]; pins: WhiteboardPin[] } | undefined;

  const mAddElement = useMutation(anyApi.whiteboard.addElement);
  const mDeleteElement = useMutation(anyApi.whiteboard.deleteElement);
  const mClearBoard = useMutation(anyApi.whiteboard.clearBoard);
  const mAddPin = useMutation(anyApi.whiteboard.addPin);
  const mUpdatePin = useMutation(anyApi.whiteboard.updatePin);
  const mDeletePin = useMutation(anyApi.whiteboard.deletePin);

  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<string>('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [drawing, setDrawing] = useState(false);
  const [draftPoints, setDraftPoints] = useState<Point[]>([]);
  const [draftStart, setDraftStart] = useState<Point | null>(null);
  const [draftEnd, setDraftEnd] = useState<Point | null>(null);

  // Pin modal / popover state
  const [pendingPinPos, setPendingPinPos] = useState<Point | null>(null);
  const [pinTitle, setPinTitle] = useState('');
  const [pinNote, setPinNote] = useState('');
  const [pinColor, setPinColor] = useState<PinColor>('amber');
  const [selectedPin, setSelectedPin] = useState<WhiteboardPin | null>(null);
  const [draggingPinId, setDraggingPinId] = useState<string | null>(null);

  // Text prompt modal
  const [pendingTextPos, setPendingTextPos] = useState<Point | null>(null);
  const [textInput, setTextInput] = useState('');

  // Clear confirmation
  const [confirmClear, setConfirmClear] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const elements = data?.elements ?? [];
  const pins = data?.pins ?? [];

  const drawElement = useCallback(
    (ctx: CanvasRenderingContext2D, el: Omit<WhiteboardElement, 'id' | 'createdBy' | 'createdByName' | 'createdAt'>) => {
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.fillStyle = el.color;
      ctx.lineWidth = el.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (el.type === 'pen' && el.points.length > 0) {
        ctx.beginPath();
        ctx.moveTo(el.points[0].x, el.points[0].y);
        for (let i = 1; i < el.points.length; i++) {
          ctx.lineTo(el.points[i].x, el.points[i].y);
        }
        ctx.stroke();
      } else if (el.type === 'rect') {
        ctx.strokeRect(el.x, el.y, el.width, el.height);
      } else if (el.type === 'circle') {
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        const rx = Math.abs(el.width / 2);
        const ry = Math.abs(el.height / 2);
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(rx, 1), Math.max(ry, 1), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (el.type === 'arrow') {
        const x1 = el.x;
        const y1 = el.y;
        const x2 = el.x + el.width;
        const y2 = el.y + el.height;
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 12;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(
          x2 - headLen * Math.cos(angle - Math.PI / 6),
          y2 - headLen * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(x2, y2);
        ctx.lineTo(
          x2 - headLen * Math.cos(angle + Math.PI / 6),
          y2 - headLen * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
      } else if (el.type === 'text' && el.text) {
        ctx.font = '600 16px Inter, system-ui, sans-serif';
        ctx.fillText(el.text, el.x, el.y);
      }

      ctx.restore();
    },
    []
  );

  // Redraw canvas whenever elements or draft change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    for (const el of elements) {
      drawElement(ctx, el);
    }

    if (drawing) {
      if (tool === 'pen' && draftPoints.length > 0) {
        drawElement(ctx, {
          type: 'pen',
          points: draftPoints,
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          color,
          strokeWidth,
          text: '',
        });
      } else if (
        (tool === 'rect' || tool === 'circle' || tool === 'arrow') &&
        draftStart &&
        draftEnd
      ) {
        drawElement(ctx, {
          type: tool,
          points: [],
          x: draftStart.x,
          y: draftStart.y,
          width: draftEnd.x - draftStart.x,
          height: draftEnd.y - draftStart.y,
          color,
          strokeWidth,
          text: '',
        });
      }
    }
  }, [elements, drawing, tool, draftPoints, draftStart, draftEnd, color, strokeWidth, drawElement]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    return {
      x: Math.round((e.clientX - rect.left) * scaleX),
      y: Math.round((e.clientY - rect.top) * scaleY),
    };
  };

  const findHitElement = (pt: Point): WhiteboardElement | undefined => {
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i];
      if (el.type === 'pen') {
        if (el.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 14)) {
          return el;
        }
      } else if (el.type === 'text') {
        if (pt.x >= el.x - 10 && pt.x <= el.x + 180 && pt.y >= el.y - 24 && pt.y <= el.y + 10) {
          return el;
        }
      } else {
        const minX = Math.min(el.x, el.x + el.width) - 10;
        const maxX = Math.max(el.x, el.x + el.width) + 10;
        const minY = Math.min(el.y, el.y + el.height) - 10;
        const maxY = Math.max(el.y, el.y + el.height) + 10;
        if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) {
          return el;
        }
      }
    }
    return undefined;
  };

  const handlePointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sessionToken) return;
    setErrorMsg(null);
    const pt = getCanvasPoint(e);

    if (tool === 'pin') {
      setPendingPinPos(pt);
      setPinTitle('');
      setPinNote('');
      setPinColor('amber');
      return;
    }

    if (tool === 'text') {
      setPendingTextPos(pt);
      setTextInput('');
      return;
    }

    if (tool === 'eraser') {
      const hit = findHitElement(pt);
      if (hit) {
        try {
          await mDeleteElement({ sessionToken, elementId: hit.id });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to erase element');
        }
      }
      return;
    }

    if (tool === 'select') return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setDrawing(true);
    if (tool === 'pen') {
      setDraftPoints([pt]);
    } else {
      setDraftStart(pt);
      setDraftEnd(pt);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);

    if (draggingPinId && sessionToken) {
      // Visual drag handled via optimistic pin update on pointer up
      return;
    }

    if (!drawing) return;
    if (tool === 'pen') {
      setDraftPoints((prev) => [...prev, pt]);
    } else {
      setDraftEnd(pt);
    }
  };

  const handlePointerUp = async () => {
    if (!drawing || !sessionToken) return;
    setDrawing(false);

    try {
      if (tool === 'pen' && draftPoints.length > 1) {
        await mAddElement({
          sessionToken,
          type: 'pen',
          points: draftPoints,
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          color,
          strokeWidth,
        });
      } else if (
        (tool === 'rect' || tool === 'circle' || tool === 'arrow') &&
        draftStart &&
        draftEnd
      ) {
        const w = draftEnd.x - draftStart.x;
        const h = draftEnd.y - draftStart.y;
        if (Math.abs(w) > 4 || Math.abs(h) > 4) {
          await mAddElement({
            sessionToken,
            type: tool,
            x: draftStart.x,
            y: draftStart.y,
            width: w,
            height: h,
            color,
            strokeWidth,
          });
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save drawing');
    } finally {
      setDraftPoints([]);
      setDraftStart(null);
      setDraftEnd(null);
    }
  };

  const handleCreatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || !pendingPinPos || !pinTitle.trim()) return;
    try {
      await mAddPin({
        sessionToken,
        x: pendingPinPos.x,
        y: pendingPinPos.y,
        title: pinTitle,
        note: pinNote,
        color: pinColor,
      });
      setPendingPinPos(null);
      setTool('select');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add pin');
    }
  };

  const handleCreateText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || !pendingTextPos || !textInput.trim()) return;
    try {
      await mAddElement({
        sessionToken,
        type: 'text',
        x: pendingTextPos.x,
        y: pendingTextPos.y,
        width: 0,
        height: 0,
        color,
        strokeWidth,
        text: textInput.trim(),
      });
      setPendingTextPos(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add text');
    }
  };

  const canClear = profile?.role === 'owner' || profile?.role === 'developer';

  const tools: { id: Tool; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'select', label: 'Select', icon: MousePointer },
    { id: 'pen', label: 'Draw', icon: PenTool },
    { id: 'rect', label: 'Box / Card', icon: Square },
    { id: 'circle', label: 'Circle', icon: Circle },
    { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
    { id: 'text', label: 'Text', icon: Type },
    { id: 'pin', label: 'Drop Pin', icon: MapPin },
    { id: 'eraser', label: 'Eraser', icon: Eraser },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Design Whiteboard</h1>
          <p className="text-sm text-slate-500">
            Sketch UI layouts, wireframes, and drop collaborator pins in real time.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 font-medium">
            {pins.length} {pins.length === 1 ? 'Pin' : 'Pins'} on board
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="underline font-medium">
            Dismiss
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center flex-wrap gap-1">
          {tools.map((t) => {
            const Icon = t.icon;
            const active = tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors',
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          {/* Color swatches */}
          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={cn(
                  'h-5 w-5 rounded-full border transition-transform',
                  color === c ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : 'border-slate-300'
                )}
                style={{ backgroundColor: c }}
                aria-label={`Select color ${c}`}
              />
            ))}
          </div>

          {/* Stroke width */}
          <select
            aria-label="Stroke width"
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md"
          >
            <option value={2}>Thin</option>
            <option value={3}>Medium</option>
            <option value={6}>Thick</option>
          </select>

          {canClear && (
            confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (sessionToken) {
                      await mClearBoard({ sessionToken });
                    }
                    setConfirmClear(false);
                  }}
                  className="px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-medium"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1 rounded-md bg-slate-100 text-slate-600 text-xs"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Drawings</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Whiteboard Canvas + Pin Overlay */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <div
          className="relative min-w-[900px]"
          style={{
            backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={cn(
              'w-full h-auto block touch-none',
              tool === 'pin'
                ? 'cursor-crosshair'
                : tool === 'eraser'
                ? 'cursor-cell'
                : tool === 'select'
                ? 'cursor-default'
                : 'cursor-crosshair'
            )}
          />

          {/* Collaborator Pins Layer */}
          {pins.map((pin) => {
            const style = PIN_COLOR_STYLES[pin.color];
            const leftPct = (pin.x / CANVAS_WIDTH) * 100;
            const topPct = (pin.y / CANVAS_HEIGHT) * 100;

            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => setSelectedPin(pin)}
                onDragEnd={async (e) => {
                  if (!sessionToken || !canvasRef.current) return;
                  const rect = canvasRef.current.getBoundingClientRect();
                  const newX = Math.max(20, Math.min(CANVAS_WIDTH - 20, Math.round(((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH)));
                  const newY = Math.max(20, Math.min(CANVAS_HEIGHT - 20, Math.round(((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT)));
                  setDraggingPinId(null);
                  try {
                    await mUpdatePin({ sessionToken, pinId: pin.id, x: newX, y: newY });
                  } catch {
                    // Ignore permission error if not owner/creator
                  }
                }}
                onDragStart={() => setDraggingPinId(pin.id)}
                draggable
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                className={cn(
                  'absolute -translate-x-1/2 -translate-y-full px-2.5 py-1.5 rounded-xl border shadow-md hover:shadow-lg transition-shadow text-left max-w-[180px] z-10',
                  style.bg,
                  style.border
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span className={cn('h-2 w-2 rounded-full shrink-0', style.dot)} />
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    {pin.title}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                  by {pin.createdByName}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Create Pin Modal */}
      {pendingPinPos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <form
            onSubmit={handleCreatePin}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Drop Collaborator Pin</h3>
              <button
                type="button"
                onClick={() => setPendingPinPos(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={pinTitle}
              onChange={(e) => setPinTitle(e.target.value)}
              placeholder="Pin title (e.g. Sidebar layout idea)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              autoFocus
            />
            <textarea
              rows={3}
              value={pinNote}
              onChange={(e) => setPinNote(e.target.value)}
              placeholder="Design notes or feedback for collaborators..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <div className="flex items-center gap-2">
              {(['amber', 'red', 'blue', 'emerald'] as PinColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPinColor(c)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium border capitalize',
                    PIN_COLOR_STYLES[c].bg,
                    PIN_COLOR_STYLES[c].border,
                    pinColor === c && 'ring-2 ring-slate-900'
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingPinPos(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                Save Pin
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Text Modal */}
      {pendingTextPos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <form
            onSubmit={handleCreateText}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900">Add Text Label</h3>
            <input
              type="text"
              required
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="e.g. Teacher Dashboard Header"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingTextPos(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                Place Text
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Selected Pin Detail Modal */}
      {selectedPin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{selectedPin.title}</h3>
                <p className="text-xs text-slate-400">
                  Pinned by {selectedPin.createdByName} ·{' '}
                  {formatRelativeTime(new Date(selectedPin.createdAt).toISOString())}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPin(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-slate-700 whitespace-pre-wrap bg-slate-50 p-3 rounded-lg border border-slate-200">
              {selectedPin.note || 'No additional notes.'}
            </p>
            <div className="flex items-center justify-between pt-2">
              {(profile?.role === 'owner' ||
                profile?.role === 'developer' ||
                selectedPin.createdBy === profile?.id) && (
                <button
                  type="button"
                  onClick={async () => {
                    if (sessionToken) {
                      await mDeletePin({ sessionToken, pinId: selectedPin.id });
                    }
                    setSelectedPin(null);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Pin
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedPin(null)}
                className="ml-auto px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
