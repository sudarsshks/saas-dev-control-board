import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useConvex, useMutation, useQuery } from 'convex/react';
import { anyApi } from 'convex/server';
import { jsPDF } from 'jspdf';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Circle,
  Compass,
  Download,
  Eraser,
  FileDown,
  Highlighter,
  ImagePlus,
  LayoutGrid,
  ListPlus,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer,
  PenTool,
  Plus,
  RotateCw,
  Ruler,
  Square,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Users,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useBoard } from '@/contexts/BoardContext';
import { ALL_CATEGORIES, ALL_PRIORITIES, CATEGORY_META, PRIORITY_META } from '@/lib/constants';
import { cn, formatRelativeTime } from '@/lib/utils';
import { MentionTextarea } from '@/components/ui/MentionTextarea';
import type { IssueCategory, IssuePriority } from '@/types/database';

type Tool =
  | 'select'
  | 'pen'
  | 'highlighter'
  | 'rect'
  | 'circle'
  | 'line'
  | 'arrow'
  | 'text'
  | 'pin'
  | 'eraser';
type PinColor = 'amber' | 'red' | 'blue' | 'emerald';
type SelectedBoardTarget = null | 'default-team' | string;
type PaperType = 'dot' | 'lined' | 'unruled' | 'grid' | 'graph' | 'chequered' | 'observation';

interface GraphScaleConfig {
  majorStep: number;
  subdivisions: number;
  unitLabel: string;
  colorScheme: 'green' | 'blue' | 'slate';
}

const DEFAULT_GRAPH_SCALE: GraphScaleConfig = {
  majorStep: 100,
  subdivisions: 5,
  unitLabel: '1 sq = 1 unit',
  colorScheme: 'green',
};

const GRAPH_COLOR_PALETTES: Record<
  GraphScaleConfig['colorScheme'],
  { major: string; minor: string; label: string }
> = {
  green: { major: '#86efac', minor: '#dcfce7', label: 'Classic Green' },
  blue: { major: '#93c5fd', minor: '#dbeafe', label: 'Blueprint Blue' },
  slate: { major: '#cbd5e1', minor: '#f1f5f9', label: 'Neutral Slate' },
};

interface WhiteboardPageInfo {
  id: string | null;
  pageNumber: number;
  title: string;
  paperType: PaperType;
}

const PAPER_TYPES: { id: PaperType; label: string; subtitle: string }[] = [
  { id: 'lined', label: 'Ruled (Margin)', subtitle: 'Horizontal lines + left margin' },
  { id: 'dot', label: 'Dot Grid', subtitle: 'Mixed notes and sketches' },
  { id: 'grid', label: 'Square / Grid', subtitle: 'Diagrams and wireframes' },
  { id: 'graph', label: 'Graph Paper', subtitle: 'Programmable major + minor grid' },
  { id: 'unruled', label: 'Unruled / Blank', subtitle: 'Freeform clean sheet' },
  { id: 'chequered', label: 'Chequered', subtitle: 'Subtle checkered pattern' },
  { id: 'observation', label: 'Observation', subtitle: 'Blank left + ruled right' },
];

function getPaperBackgroundStyle(
  paperType: PaperType,
  zoom: number,
  graphScale: GraphScaleConfig = DEFAULT_GRAPH_SCALE
): React.CSSProperties {
  const step = Math.round(28 * zoom);
  switch (paperType) {
    case 'lined': {
      const lineStep = Math.round(36 * zoom);
      const marginX = Math.round(120 * zoom);
      return {
        backgroundColor: '#ffffff',
        backgroundImage: `linear-gradient(to right, transparent ${marginX - 1}px, #fda4af ${marginX - 1}px, #fda4af ${marginX + 1}px, transparent ${marginX + 1}px), repeating-linear-gradient(to bottom, transparent 0px, transparent ${lineStep - 1}px, #cbd5e1 ${lineStep - 1}px, #cbd5e1 ${lineStep}px)`,
      };
    }
    case 'grid':
      return {
        backgroundColor: '#ffffff',
        backgroundImage: `linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)`,
        backgroundSize: `${step}px ${step}px`,
      };
    case 'graph': {
      const majorPx = Math.max(20, Math.round(graphScale.majorStep * zoom));
      const subs = Math.max(2, Math.min(10, graphScale.subdivisions));
      const minorPx = Math.max(4, majorPx / subs);
      const palette = GRAPH_COLOR_PALETTES[graphScale.colorScheme] ?? GRAPH_COLOR_PALETTES.green;
      return {
        backgroundColor: '#ffffff',
        backgroundImage: [
          `linear-gradient(to right, ${palette.major} 1.5px, transparent 1.5px)`,
          `linear-gradient(to bottom, ${palette.major} 1.5px, transparent 1.5px)`,
          `linear-gradient(to right, ${palette.minor} 1px, transparent 1px)`,
          `linear-gradient(to bottom, ${palette.minor} 1px, transparent 1px)`,
        ].join(', '),
        backgroundSize: `${majorPx}px ${majorPx}px, ${majorPx}px ${majorPx}px, ${minorPx}px ${minorPx}px, ${minorPx}px ${minorPx}px`,
      };
    }
    case 'chequered':
      return {
        backgroundColor: '#ffffff',
        backgroundImage: `linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)`,
        backgroundSize: `${step * 2}px ${step * 2}px`,
        backgroundPosition: `0 0, 0 ${step}px, ${step}px -${step}px, -${step}px 0`,
      };
    case 'observation': {
      const lineStep = Math.round(36 * zoom);
      const midX = Math.round((CANVAS_WIDTH / 2) * zoom);
      const rightMarginX = midX + Math.round(80 * zoom);
      return {
        backgroundColor: '#ffffff',
        backgroundImage: `linear-gradient(to right, #ffffff 0px, #ffffff ${midX - 2}px, #94a3b8 ${midX - 2}px, #94a3b8 ${midX}px, transparent ${midX}px), linear-gradient(to right, transparent ${rightMarginX - 1}px, #fda4af ${rightMarginX - 1}px, #fda4af ${rightMarginX + 1}px, transparent ${rightMarginX + 1}px), repeating-linear-gradient(to bottom, transparent 0px, transparent ${lineStep - 1}px, #cbd5e1 ${lineStep - 1}px, #cbd5e1 ${lineStep}px)`,
      };
    }
    case 'unruled':
      return {
        backgroundColor: '#ffffff',
      };
    case 'dot':
    default: {
      const dotStep = Math.round(20 * zoom);
      return {
        backgroundColor: '#ffffff',
        backgroundImage: `radial-gradient(#cbd5e1 1px, transparent 1px)`,
        backgroundSize: `${dotStep}px ${dotStep}px`,
      };
    }
  }
}

interface Point {
  x: number;
  y: number;
}

interface WhiteboardBoard {
  id: string;
  title: string;
  kind: 'team' | 'personal';
  ownerId: string;
  ownerName: string;
  allowOthersEdit: boolean;
  createdAt: number;
  updatedAt: number;
}

interface WhiteboardElement {
  id: string;
  type: 'pen' | 'highlighter' | 'rect' | 'circle' | 'line' | 'arrow' | 'text' | 'image' | 'eraser';
  points: Point[];
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  strokeWidth: number;
  text: string;
  fontFamily?: string;
  fontBold?: boolean;
  fontItalic?: boolean;
  fontUnderline?: boolean;
  imageUrl?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: number;
}

const FONT_FAMILIES = [
  { label: 'Sans (Inter)', value: 'Inter, system-ui, sans-serif' },
  { label: 'Serif (Georgia)', value: 'Georgia, Cambria, serif' },
  { label: 'Mono (Code)', value: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  { label: 'Handwriting', value: '"Comic Sans MS", "Segoe Print", cursive' },
];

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

interface WhiteboardCursor {
  userId: string;
  username: string;
  x: number;
  y: number;
}

const COLORS = ['#0f172a', '#2563eb', '#dc2626', '#059669', '#d97706', '#facc15', '#7c3aed'];
const PIN_COLOR_STYLES: Record<PinColor, { bg: string; border: string; dot: string }> = {
  amber: { bg: 'bg-amber-50', border: 'border-amber-300', dot: 'bg-amber-500' },
  red: { bg: 'bg-red-50', border: 'border-red-300', dot: 'bg-red-500' },
  blue: { bg: 'bg-blue-50', border: 'border-blue-300', dot: 'bg-blue-500' },
  emerald: { bg: 'bg-emerald-50', border: 'border-emerald-300', dot: 'bg-emerald-500' },
};

const CANVAS_WIDTH = 2400;
const CANVAS_HEIGHT = 1500;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.5;

export function WhiteboardPage() {
  const { sessionToken, profile } = useAuth();
  const { createIssue, profiles, activeProjectId } = useBoard();
  const convex = useConvex();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const inlineOpenedAtRef = useRef<number>(0);
  const lastCursorSentRef = useRef<number>(0);
  const lastPointerPosRef = useRef<Point>({ x: 160, y: 160 });
  const copiedElementRef = useRef<WhiteboardElement | null>(null);
  const preferInternalCopyRef = useRef<boolean>(false);
  const uploadImageFileRef = useRef<((file: File, targetPos?: Point) => Promise<void>) | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [imageTick, setImageTick] = useState(0);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [selectedTarget, setSelectedTarget] = useState<SelectedBoardTarget>(null);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [editingPageId, setEditingPageId] = useState<string | null | undefined>(undefined);
  const [editingPageTitle, setEditingPageTitle] = useState('');
  const [graphScale, setGraphScale] = useState<GraphScaleConfig>(() => {
    try {
      const saved = localStorage.getItem('whitespace_graph_scale');
      if (saved) {
        return { ...DEFAULT_GRAPH_SCALE, ...JSON.parse(saved) };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_GRAPH_SCALE;
  });
  useEffect(() => {
    try {
      localStorage.setItem('whitespace_graph_scale', JSON.stringify(graphScale));
    } catch {
      // ignore storage errors
    }
  }, [graphScale]);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfArrangedPages, setPdfArrangedPages] = useState<
    { id: string | null; title: string; paperType: PaperType; included: boolean }[]
  >([]);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [newBoardModalOpen, setNewBoardModalOpen] = useState(false);
  const [newBoardTitle, setNewBoardTitle] = useState('');
  const [newBoardKind, setNewBoardKind] = useState<'team' | 'personal'>('team');
  const [newBoardAllowEdit, setNewBoardAllowEdit] = useState(false);

  useEffect(() => {
    setSelectedTarget(null);
    setSelectedPageId(null);
  }, [activeProjectId]);

  const boards =
    (useQuery(
      anyApi.whiteboard.listBoards,
      sessionToken
        ? { sessionToken, ...(activeProjectId ? { projectId: activeProjectId } : {}) }
        : 'skip'
    ) as WhiteboardBoard[] | undefined) ?? [];

  const activeBoard: WhiteboardBoard | null =
    selectedTarget && selectedTarget !== 'default-team'
      ? boards.find((b) => b.id === selectedTarget) ?? null
      : null;

  const isDefaultTeam = selectedTarget === 'default-team';
  const queryBoardId = isDefaultTeam ? undefined : activeBoard?.id;

  const data = useQuery(
    anyApi.whiteboard.getWhiteboard,
    sessionToken && selectedTarget !== null && (isDefaultTeam || queryBoardId)
      ? {
          sessionToken,
          ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
          ...(selectedPageId ? { pageId: selectedPageId } : {}),
        }
      : 'skip'
  ) as
    | {
        pages?: WhiteboardPageInfo[];
        activePaperType?: PaperType;
        elements: WhiteboardElement[];
        pins: WhiteboardPin[];
        cursors?: WhiteboardCursor[];
      }
    | undefined;

  const mCreateBoard = useMutation(anyApi.whiteboard.createPersonalBoard);
  const mToggleBoardEdit = useMutation(anyApi.whiteboard.toggleBoardEditAccess);
  const mDeleteBoard = useMutation(anyApi.whiteboard.deletePersonalBoard);
  const mAddPage = useMutation(anyApi.whiteboard.addPage);
  const mUpdatePagePaperType = useMutation(anyApi.whiteboard.updatePagePaperType);
  const mRenamePage = useMutation(anyApi.whiteboard.renamePage);
  const mDeletePage = useMutation(anyApi.whiteboard.deletePage);
  const mAddElement = useMutation(anyApi.whiteboard.addElement);
  const mUpdateElement = useMutation(anyApi.whiteboard.updateElement);
  const mDeleteElement = useMutation(anyApi.whiteboard.deleteElement);
  const mClearBoard = useMutation(anyApi.whiteboard.clearBoard);
  const mAddPin = useMutation(anyApi.whiteboard.addPin);
  const mUpdatePin = useMutation(anyApi.whiteboard.updatePin);
  const mDeletePin = useMutation(anyApi.whiteboard.deletePin);
  const mUpdateCursor = useMutation(anyApi.whiteboard.updateCursor);
  const mGenerateUploadUrl = useMutation(anyApi.board.generateUploadUrl);

  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<string>('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [eraserSize, setEraserSize] = useState<number>(24);
  const [highlighterSize, setHighlighterSize] = useState<number>(24);
  const [textFontSize, setTextFontSize] = useState<number>(20);
  const [textFontFamily, setTextFontFamily] = useState<string>('Inter, system-ui, sans-serif');
  const [textBold, setTextBold] = useState<boolean>(true);
  const [textItalic, setTextItalic] = useState<boolean>(false);
  const [textUnderline, setTextUnderline] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(0.85);
  const [expandedView, setExpandedView] = useState<boolean>(false);
  const [drawing, setDrawing] = useState(false);
  const [draftPoints, setDraftPoints] = useState<Point[]>([]);
  const [draftStart, setDraftStart] = useState<Point | null>(null);
  const [draftEnd, setDraftEnd] = useState<Point | null>(null);
  const [pendingElements, setPendingElements] = useState<WhiteboardElement[]>([]);

  const [pendingPinPos, setPendingPinPos] = useState<Point | null>(null);
  const [pinTitle, setPinTitle] = useState('');
  const [pinNote, setPinNote] = useState('');
  const [pinColor, setPinColor] = useState<PinColor>('amber');
  const [selectedPin, setSelectedPin] = useState<WhiteboardPin | null>(null);

  const [inlineText, setInlineText] = useState<{
    x: number;
    y: number;
    value: string;
    fontSize: number;
    fontFamily: string;
    fontBold: boolean;
    fontItalic: boolean;
    fontUnderline: boolean;
    editingId?: string;
  } | null>(null);

  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectDragMode, setSelectDragMode] = useState<'none' | 'move' | 'resize'>('none');
  const [selectStartPt, setSelectStartPt] = useState<Point | null>(null);
  const [selectOriginalEl, setSelectOriginalEl] = useState<WhiteboardElement | null>(null);
  const [optimisticUpdates, setOptimisticUpdates] = useState<
    Record<string, Partial<WhiteboardElement>>
  >({});

  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [convertCategory, setConvertCategory] = useState<IssueCategory>('general_ui');
  const [convertPriority, setConvertPriority] = useState<IssuePriority>('medium');
  const [convertSuccess, setConvertSuccess] = useState<string | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);
  const [brushHoverPos, setBrushHoverPos] = useState<Point | null>(null);
  const [ruler, setRuler] = useState({
    visible: false,
    x: 480,
    y: 360,
    angle: 0,
    length: 520,
  });
  const [protractor, setProtractor] = useState({
    visible: false,
    x: 820,
    y: 440,
    angle: 0,
    radius: 170,
  });
  const [protractorHoverAngle, setProtractorHoverAngle] = useState<number | null>(null);
  const [compass, setCompass] = useState({
    visible: false,
    x: 640,
    y: 420,
    radius: 140,
    angle: -35,
  });
  const lastEmptyClickRef = useRef<Point | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pages = data?.pages ?? [{ id: null, pageNumber: 1, title: 'Page 1', paperType: 'dot' as PaperType }];
  const activePaperType: PaperType = data?.activePaperType ?? 'dot';
  const currentPageObj =
    (selectedPageId ? pages.find((p) => p.id === selectedPageId) : pages[0]) ?? pages[0];
  const activePageIdForMutations = currentPageObj?.id ?? undefined;

  const elements = data?.elements ?? [];
  const pins = data?.pins ?? [];
  const cursors = (data?.cursors ?? []).filter((c) => c.userId !== profile?.id);

  // Reset local transient canvas state whenever switching boards or pages
  useEffect(() => {
    setPendingElements([]);
    setOptimisticUpdates({});
    setSelectedElementId(null);
    setUndoStack([]);
    setInlineText(null);
    setConfirmClear(false);
    lastEmptyClickRef.current = null;
  }, [selectedTarget, selectedPageId]);

  // Prune pending elements once the server query has synced them
  useEffect(() => {
    if (pendingElements.length === 0) return;
    const serverIds = new Set(elements.map((e) => e.id));
    if (pendingElements.some((p) => serverIds.has(p.id))) {
      setPendingElements((prev) => prev.filter((p) => !serverIds.has(p.id)));
    }
  }, [elements, pendingElements]);

  // Combine server elements with optimistic updates & pending strokes
  const mergedServerElements = elements.map((el) =>
    optimisticUpdates[el.id] ? { ...el, ...optimisticUpdates[el.id] } : el
  );
  const visiblePending = pendingElements.filter(
    (p) => !elements.some((e) => e.id === p.id)
  );
  const renderedElements = [...mergedServerElements, ...visiblePending];

  const isBoardOwnerOrAdmin = Boolean(
    activeBoard && (activeBoard.ownerId === profile?.id || profile?.role === 'owner')
  );
  const canDrawOnActiveBoard =
    isDefaultTeam ||
    activeBoard?.kind === 'team' ||
    Boolean(activeBoard && (isBoardOwnerOrAdmin || activeBoard.allowOthersEdit));

  const drawElement = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      el: Omit<WhiteboardElement, 'id' | 'createdBy' | 'createdByName' | 'createdAt'>
    ) => {
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.fillStyle = el.color;
      ctx.lineWidth = el.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if ((el.type === 'pen' || el.type === 'highlighter') && el.points.length > 0) {
        if (el.type === 'highlighter') {
          ctx.globalAlpha = 0.35;
        }
        ctx.beginPath();
        ctx.moveTo(el.points[0].x, el.points[0].y);
        for (let i = 1; i < el.points.length; i++) {
          ctx.lineTo(el.points[i].x, el.points[i].y);
        }
        ctx.stroke();
      } else if (el.type === 'eraser' && el.points.length > 0) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = el.strokeWidth;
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
      } else if (el.type === 'line') {
        ctx.beginPath();
        ctx.moveTo(el.x, el.y);
        ctx.lineTo(el.x + el.width, el.y + el.height);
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
        const fontSize = el.height >= 12 ? el.height : 18;
        const family = el.fontFamily || 'Inter, system-ui, sans-serif';
        const isBold = el.fontBold ?? true;
        const isItalic = el.fontItalic ?? false;
        const isUnderline = el.fontUnderline ?? false;
        ctx.font = `${isItalic ? 'italic ' : ''}${isBold ? '700 ' : '400 '}${fontSize}px ${family}`;
        ctx.fillText(el.text, el.x, el.y);
        if (isUnderline) {
          const metrics = ctx.measureText(el.text);
          const underlineY = el.y + Math.max(2, Math.round(fontSize * 0.12));
          ctx.beginPath();
          ctx.lineWidth = Math.max(1.5, Math.round(fontSize * 0.07));
          ctx.strokeStyle = el.color;
          ctx.moveTo(el.x, underlineY);
          ctx.lineTo(el.x + metrics.width, underlineY);
          ctx.stroke();
        }
      } else if (el.type === 'image' && el.imageUrl) {
        let img = imageCacheRef.current.get(el.imageUrl);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => setImageTick((t) => t + 1);
          img.src = el.imageUrl;
          imageCacheRef.current.set(el.imageUrl, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, el.x, el.y, el.width, el.height);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1;
          ctx.strokeRect(el.x, el.y, el.width, el.height);
        }
      }

      ctx.restore();
    },
    []
  );

  const getElementBounds = useCallback((el: WhiteboardElement) => {
    if (el.type === 'pen' || el.type === 'highlighter' || el.type === 'eraser') {
      if (el.points.length === 0) return { x: el.x, y: el.y, w: 20, h: 20 };
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (const p of el.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return { x: minX, y: minY, w: Math.max(16, maxX - minX), h: Math.max(16, maxY - minY) };
    }
    if (el.type === 'text') {
      const fontSize = el.height >= 12 ? el.height : 18;
      const approxW = Math.max(el.width || 0, Math.max(60, (el.text?.length ?? 1) * fontSize * 0.6));
      return {
        x: el.x,
        y: el.y - fontSize,
        w: approxW,
        h: fontSize * 1.3,
      };
    }
    return {
      x: Math.min(el.x, el.x + el.width),
      y: Math.min(el.y, el.y + el.height),
      w: Math.max(12, Math.abs(el.width)),
      h: Math.max(12, Math.abs(el.height)),
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    for (const el of renderedElements) {
      if (inlineText?.editingId === el.id) continue;
      drawElement(ctx, el);
    }

    // Draw selection box & resize handle
    if (tool === 'select' && selectedElementId) {
      const sel = renderedElements.find((e) => e.id === selectedElementId);
      if (sel && sel.type !== 'eraser') {
        const b = getElementBounds(sel);
        ctx.save();
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
        ctx.setLineDash([]);
        if (sel.type !== 'pen') {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#2563eb';
          ctx.lineWidth = 2;
          ctx.fillRect(b.x + b.w - 1, b.y + b.h - 1, 10, 10);
          ctx.strokeRect(b.x + b.w - 1, b.y + b.h - 1, 10, 10);
        }
        ctx.restore();
      }
    }

    if (drawing) {
      if (
        (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') &&
        draftPoints.length > 0
      ) {
        drawElement(ctx, {
          type: tool,
          points: draftPoints,
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          color,
          strokeWidth:
            tool === 'eraser'
              ? eraserSize
              : tool === 'highlighter'
              ? highlighterSize
              : strokeWidth,
          text: '',
        });
      } else if (
        (tool === 'rect' || tool === 'circle' || tool === 'line' || tool === 'arrow') &&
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
  }, [
    renderedElements,
    drawing,
    tool,
    draftPoints,
    draftStart,
    draftEnd,
    color,
    strokeWidth,
    drawElement,
    imageTick,
    selectedElementId,
    getElementBounds,
    inlineText?.editingId,
  ]);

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

  useEffect(() => {
    if (inlineText) {
      const id = requestAnimationFrame(() => {
        inlineInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [inlineText !== null]);

  const commitInlineText = async () => {
    if (!inlineText || !sessionToken) {
      setInlineText(null);
      return;
    }
    const trimmed = inlineText.value.trim();
    const editingId = inlineText.editingId;
    const x = inlineText.x;
    const y = inlineText.y;
    const fontSize = inlineText.fontSize;
    const fontFamily = inlineText.fontFamily;
    const fontBold = inlineText.fontBold;
    const fontItalic = inlineText.fontItalic;
    const fontUnderline = inlineText.fontUnderline;
    setInlineText(null);

    if (!trimmed) return;

    try {
      if (editingId) {
        setOptimisticUpdates((prev) => ({
          ...prev,
          [editingId]: { text: trimmed, fontFamily, fontBold, fontItalic, fontUnderline },
        }));
        await mUpdateElement({
          sessionToken,
          elementId: editingId,
          text: trimmed,
          fontFamily,
          fontBold,
          fontItalic,
          fontUnderline,
        });
        setOptimisticUpdates((prev) => {
          const next = { ...prev };
          delete next[editingId];
          return next;
        });
      } else {
        const savedId = (await mAddElement({
          sessionToken,
          ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
          ...(activePageIdForMutations ? { pageId: activePageIdForMutations } : {}),
          type: 'text',
          x,
          y,
          width: Math.max(60, Math.round(trimmed.length * fontSize * 0.6)),
          height: fontSize,
          color,
          strokeWidth,
          text: trimmed,
          fontFamily,
          fontBold,
          fontItalic,
          fontUnderline,
        })) as string;
        setUndoStack((prev) => [...prev.slice(-29), savedId]);
        setSelectedElementId(savedId);
        setTool('select');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save text');
    }
  };

  const findSelectableAt = (pt: Point): WhiteboardElement | undefined => {
    for (let i = renderedElements.length - 1; i >= 0; i--) {
      const el = renderedElements[i];
      if (el.type === 'eraser') continue;
      const b = getElementBounds(el);
      if (
        pt.x >= b.x - 8 &&
        pt.x <= b.x + b.w + 8 &&
        pt.y >= b.y - 8 &&
        pt.y <= b.y + b.h + 8
      ) {
        return el;
      }
    }
    return undefined;
  };

  const applyGeometrySnap = useCallback(
    (pt: Point, activeTool: Tool): Point => {
      if (activeTool !== 'pen' && activeTool !== 'highlighter' && activeTool !== 'line') {
        setProtractorHoverAngle(null);
        return pt;
      }

      if (ruler.visible) {
        const rad = (ruler.angle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = pt.x - ruler.x;
        const dy = pt.y - ruler.y;
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        const halfLen = ruler.length / 2 + 16;
        const halfH = 36;
        if (Math.abs(lx) <= halfLen) {
          if (Math.abs(ly - -halfH) <= 22) {
            return {
              x: Math.round(ruler.x + lx * cos - -halfH * sin),
              y: Math.round(ruler.y + lx * sin + -halfH * cos),
            };
          }
          if (Math.abs(ly - halfH) <= 22) {
            return {
              x: Math.round(ruler.x + lx * cos - halfH * sin),
              y: Math.round(ruler.y + lx * sin + halfH * cos),
            };
          }
        }
      }

      if (protractor.visible) {
        const rad = (protractor.angle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = pt.x - protractor.x;
        const dy = pt.y - protractor.y;
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        const dist = Math.hypot(lx, ly);
        if (ly <= 14 && Math.abs(dist - protractor.radius) <= 20) {
          const clampedLy = Math.min(0, ly);
          const localAngle = Math.atan2(-clampedLy, lx); // 0..PI
          const deg = Math.round((localAngle * 180) / Math.PI);
          setProtractorHoverAngle(deg);
          const sx = Math.cos(localAngle) * protractor.radius;
          const sy = -Math.sin(localAngle) * protractor.radius;
          return {
            x: Math.round(protractor.x + sx * cos - sy * sin),
            y: Math.round(protractor.y + sx * sin + sy * cos),
          };
        }
      }

      if (compass.visible) {
        const dx = pt.x - compass.x;
        const dy = pt.y - compass.y;
        const dist = Math.hypot(dx, dy);
        if (Math.abs(dist - compass.radius) <= 24 && dist > 1) {
          const ang = Math.atan2(dy, dx);
          return {
            x: Math.round(compass.x + Math.cos(ang) * compass.radius),
            y: Math.round(compass.y + Math.sin(ang) * compass.radius),
          };
        }
      }

      setProtractorHoverAngle(null);
      return pt;
    },
    [ruler, protractor, compass]
  );

  const handlePointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sessionToken) return;
    setErrorMsg(null);
    e.currentTarget.focus({ preventScroll: true });
    const pt = getCanvasPoint(e);

    if (inlineText) {
      await commitInlineText();
    }

    if (tool === 'pin') {
      setPendingPinPos(pt);
      setPinTitle('');
      setPinNote('');
      setPinColor('amber');
      return;
    }

    if (tool === 'select') {
      if (selectedElementId) {
        const sel = renderedElements.find((el) => el.id === selectedElementId);
        if (sel && sel.type !== 'pen' && sel.type !== 'eraser') {
          const b = getElementBounds(sel);
          if (
            Math.abs(pt.x - (b.x + b.w + 4)) <= 14 &&
            Math.abs(pt.y - (b.y + b.h + 4)) <= 14
          ) {
            if (!canDrawOnActiveBoard) {
              setErrorMsg('This personal board is View-Only.');
              return;
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            setSelectDragMode('resize');
            setSelectStartPt(pt);
            setSelectOriginalEl(sel);
            return;
          }
        }
      }

      const hit = findSelectableAt(pt);
      if (hit) {
        lastEmptyClickRef.current = null;
        setSelectedElementId(hit.id);
        if (canDrawOnActiveBoard) {
          e.currentTarget.setPointerCapture(e.pointerId);
          setSelectDragMode('move');
          setSelectStartPt(pt);
          setSelectOriginalEl(hit);
        }
      } else {
        setSelectedElementId(null);
        lastEmptyClickRef.current = canDrawOnActiveBoard ? pt : null;
      }
      return;
    }

    lastEmptyClickRef.current = null;

    if (!canDrawOnActiveBoard) {
      setErrorMsg('This personal board is View-Only. Use "Drop Pin" to leave feedback!');
      return;
    }

    if (tool === 'text') {
      e.preventDefault();
      inlineOpenedAtRef.current = Date.now();
      setInlineText({
        x: pt.x,
        y: pt.y + textFontSize,
        value: '',
        fontSize: textFontSize,
        fontFamily: textFontFamily,
        fontBold: textBold,
        fontItalic: textItalic,
        fontUnderline: textUnderline,
      });
      return;
    }

    setSelectedElementId(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrawing(true);
    const snappedPt = applyGeometrySnap(pt, tool);
    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      setDraftPoints([tool === 'eraser' ? pt : snappedPt]);
    } else {
      setDraftStart(snappedPt);
      setDraftEnd(snappedPt);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'select' || !canDrawOnActiveBoard) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const pt = {
      x: Math.round(((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH),
      y: Math.round(((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT),
    };
    const hit = findSelectableAt(pt);
    if (hit && hit.type === 'text') {
      inlineOpenedAtRef.current = Date.now();
      setInlineText({
        x: hit.x,
        y: hit.y,
        value: hit.text,
        fontSize: hit.height >= 12 ? hit.height : 18,
        fontFamily: hit.fontFamily || 'Inter, system-ui, sans-serif',
        fontBold: hit.fontBold ?? true,
        fontItalic: hit.fontItalic ?? false,
        fontUnderline: hit.fontUnderline ?? false,
        editingId: hit.id,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    lastPointerPosRef.current = pt;
    if (tool === 'highlighter' || tool === 'eraser') {
      setBrushHoverPos(pt);
    } else if (brushHoverPos !== null) {
      setBrushHoverPos(null);
    }

    if (sessionToken && Date.now() - lastCursorSentRef.current > 180) {
      lastCursorSentRef.current = Date.now();
      mUpdateCursor({
        sessionToken,
        ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
        x: pt.x,
        y: pt.y,
      }).catch(() => {});
    }

    if (tool === 'select' && selectDragMode !== 'none' && selectStartPt && selectOriginalEl) {
      const dx = pt.x - selectStartPt.x;
      const dy = pt.y - selectStartPt.y;

      if (selectDragMode === 'move') {
        if (selectOriginalEl.type === 'pen') {
          setOptimisticUpdates((prev) => ({
            ...prev,
            [selectOriginalEl.id]: {
              points: selectOriginalEl.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
            },
          }));
        } else {
          setOptimisticUpdates((prev) => ({
            ...prev,
            [selectOriginalEl.id]: {
              x: selectOriginalEl.x + dx,
              y: selectOriginalEl.y + dy,
            },
          }));
        }
      } else if (selectDragMode === 'resize') {
        if (selectOriginalEl.type === 'text') {
          const baseSize = selectOriginalEl.height >= 12 ? selectOriginalEl.height : 18;
          const nextFontSize = Math.max(12, Math.min(96, Math.round(baseSize + dy * 0.6)));
          setOptimisticUpdates((prev) => ({
            ...prev,
            [selectOriginalEl.id]: {
              height: nextFontSize,
              width: Math.max(60, Math.round((selectOriginalEl.text?.length ?? 1) * nextFontSize * 0.6)),
            },
          }));
        } else {
          const minDim = 20;
          const newW =
            selectOriginalEl.width >= 0
              ? Math.max(minDim, selectOriginalEl.width + dx)
              : Math.min(-minDim, selectOriginalEl.width + dx);
          const newH =
            selectOriginalEl.height >= 0
              ? Math.max(minDim, selectOriginalEl.height + dy)
              : Math.min(-minDim, selectOriginalEl.height + dy);
          setOptimisticUpdates((prev) => ({
            ...prev,
            [selectOriginalEl.id]: { width: newW, height: newH },
          }));
        }
      }
      return;
    }

    if (!drawing) return;
    const snappedPt = applyGeometrySnap(pt, tool);
    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      setDraftPoints((prev) => [...prev, tool === 'eraser' ? pt : snappedPt]);
    } else {
      setDraftEnd(snappedPt);
    }
  };

  const handleUndo = useCallback(async () => {
    if (!sessionToken || undoStack.length === 0) return;
    const lastId = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    try {
      await mDeleteElement({ sessionToken, elementId: lastId });
    } catch {
      // Element may already be deleted
    }
  }, [mDeleteElement, sessionToken, undoStack]);

  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (
        !isTyping &&
        !inlineText &&
        tool === 'select' &&
        lastEmptyClickRef.current &&
        canDrawOnActiveBoard &&
        selectedTarget !== null &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.length === 1
      ) {
        e.preventDefault();
        e.stopPropagation();
        const pt = lastEmptyClickRef.current;
        lastEmptyClickRef.current = null;
        inlineOpenedAtRef.current = Date.now();
        setInlineText({
          x: pt.x,
          y: pt.y + textFontSize,
          value: e.key,
          fontSize: textFontSize,
          fontFamily: textFontFamily,
          fontBold: textBold,
          fontItalic: textItalic,
          fontUnderline: textUnderline,
        });
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (isTyping) return;
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !isTyping) {
        if (!selectedElementId) return;
        const sel = renderedElements.find((el) => el.id === selectedElementId);
        if (!sel || sel.type === 'eraser') return;
        copiedElementRef.current = sel;
        preferInternalCopyRef.current = true;
        if (sel.type === 'text' && sel.text) {
          navigator.clipboard?.writeText(sel.text).catch(() => {});
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElementId && !isTyping) {
        if (!sessionToken || !canDrawOnActiveBoard) return;
        e.preventDefault();
        const idToDelete = selectedElementId;
        setSelectedElementId(null);
        try {
          await mDeleteElement({ sessionToken, elementId: idToDelete });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to delete element');
        }
      }
    };

    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (isTyping || selectedTarget === null || !sessionToken) return;

      if (!canDrawOnActiveBoard) {
        setErrorMsg('This personal board is View-Only.');
        return;
      }

      const copied = copiedElementRef.current;

      if (preferInternalCopyRef.current && copied && copied.type !== 'eraser') {
        e.preventDefault();
        if (copied.type === 'image') {
          if (copied.imageUrl) {
            try {
              const res = await fetch(copied.imageUrl);
              const blob = await res.blob();
              const file = new File([blob], 'copied-image.png', {
                type: blob.type || 'image/png',
              });
              await uploadImageFileRef.current?.(file, {
                x: copied.x + 30,
                y: copied.y + 30,
              });
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : 'Failed to paste image');
            }
          }
          return;
        }
        try {
          const id = (await mAddElement({
            sessionToken,
            ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
            ...(activePageIdForMutations ? { pageId: activePageIdForMutations } : {}),
            type: copied.type,
            ...(copied.points.length > 0
              ? { points: copied.points.map((p) => ({ x: p.x + 30, y: p.y + 30 })) }
              : {}),
            x: copied.x + 30,
            y: copied.y + 30,
            width: copied.width,
            height: copied.height,
            color: copied.color,
            strokeWidth: copied.strokeWidth,
            ...(copied.text ? { text: copied.text } : {}),
            ...(copied.fontFamily ? { fontFamily: copied.fontFamily } : {}),
            ...(copied.fontBold !== undefined ? { fontBold: copied.fontBold } : {}),
            ...(copied.fontItalic !== undefined ? { fontItalic: copied.fontItalic } : {}),
            ...(copied.fontUnderline !== undefined
              ? { fontUnderline: copied.fontUnderline }
              : {}),
          })) as string;
          copiedElementRef.current = {
            ...copied,
            x: copied.x + 30,
            y: copied.y + 30,
            points: copied.points.map((p) => ({ x: p.x + 30, y: p.y + 30 })),
          };
          setUndoStack((prev) => [...prev.slice(-29), id]);
          setSelectedElementId(id);
          setTool('select');
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to paste element');
        }
        return;
      }

      const items = Array.from(e.clipboardData?.items ?? []);
      const imageItem = items.find((it) => it.type.startsWith('image/'));
      if (imageItem) {
        const file = imageItem.getAsFile();
        if (file) {
          e.preventDefault();
          await uploadImageFileRef.current?.(file, lastPointerPosRef.current);
          return;
        }
      }

      const pastedText = e.clipboardData?.getData('text/plain')?.trim();

      if (pastedText) {
        e.preventDefault();
        const isInternalTextCopy = copied?.type === 'text' && copied.text === pastedText;
        const x = isInternalTextCopy ? copied.x + 30 : lastPointerPosRef.current.x;
        const y = isInternalTextCopy ? copied.y + 30 : lastPointerPosRef.current.y;
        const fontSize = isInternalTextCopy && copied.height >= 12 ? copied.height : 18;
        try {
          const id = (await mAddElement({
            sessionToken,
            ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
            ...(activePageIdForMutations ? { pageId: activePageIdForMutations } : {}),
            type: 'text',
            x,
            y,
            width: Math.max(60, Math.round(pastedText.length * fontSize * 0.6)),
            height: fontSize,
            color: isInternalTextCopy ? copied.color : color,
            strokeWidth,
            text: pastedText,
          })) as string;
          setUndoStack((prev) => [...prev.slice(-29), id]);
          setSelectedElementId(id);
          setTool('select');
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to paste text');
        }
        return;
      }

      if (copied && copied.type !== 'image' && copied.type !== 'eraser') {
        e.preventDefault();
        try {
          const id = (await mAddElement({
            sessionToken,
            ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
            ...(activePageIdForMutations ? { pageId: activePageIdForMutations } : {}),
            type: copied.type,
            ...(copied.points.length > 0
              ? { points: copied.points.map((p) => ({ x: p.x + 30, y: p.y + 30 })) }
              : {}),
            x: copied.x + 30,
            y: copied.y + 30,
            width: copied.width,
            height: copied.height,
            color: copied.color,
            strokeWidth: copied.strokeWidth,
            ...(copied.text ? { text: copied.text } : {}),
          })) as string;
          setUndoStack((prev) => [...prev.slice(-29), id]);
          setSelectedElementId(id);
          setTool('select');
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to paste element');
        }
      }
    };

    const onWindowBlur = () => {
      preferInternalCopyRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    handleUndo,
    selectedElementId,
    renderedElements,
    sessionToken,
    canDrawOnActiveBoard,
    mDeleteElement,
    selectedTarget,
    mAddElement,
    queryBoardId,
    activePageIdForMutations,
    color,
    strokeWidth,
    tool,
    inlineText,
    textFontSize,
    textFontFamily,
    textBold,
    textItalic,
    textUnderline,
  ]);

  const handleExportPng = () => {
    const layerCanvas = document.createElement('canvas');
    layerCanvas.width = CANVAS_WIDTH;
    layerCanvas.height = CANVAS_HEIGHT;
    const layerCtx = layerCanvas.getContext('2d');
    if (!layerCtx) return;

    for (const el of elements) {
      drawElement(layerCtx, el);
    }

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = CANVAS_WIDTH;
    exportCanvas.height = CANVAS_HEIGHT;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.drawImage(layerCanvas, 0, 0);

    const link = document.createElement('a');
    link.download = `whitespace-${activeBoard?.title ?? 'team-board'}.png`.replace(/\s+/g, '-').toLowerCase();
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
  };

  const drawPaperToCanvas = (ctx: CanvasRenderingContext2D, paper: PaperType) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    if (paper === 'lined') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      for (let y = 36; y < CANVAS_HEIGHT; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(120, 0);
      ctx.lineTo(120, CANVAS_HEIGHT);
      ctx.stroke();
    } else if (paper === 'dot') {
      ctx.fillStyle = '#cbd5e1';
      for (let x = 20; x < CANVAS_WIDTH; x += 20) {
        for (let y = 20; y < CANVAS_HEIGHT; y += 20) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    } else if (paper === 'grid') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      for (let x = 28; x < CANVAS_WIDTH; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_HEIGHT);
        ctx.stroke();
      }
      for (let y = 28; y < CANVAS_HEIGHT; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
      }
    } else if (paper === 'graph') {
      const major = Math.max(20, graphScale.majorStep);
      const subs = Math.max(2, Math.min(10, graphScale.subdivisions));
      const minor = major / subs;
      const palette = GRAPH_COLOR_PALETTES[graphScale.colorScheme] ?? GRAPH_COLOR_PALETTES.green;

      ctx.strokeStyle = palette.minor;
      ctx.lineWidth = 1;
      for (let x = minor; x < CANVAS_WIDTH; x += minor) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_HEIGHT);
        ctx.stroke();
      }
      for (let y = minor; y < CANVAS_HEIGHT; y += minor) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
      }

      ctx.strokeStyle = palette.major;
      ctx.lineWidth = 1.5;
      for (let x = major; x < CANVAS_WIDTH; x += major) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_HEIGHT);
        ctx.stroke();
      }
      for (let y = major; y < CANVAS_HEIGHT; y += major) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
      }
    } else if (paper === 'chequered') {
      ctx.fillStyle = '#f1f5f9';
      const s = 28;
      for (let x = 0; x < CANVAS_WIDTH; x += s) {
        for (let y = 0; y < CANVAS_HEIGHT; y += s) {
          if (((x / s + y / s) | 0) % 2 === 0) {
            ctx.fillRect(x, y, s, s);
          }
        }
      }
    } else if (paper === 'observation') {
      const midX = CANVAS_WIDTH / 2;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      for (let y = 36; y < CANVAS_HEIGHT; y += 36) {
        ctx.beginPath();
        ctx.moveTo(midX, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(midX, 0);
      ctx.lineTo(midX, CANVAS_HEIGHT);
      ctx.stroke();
      ctx.strokeStyle = '#fda4af';
      ctx.beginPath();
      ctx.moveTo(midX + 80, 0);
      ctx.lineTo(midX + 80, CANVAS_HEIGHT);
      ctx.stroke();
    }
  };

  const handleOpenPdfModal = () => {
    setPdfArrangedPages(
      pages.map((pg) => ({
        id: pg.id,
        title: pg.title,
        paperType: pg.paperType,
        included: true,
      }))
    );
    setPdfModalOpen(true);
  };

  const handleExportPdf = async () => {
    if (!sessionToken) return;
    const selected = pdfArrangedPages.filter((p) => p.included);
    if (selected.length === 0) {
      setErrorMsg('Select at least one page to export.');
      return;
    }

    setExportingPdf(true);
    setErrorMsg(null);
    try {
      const allPagesData = (await convex.query(anyApi.whiteboard.getAllBoardPagesData, {
        sessionToken,
        ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
      })) as {
        id: string | null;
        title: string;
        paperType: PaperType;
        elements: WhiteboardElement[];
      }[];

      // Preload all images across selected pages
      const imageUrls = new Set<string>();
      for (const p of allPagesData) {
        for (const el of p.elements) {
          if (el.type === 'image' && el.imageUrl) {
            imageUrls.add(el.imageUrl);
          }
        }
      }
      await Promise.all(
        Array.from(imageUrls).map(
          (url) =>
            new Promise<void>((resolve) => {
              if (imageCacheRef.current.get(url)?.complete) {
                resolve();
                return;
              }
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => {
                imageCacheRef.current.set(url, img);
                resolve();
              };
              img.onerror = () => resolve();
              img.src = url;
            })
        )
      );

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'px',
        format: [CANVAS_WIDTH, CANVAS_HEIGHT],
      });

      selected.forEach((arranged, index) => {
        const pageData = allPagesData.find((p) => p.id === arranged.id) ?? allPagesData[0];
        if (!pageData) return;

        const layerCanvas = document.createElement('canvas');
        layerCanvas.width = CANVAS_WIDTH;
        layerCanvas.height = CANVAS_HEIGHT;
        const layerCtx = layerCanvas.getContext('2d')!;
        for (const el of pageData.elements) {
          drawElement(layerCtx, el);
        }

        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = CANVAS_WIDTH;
        pageCanvas.height = CANVAS_HEIGHT;
        const pageCtx = pageCanvas.getContext('2d')!;
        drawPaperToCanvas(pageCtx, pageData.paperType);
        pageCtx.drawImage(layerCanvas, 0, 0);

        if (index > 0) {
          pdf.addPage([CANVAS_WIDTH, CANVAS_HEIGHT], 'landscape');
        }
        pdf.addImage(
          pageCanvas.toDataURL('image/jpeg', 0.92),
          'JPEG',
          0,
          0,
          CANVAS_WIDTH,
          CANVAS_HEIGHT
        );
      });

      const fileName = `whitespace-${activeBoard?.title ?? 'team-notebook'}.pdf`
        .replace(/\s+/g, '-')
        .toLowerCase();
      pdf.save(fileName);
      setPdfModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to export PDF');
    } finally {
      setExportingPdf(false);
    }
  };

  const uploadImageFile = useCallback(
    async (file: File, targetPos?: Point) => {
      if (!sessionToken) return;
      if (!canDrawOnActiveBoard) {
        setErrorMsg('This personal board is View-Only.');
        return;
      }
      if (!file.type.startsWith('image/')) {
        setErrorMsg('Please select a valid image file (PNG, JPG, WEBP, GIF).');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg('Image must be under 10 MB.');
        return;
      }

      setUploadingImage(true);
      setErrorMsg(null);

      try {
        const objectUrl = URL.createObjectURL(file);
        const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const probe = new Image();
          probe.onload = () => {
            const maxW = 560;
            const scale = probe.naturalWidth > maxW ? maxW / probe.naturalWidth : 1;
            resolve({
              w: Math.max(80, Math.round(probe.naturalWidth * scale)),
              h: Math.max(60, Math.round(probe.naturalHeight * scale)),
            });
            URL.revokeObjectURL(objectUrl);
          };
          probe.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('Could not read image dimensions.'));
          };
          probe.src = objectUrl;
        });

        const postUrl = (await mGenerateUploadUrl({ sessionToken })) as string;
        const uploadRes = await fetch(postUrl, {
          method: 'POST',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!uploadRes.ok) throw new Error('Failed to upload image.');
        const { storageId } = (await uploadRes.json()) as { storageId: string };

        const offset = (elements.filter((el) => el.type === 'image').length % 5) * 40;
        const x = targetPos ? targetPos.x : 120 + offset;
        const y = targetPos ? targetPos.y : 100 + offset;

        const id = (await mAddElement({
          sessionToken,
          ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
          ...(activePageIdForMutations ? { pageId: activePageIdForMutations } : {}),
          type: 'image',
          x,
          y,
          width: dims.w,
          height: dims.h,
          color,
          strokeWidth,
          storageId,
        })) as string;
        setUndoStack((prev) => [...prev.slice(-29), id]);
        setSelectedElementId(id);
        setTool('select');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to import image');
      } finally {
        setUploadingImage(false);
      }
    },
    [
      sessionToken,
      canDrawOnActiveBoard,
      mGenerateUploadUrl,
      elements,
      mAddElement,
      queryBoardId,
      activePageIdForMutations,
      color,
      strokeWidth,
    ]
  );

  const handleImportImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadImageFile(file);
  };

  uploadImageFileRef.current = uploadImageFile;

  const handlePointerUp = async () => {
    if (tool === 'select' && selectDragMode !== 'none' && selectOriginalEl && sessionToken) {
      const id = selectOriginalEl.id;
      const patch = optimisticUpdates[id];
      setSelectDragMode('none');
      setSelectStartPt(null);
      setSelectOriginalEl(null);

      if (patch) {
        try {
          await mUpdateElement({
            sessionToken,
            elementId: id,
            ...(patch.x !== undefined ? { x: patch.x } : {}),
            ...(patch.y !== undefined ? { y: patch.y } : {}),
            ...(patch.width !== undefined ? { width: patch.width } : {}),
            ...(patch.height !== undefined ? { height: patch.height } : {}),
            ...(patch.points !== undefined ? { points: patch.points } : {}),
          });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to update element');
        } finally {
          setOptimisticUpdates((prev) => {
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }
      }
      return;
    }

    if (!drawing || !sessionToken) return;

    const currentTool = tool;
    const currentPoints = draftPoints;
    const startPt = draftStart;
    const endPt = draftEnd;

    setDrawing(false);
    setDraftPoints([]);
    setDraftStart(null);
    setDraftEnd(null);

    const tempId = `pending-${Date.now()}-${Math.random()}`;
    let pendingEl: WhiteboardElement | null = null;

    if (
      (currentTool === 'pen' || currentTool === 'highlighter' || currentTool === 'eraser') &&
      currentPoints.length > 0
    ) {
      let pointsToSave =
        currentPoints.length === 1 ? [currentPoints[0], currentPoints[0]] : currentPoints;
      let strokeToSave =
        currentTool === 'eraser'
          ? eraserSize
          : currentTool === 'highlighter'
          ? highlighterSize
          : strokeWidth;

      // Auto-highlight entire textbox when clicking on text with Highlighter
      if (currentTool === 'highlighter') {
        const first = currentPoints[0];
        const last = currentPoints[currentPoints.length - 1];
        const dragDist = Math.hypot(last.x - first.x, last.y - first.y);
        if (dragDist < 12) {
          const hit = findSelectableAt(first);
          if (hit && hit.type === 'text') {
            const b = getElementBounds(hit);
            pointsToSave = [
              { x: b.x - 4, y: b.y + b.h * 0.52 },
              { x: b.x + b.w + 4, y: b.y + b.h * 0.52 },
            ];
            strokeToSave = Math.max(16, Math.round(b.h * 0.9));
          }
        }
      }

      pendingEl = {
        id: tempId,
        type: currentTool,
        points: pointsToSave,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        color,
        strokeWidth: strokeToSave,
        text: '',
        createdBy: profile?.id ?? '',
        createdByName: profile?.username ?? '',
        createdAt: Date.now(),
      };
    } else if (
      (currentTool === 'rect' ||
        currentTool === 'circle' ||
        currentTool === 'line' ||
        currentTool === 'arrow') &&
      startPt &&
      endPt
    ) {
      const w = endPt.x - startPt.x;
      const h = endPt.y - startPt.y;
      if (Math.abs(w) > 4 || Math.abs(h) > 4) {
        pendingEl = {
          id: tempId,
          type: currentTool,
          points: [],
          x: startPt.x,
          y: startPt.y,
          width: w,
          height: h,
          color,
          strokeWidth,
          text: '',
          createdBy: profile?.id ?? '',
          createdByName: profile?.username ?? '',
          createdAt: Date.now(),
        };
      }
    }

    if (!pendingEl) return;

    setPendingElements((prev) => [...prev, pendingEl!]);

    try {
      const savedId = (await mAddElement({
        sessionToken,
        ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
        ...(activePageIdForMutations ? { pageId: activePageIdForMutations } : {}),
        type: pendingEl.type,
        ...(pendingEl.points.length > 0 ? { points: pendingEl.points } : {}),
        x: pendingEl.x,
        y: pendingEl.y,
        width: pendingEl.width,
        height: pendingEl.height,
        color: pendingEl.color,
        strokeWidth: pendingEl.strokeWidth,
      })) as string;

      // Swap tempId to real savedId so visiblePending deduplicates seamlessly with server elements
      setPendingElements((prev) =>
        prev.map((item) => (item.id === tempId ? { ...item, id: savedId } : item))
      );
      setUndoStack((prev) => [...prev.slice(-29), savedId]);
    } catch (err) {
      setPendingElements((prev) => prev.filter((item) => item.id !== tempId));
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save drawing');
    }
  };

  const handleCreatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || !pendingPinPos || !pinTitle.trim()) return;
    try {
      await mAddPin({
        sessionToken,
        ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
        ...(activePageIdForMutations ? { pageId: activePageIdForMutations } : {}),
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

  const handleCreatePersonalBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || !newBoardTitle.trim()) return;
    setErrorMsg(null);
    try {
      const createdId = (await mCreateBoard({
        sessionToken,
        ...(activeProjectId ? { projectId: activeProjectId } : {}),
        title: newBoardTitle,
        kind: newBoardKind,
        allowOthersEdit: newBoardKind === 'team' ? true : newBoardAllowEdit,
      })) as string;
      setNewBoardModalOpen(false);
      setNewBoardTitle('');
      setNewBoardAllowEdit(false);
      setSelectedTarget(createdId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create board');
    }
  };

  const canClear =
    isDefaultTeam || activeBoard?.kind === 'team'
      ? profile?.role === 'owner' || profile?.role === 'developer'
      : isBoardOwnerOrAdmin;

  const tools: { id: Tool; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'select', label: 'Select', icon: MousePointer },
    { id: 'pen', label: 'Draw', icon: PenTool },
    { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
    { id: 'rect', label: 'Box / Card', icon: Square },
    { id: 'circle', label: 'Circle', icon: Circle },
    { id: 'line', label: 'Line', icon: Minus },
    { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
    { id: 'text', label: 'Text', icon: Type },
    { id: 'pin', label: 'Drop Pin', icon: MapPin },
    { id: 'eraser', label: 'Eraser', icon: Eraser },
  ];

  const teamBoards = boards.filter((b) => b.kind === 'team');
  const personalBoards = boards.filter((b) => b.kind === 'personal');
  const canCreateTeamBoard = profile?.role === 'owner' || profile?.role === 'developer';

  return (
    <div className="space-y-4">
      {selectedTarget === null ? (
        /* Whiteboards Directory / List View */
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Design Whiteboards</h1>
              <p className="text-sm text-slate-500">
                Select a public team whiteboard or personal draft to open and collaborate in real time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewBoardKind(canCreateTeamBoard ? 'team' : 'personal');
                setNewBoardModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>New Whiteboard</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="underline font-medium">
                Dismiss
              </button>
            </div>
          )}

          {/* Public / Team Whiteboards Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-500" />
                Public Team Whiteboards ({1 + teamBoards.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* Default Main Team Whiteboard */}
              <button
                type="button"
                onClick={() => setSelectedTarget('default-team')}
                className="text-left bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md hover:border-slate-300 transition-all flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <LayoutGrid className="h-4 w-4 text-blue-600" />
                    Main Team Whiteboard
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-medium">
                    Public
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Primary shared canvas for overall product architecture and layouts.
                </p>
                <div className="text-[11px] text-slate-400 pt-1">
                  Open to all team members
                </div>
              </button>

              {teamBoards.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedTarget(b.id)}
                  className="text-left bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md hover:border-slate-300 transition-all flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {b.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-medium shrink-0">
                      Public
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Created by {b.ownerName}
                  </p>
                  <div className="text-[11px] text-slate-400 pt-1">
                    Updated {formatRelativeTime(new Date(b.updatedAt).toISOString())}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Personal & Member Whiteboards Section */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <User className="h-4 w-4 text-slate-500" />
              Personal &amp; Member Whiteboards ({personalBoards.length})
            </h2>
            {personalBoards.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                No personal whiteboards yet. Click <strong>New Whiteboard</strong> to create a personal draft.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {personalBoards.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedTarget(b.id)}
                    className="text-left bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md hover:border-slate-300 transition-all flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {b.title}
                      </span>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-md border text-[11px] font-medium shrink-0',
                          b.allowOthersEdit
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        )}
                      >
                        {b.allowOthersEdit ? 'Editable' : 'View Only'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      by {b.ownerName} {b.ownerId === profile?.id ? '(Yours)' : ''}
                    </p>
                    <div className="text-[11px] text-slate-400 pt-1">
                      Updated {formatRelativeTime(new Date(b.updatedAt).toISOString())}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Active Whiteboard Canvas View */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setSelectedTarget(null);
                  setSelectedPageId(null);
                  setExpandedView(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Whiteboards</span>
              </button>

              <select
                aria-label="Switch active whiteboard"
                value={selectedTarget}
                onChange={(e) => {
                  setSelectedTarget(e.target.value);
                  setSelectedPageId(null);
                }}
                className="px-3 py-1.5 text-sm font-semibold bg-white border border-slate-200 rounded-lg text-slate-900"
              >
                <option value="default-team">Main Team Whiteboard (Public)</option>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.kind === 'team' ? 'Public' : `by ${b.ownerName}`})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setNewBoardKind(canCreateTeamBoard ? 'team' : 'personal');
                  setNewBoardModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Board</span>
              </button>

              {activeBoard && isBoardOwnerOrAdmin && (
                <>
                  {activeBoard.kind === 'personal' && (
                    <button
                      type="button"
                      onClick={() =>
                        sessionToken &&
                        mToggleBoardEdit({
                          sessionToken,
                          boardId: activeBoard.id,
                          allowOthersEdit: !activeBoard.allowOthersEdit,
                        })
                      }
                      className={cn(
                        'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors',
                        activeBoard.allowOthersEdit
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      )}
                    >
                      {activeBoard.allowOthersEdit ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" />
                          <span>Others Can Edit</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>View-Only for Others</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={async () => {
                      if (sessionToken) {
                        await mDeleteBoard({ sessionToken, boardId: activeBoard.id });
                        setSelectedTarget(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Board</span>
                  </button>
                </>
              )}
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
          {/* Drawing Toolbar */}
          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center flex-wrap gap-1">
              {tools.map((t) => {
                const Icon = t.icon;
                const active = tool === t.id;
                const disabled = !canDrawOnActiveBoard && t.id !== 'select' && t.id !== 'pin';
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setTool(t.id);
                      if (t.id === 'highlighter' && color === '#0f172a') {
                        setColor('#facc15');
                      }
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-40',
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

              <div className="h-4 w-px bg-slate-200 mx-1 hidden sm:block" />
              <button
                type="button"
                onClick={() => setRuler((r) => ({ ...r, visible: !r.visible }))}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors',
                  ruler.visible
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )}
                title="Toggle Geometry Ruler (drag, rotate & snap straight lines)"
              >
                <Ruler className="h-3.5 w-3.5" />
                <span>Ruler</span>
              </button>
              <button
                type="button"
                onClick={() => setProtractor((p) => ({ ...p, visible: !p.visible }))}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors',
                  protractor.visible
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )}
                title="Toggle Geometry Protractor (measure angles & snap arcs)"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Protractor</span>
              </button>
              <button
                type="button"
                onClick={() => setCompass((c) => ({ ...c, visible: !c.visible }))}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors',
                  compass.visible
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )}
                title="Toggle Geometry Compass (draw circles & snap arcs to radius)"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Compass</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 hidden sm:inline">
                {pins.length} {pins.length === 1 ? 'pin' : 'pins'}
              </span>

              <div className="flex items-center gap-1.5">
                {COLORS.map((c) => {
                  const selectedEl =
                    tool === 'select' && selectedElementId
                      ? renderedElements.find((el) => el.id === selectedElementId)
                      : undefined;
                  const activeColor = selectedEl ? selectedEl.color : color;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={async () => {
                        setColor(c);
                        if (selectedEl && sessionToken && canDrawOnActiveBoard) {
                          setOptimisticUpdates((prev) => ({
                            ...prev,
                            [selectedEl.id]: { color: c },
                          }));
                          try {
                            await mUpdateElement({
                              sessionToken,
                              elementId: selectedEl.id,
                              color: c,
                            });
                          } finally {
                            setOptimisticUpdates((prev) => {
                              const next = { ...prev };
                              delete next[selectedEl.id];
                              return next;
                            });
                          }
                        }
                      }}
                      className={cn(
                        'h-5 w-5 rounded-full border transition-transform',
                        activeColor === c
                          ? 'ring-2 ring-slate-900 ring-offset-1 scale-110'
                          : 'border-slate-300'
                      )}
                      style={{ backgroundColor: c }}
                      aria-label={`Select color ${c}`}
                    />
                  );
                })}
                {(() => {
                  const selectedEl =
                    tool === 'select' && selectedElementId
                      ? renderedElements.find((el) => el.id === selectedElementId)
                      : undefined;
                  const activeColor = selectedEl ? selectedEl.color : color;
                  return (
                    <label
                      className="relative h-5 w-5 rounded-full border border-slate-300 cursor-pointer overflow-hidden flex items-center justify-center bg-gradient-to-tr from-rose-400 via-amber-300 to-sky-500 hover:scale-110 transition-transform"
                      title="Custom color picker"
                    >
                      <input
                        type="color"
                        aria-label="Custom color picker"
                        value={activeColor}
                        onChange={async (e) => {
                          const c = e.target.value;
                          setColor(c);
                          if (selectedEl && sessionToken && canDrawOnActiveBoard) {
                            setOptimisticUpdates((prev) => ({
                              ...prev,
                              [selectedEl.id]: { color: c },
                            }));
                            try {
                              await mUpdateElement({
                                sessionToken,
                                elementId: selectedEl.id,
                                color: c,
                              });
                            } finally {
                              setOptimisticUpdates((prev) => {
                                const next = { ...prev };
                                delete next[selectedEl.id];
                                return next;
                              });
                            }
                          }
                        }}
                        className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                      />
                    </label>
                  );
                })()}
              </div>

              {tool === 'eraser' ? (
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                  <span className="text-[11px] font-medium text-slate-600">Eraser:</span>
                  <input
                    type="range"
                    aria-label="Eraser size"
                    min={8}
                    max={150}
                    step={2}
                    value={eraserSize}
                    onChange={(e) => setEraserSize(Number(e.target.value))}
                    className="w-24 accent-slate-900 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-slate-700 w-10 text-right">
                    {eraserSize}px
                  </span>
                </div>
              ) : tool === 'highlighter' ? (
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                  <span className="text-[11px] font-medium text-slate-600">Highlighter:</span>
                  <input
                    type="range"
                    aria-label="Highlighter size"
                    min={8}
                    max={150}
                    step={2}
                    value={highlighterSize}
                    onChange={(e) => setHighlighterSize(Number(e.target.value))}
                    className="w-24 accent-slate-900 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-slate-700 w-10 text-right">
                    {highlighterSize}px
                  </span>
                </div>
              ) : tool === 'text' ||
                (tool === 'select' &&
                  selectedElementId &&
                  renderedElements.find((el) => el.id === selectedElementId)?.type === 'text') ? (
                (() => {
                  const selectedTextEl =
                    tool === 'select' && selectedElementId
                      ? renderedElements.find((el) => el.id === selectedElementId)
                      : undefined;
                  const currentSize = selectedTextEl
                    ? selectedTextEl.height >= 12
                      ? selectedTextEl.height
                      : 18
                    : inlineText
                      ? inlineText.fontSize
                      : textFontSize;
                  const currentFamily = selectedTextEl
                    ? selectedTextEl.fontFamily || 'Inter, system-ui, sans-serif'
                    : inlineText
                      ? inlineText.fontFamily
                      : textFontFamily;
                  const currentBold = selectedTextEl
                    ? selectedTextEl.fontBold ?? true
                    : inlineText
                      ? inlineText.fontBold
                      : textBold;
                  const currentItalic = selectedTextEl
                    ? selectedTextEl.fontItalic ?? false
                    : inlineText
                      ? inlineText.fontItalic
                      : textItalic;
                  const currentUnderline = selectedTextEl
                    ? selectedTextEl.fontUnderline ?? false
                    : inlineText
                      ? inlineText.fontUnderline
                      : textUnderline;

                  const applyTextStyle = async (patch: {
                    fontFamily?: string;
                    fontBold?: boolean;
                    fontItalic?: boolean;
                    fontUnderline?: boolean;
                  }) => {
                    if (patch.fontFamily !== undefined) setTextFontFamily(patch.fontFamily);
                    if (patch.fontBold !== undefined) setTextBold(patch.fontBold);
                    if (patch.fontItalic !== undefined) setTextItalic(patch.fontItalic);
                    if (patch.fontUnderline !== undefined) setTextUnderline(patch.fontUnderline);
                    if (inlineText) {
                      setInlineText((prev) => (prev ? { ...prev, ...patch } : null));
                    }
                    if (selectedTextEl && sessionToken && canDrawOnActiveBoard) {
                      setOptimisticUpdates((prev) => ({
                        ...prev,
                        [selectedTextEl.id]: {
                          ...(prev[selectedTextEl.id] ?? {}),
                          ...patch,
                        },
                      }));
                      try {
                        await mUpdateElement({
                          sessionToken,
                          elementId: selectedTextEl.id,
                          ...patch,
                        });
                      } finally {
                        setOptimisticUpdates((prev) => {
                          const next = { ...prev };
                          delete next[selectedTextEl.id];
                          return next;
                        });
                      }
                    }
                  };

                  const applyTextSize = async (nextSize: number) => {
                    const clamped = Math.max(12, Math.min(96, nextSize));
                    setTextFontSize(clamped);
                    if (inlineText) {
                      setInlineText((prev) => (prev ? { ...prev, fontSize: clamped } : null));
                    }
                    if (selectedTextEl && sessionToken && canDrawOnActiveBoard) {
                      const nextW = Math.max(
                        60,
                        Math.round((selectedTextEl.text?.length ?? 1) * clamped * 0.6)
                      );
                      setOptimisticUpdates((prev) => ({
                        ...prev,
                        [selectedTextEl.id]: { height: clamped, width: nextW },
                      }));
                      try {
                        await mUpdateElement({
                          sessionToken,
                          elementId: selectedTextEl.id,
                          height: clamped,
                          width: nextW,
                        });
                      } finally {
                        setOptimisticUpdates((prev) => {
                          const next = { ...prev };
                          delete next[selectedTextEl.id];
                          return next;
                        });
                      }
                    }
                  };

                  return (
                    <div className="flex items-center flex-wrap gap-1.5 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                      <select
                        aria-label="Font family"
                        value={currentFamily}
                        onChange={(e) => applyTextStyle({ fontFamily: e.target.value })}
                        className="px-1.5 py-0.5 text-[11px] bg-white border border-slate-200 rounded text-slate-700 focus:outline-none"
                      >
                        {FONT_FAMILIES.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyTextStyle({ fontBold: !currentBold })}
                        className={cn(
                          'px-1.5 py-0.5 rounded border text-[11px] font-bold transition-colors',
                          currentBold
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        )}
                        title="Bold"
                        aria-label="Bold"
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyTextStyle({ fontItalic: !currentItalic })}
                        className={cn(
                          'px-1.5 py-0.5 rounded border text-[11px] italic font-serif transition-colors',
                          currentItalic
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        )}
                        title="Italic"
                        aria-label="Italic"
                      >
                        I
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyTextStyle({ fontUnderline: !currentUnderline })}
                        className={cn(
                          'px-1.5 py-0.5 rounded border text-[11px] underline transition-colors',
                          currentUnderline
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        )}
                        title="Underline"
                        aria-label="Underline"
                      >
                        U
                      </button>
                      <div className="h-4 w-px bg-slate-200 mx-0.5" />
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyTextSize(currentSize - 4)}
                        className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        title="Decrease text size"
                      >
                        A-
                      </button>
                      <input
                        type="range"
                        aria-label="Text size"
                        min={12}
                        max={72}
                        step={2}
                        value={currentSize}
                        onChange={(e) => applyTextSize(Number(e.target.value))}
                        className="w-16 accent-slate-900 cursor-pointer"
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyTextSize(currentSize + 4)}
                        className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        title="Increase text size"
                      >
                        A+
                      </button>
                      <span className="text-[11px] font-mono text-slate-700 w-8 text-right">
                        {currentSize}px
                      </span>
                    </div>
                  );
                })()
              ) : (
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
              )}

              {/* Paper Style Selector (change current page paper anytime while drawing) */}
              <select
                aria-label="Paper style"
                disabled={!canDrawOnActiveBoard}
                value={activePaperType}
                onChange={async (e) => {
                  if (!sessionToken) return;
                  const nextPaper = e.target.value as PaperType;
                  try {
                    const returnedId = (await mUpdatePagePaperType({
                      sessionToken,
                      ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
                      ...(activePageIdForMutations ? { pageId: activePageIdForMutations } : {}),
                      paperType: nextPaper,
                    })) as string;
                    if (!selectedPageId && returnedId) {
                      setSelectedPageId(returnedId);
                    }
                  } catch (err) {
                    setErrorMsg(
                      err instanceof Error ? err.message : 'Unable to change paper type'
                    );
                  }
                }}
                className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md font-medium text-slate-700 disabled:opacity-50"
                title="Change paper style for current page"
              >
                {PAPER_TYPES.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    Paper: {pt.label}
                  </option>
                ))}
              </select>

              {/* Zoom In / Out / Reset & Expand */}
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.15).toFixed(2))))}
                  className="p-1.5 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                  title="Zoom out"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200/70 min-w-[46px] text-center"
                  title="Reset zoom to 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.15).toFixed(2))))}
                  className="p-1.5 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                  title="Zoom in"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-xs font-medium text-slate-700"
                title="Undo last drawing (Ctrl+Z)"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Undo</span>
              </button>

              <button
                type="button"
                onClick={handleExportPng}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700"
                title="Export current page as PNG"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden md:inline">PNG</span>
              </button>

              <button
                type="button"
                onClick={handleOpenPdfModal}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700"
                title="Arrange pages and export as PDF"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Export PDF</span>
              </button>

              <label
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer',
                  (!canDrawOnActiveBoard || uploadingImage) && 'opacity-40 pointer-events-none'
                )}
                title="Import image onto whiteboard"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span className="hidden md:inline">
                  {uploadingImage ? 'Importing...' : 'Import Image'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleImportImage}
                  disabled={!canDrawOnActiveBoard || uploadingImage}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => setExpandedView((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700"
                title={expandedView ? 'Exit full whiteboard view' : 'Expand whiteboard'}
              >
                {expandedView ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Compact</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Expand</span>
                  </>
                )}
              </button>

              {canClear && (
                confirmClear ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        if (sessionToken) {
                          setPendingElements([]);
                          setOptimisticUpdates({});
                          setSelectedElementId(null);
                          setUndoStack([]);
                          setInlineText(null);
                          await mClearBoard({
                            sessionToken,
                            ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
                            ...(activePageIdForMutations
                              ? { pageId: activePageIdForMutations }
                              : {}),
                          });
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

          {/* Notebook Pages Bar */}
          <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-sm overflow-x-auto">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                Pages:
              </span>
              {pages.map((pg, idx) => {
                const isActive = currentPageObj
                  ? pg.id === currentPageObj.id
                  : idx === 0;
                const isEditingTitle = editingPageId === (pg.id ?? '__page1__');
                return (
                  <div
                    key={pg.id ?? `page-${pg.pageNumber}`}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors',
                      isActive
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    )}
                  >
                    {isEditingTitle ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingPageTitle}
                        onChange={(e) => setEditingPageTitle(e.target.value)}
                        onBlur={async () => {
                          const next = editingPageTitle.trim();
                          setEditingPageId(undefined);
                          if (!next || next === pg.title || !sessionToken) return;
                          try {
                            const newId = (await mRenamePage({
                              sessionToken,
                              ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
                              ...(pg.id ? { pageId: pg.id } : {}),
                              title: next,
                            })) as string;
                            if (!pg.id && newId) setSelectedPageId(newId);
                          } catch (err) {
                            setErrorMsg(err instanceof Error ? err.message : 'Failed to rename page');
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            (e.currentTarget as HTMLInputElement).blur();
                          } else if (e.key === 'Escape') {
                            setEditingPageId(undefined);
                          }
                        }}
                        className="w-28 px-1.5 py-0.5 text-xs rounded bg-white text-slate-900 border border-blue-400 focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (isActive && canDrawOnActiveBoard) {
                            setEditingPageId(pg.id ?? '__page1__');
                            setEditingPageTitle(pg.title);
                          } else {
                            setSelectedPageId(pg.id);
                            setSelectedElementId(null);
                            setInlineText(null);
                          }
                        }}
                        title={
                          isActive && canDrawOnActiveBoard
                            ? 'Click to rename page'
                            : `Switch to ${pg.title}`
                        }
                      >
                        {pg.title}
                      </button>
                    )}
                    {pages.length > 1 && pg.id && canDrawOnActiveBoard && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!sessionToken || !pg.id) return;
                          await mDeletePage({ sessionToken, pageId: pg.id });
                          if (selectedPageId === pg.id) {
                            const fallback = pages.find((p) => p.id !== pg.id);
                            setSelectedPageId(fallback?.id ?? null);
                          }
                        }}
                        className={cn(
                          'hover:text-red-400',
                          isActive ? 'text-slate-300' : 'text-slate-400'
                        )}
                        title={`Delete ${pg.title}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}

              {canDrawOnActiveBoard && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!sessionToken) return;
                    try {
                      const newId = (await mAddPage({
                        sessionToken,
                        ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
                        paperType: activePaperType,
                      })) as string;
                      setSelectedPageId(newId);
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : 'Failed to add page');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Page</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activePaperType === 'graph' && (
                <div className="flex items-center gap-1.5 bg-emerald-50/80 border border-emerald-200 rounded-lg px-2 py-1 text-[11px] text-emerald-950">
                  <span className="font-semibold text-emerald-800">Scale:</span>
                  <label className="inline-flex items-center gap-1">
                    <span className="text-emerald-700">Major</span>
                    <input
                      type="number"
                      min={40}
                      max={300}
                      step={10}
                      value={graphScale.majorStep}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) {
                          setGraphScale((s) => ({
                            ...s,
                            majorStep: Math.max(40, Math.min(300, val)),
                          }));
                        }
                      }}
                      className="w-12 px-1 py-0.5 rounded border border-emerald-300 bg-white text-slate-900 text-[11px]"
                      title="Major grid size in pixels"
                    />
                    <span className="text-emerald-700">px</span>
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <span className="text-emerald-700">÷</span>
                    <select
                      value={graphScale.subdivisions}
                      onChange={(e) =>
                        setGraphScale((s) => ({ ...s, subdivisions: Number(e.target.value) }))
                      }
                      className="px-1 py-0.5 rounded border border-emerald-300 bg-white text-slate-900 text-[11px]"
                      title="Subdivisions per major square"
                    >
                      <option value={2}>2</option>
                      <option value={4}>4</option>
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                    </select>
                  </label>
                  <input
                    type="text"
                    value={graphScale.unitLabel}
                    onChange={(e) =>
                      setGraphScale((s) => ({ ...s, unitLabel: e.target.value }))
                    }
                    placeholder="1 sq = 1 unit"
                    className="w-24 px-1.5 py-0.5 rounded border border-emerald-300 bg-white text-slate-900 text-[11px]"
                    title="Programmable scale label"
                  />
                  <select
                    value={graphScale.colorScheme}
                    onChange={(e) =>
                      setGraphScale((s) => ({
                        ...s,
                        colorScheme: e.target.value as GraphScaleConfig['colorScheme'],
                      }))
                    }
                    className="px-1 py-0.5 rounded border border-emerald-300 bg-white text-slate-900 text-[11px]"
                    title="Graph grid color"
                  >
                    <option value="green">Green</option>
                    <option value="blue">Blue</option>
                    <option value="slate">Slate</option>
                  </select>
                </div>
              )}
              <span className="text-[11px] text-slate-400">
                {PAPER_TYPES.find((p) => p.id === activePaperType)?.label}
              </span>
            </div>
          </div>

          {/* Whiteboard Canvas + Pin Overlay */}
          <div
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.1 : -0.1;
                setZoom((z) =>
                  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number((z + delta).toFixed(2))))
                );
              }
            }}
            className={cn(
              'bg-white rounded-xl border border-slate-200 shadow-sm overflow-auto',
              expandedView
                ? 'fixed inset-4 z-40 shadow-2xl'
                : 'h-[calc(100vh-260px)] min-h-[560px]'
            )}
          >
            {expandedView && (
              <div className="sticky top-2 right-2 z-30 flex justify-end px-3 pt-2 pointer-events-none">
                <div className="pointer-events-auto inline-flex items-center gap-1.5 bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-2 py-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.15).toFixed(2))))}
                    className="p-1 text-slate-600 hover:text-slate-900"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="text-xs font-medium text-slate-700 px-1"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.15).toFixed(2))))}
                    className="p-1 text-slate-600 hover:text-slate-900"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedView(false)}
                    className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white text-xs font-medium"
                  >
                    <Minimize2 className="h-3 w-3" />
                    <span>Exit</span>
                  </button>
                </div>
              </div>
            )}

            <div
              className="relative"
              style={{
                width: `${Math.round(CANVAS_WIDTH * zoom)}px`,
                height: `${Math.round(CANVAS_HEIGHT * zoom)}px`,
                ...getPaperBackgroundStyle(activePaperType, zoom, graphScale),
              }}
            >
              <canvas
                ref={canvasRef}
                tabIndex={0}
                data-whiteboard-canvas="true"
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={() => setBrushHoverPos(null)}
                onDoubleClick={handleDoubleClick}
                style={{
                  width: `${Math.round(CANVAS_WIDTH * zoom)}px`,
                  height: `${Math.round(CANVAS_HEIGHT * zoom)}px`,
                }}
                className={cn(
                  'block touch-none focus:outline-none',
                  tool === 'pin'
                    ? 'cursor-crosshair'
                    : tool === 'text'
                    ? 'cursor-text'
                    : tool === 'eraser' || tool === 'highlighter'
                    ? brushHoverPos
                      ? 'cursor-none'
                      : 'cursor-crosshair'
                    : tool === 'select'
                    ? selectDragMode === 'resize'
                      ? 'cursor-nwse-resize'
                      : selectDragMode === 'move'
                      ? 'cursor-grabbing'
                      : 'cursor-default'
                    : 'cursor-crosshair'
                )}
              />

              {/* Brush Size Outline for Eraser & Highlighter */}
              {(tool === 'eraser' || tool === 'highlighter') && brushHoverPos && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center"
                  style={{
                    left: `${(brushHoverPos.x / CANVAS_WIDTH) * 100}%`,
                    top: `${(brushHoverPos.y / CANVAS_HEIGHT) * 100}%`,
                    width: `${Math.max(
                      6,
                      Math.round((tool === 'eraser' ? eraserSize : highlighterSize) * zoom)
                    )}px`,
                    height: `${Math.max(
                      6,
                      Math.round((tool === 'eraser' ? eraserSize : highlighterSize) * zoom)
                    )}px`,
                    border:
                      tool === 'eraser'
                        ? '1.5px dashed rgba(15, 23, 42, 0.8)'
                        : `2px solid ${color}`,
                    backgroundColor:
                      tool === 'eraser'
                        ? 'rgba(255, 255, 255, 0.35)'
                        : 'rgba(250, 204, 21, 0.12)',
                  }}
                >
                  <span
                    className="h-1 w-1 rounded-full"
                    style={{
                      backgroundColor: tool === 'eraser' ? '#0f172a' : color,
                    }}
                  />
                </div>
              )}

              {/* Interactive Geometry Ruler Overlay */}
              {ruler.visible && (
                <div
                  style={{
                    left: `${(ruler.x / CANVAS_WIDTH) * 100}%`,
                    top: `${(ruler.y / CANVAS_HEIGHT) * 100}%`,
                    width: `${Math.round(ruler.length * zoom)}px`,
                    height: `${Math.round(72 * zoom)}px`,
                    transform: `translate(-50%, -50%) rotate(${ruler.angle}deg)`,
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const el = e.currentTarget;
                    el.setPointerCapture(e.pointerId);
                    const startX = e.clientX;
                    const startY = e.clientY;
                    const origX = ruler.x;
                    const origY = ruler.y;
                    const onMove = (ev: PointerEvent) => {
                      setRuler((prev) => ({
                        ...prev,
                        x: Math.round(origX + (ev.clientX - startX) / zoom),
                        y: Math.round(origY + (ev.clientY - startY) / zoom),
                      }));
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  className="absolute z-20 select-none cursor-grab active:cursor-grabbing rounded-md border border-amber-500/70 bg-amber-50/80 backdrop-blur-[1px] shadow-md"
                >
                  <svg
                    viewBox={`0 0 ${ruler.length} 72`}
                    className="w-full h-full pointer-events-none"
                  >
                    {Array.from({ length: Math.floor(ruler.length / 10) + 1 }).map((_, idx) => {
                      const xPos = idx * 10;
                      const isMajor = idx % 4 === 0;
                      const isMid = idx % 2 === 0;
                      const tickH = isMajor ? 18 : isMid ? 12 : 7;
                      return (
                        <g key={idx}>
                          <line
                            x1={xPos}
                            y1={0}
                            x2={xPos}
                            y2={tickH}
                            stroke="#92400e"
                            strokeWidth={isMajor ? 1.5 : 0.9}
                          />
                          <line
                            x1={xPos}
                            y1={72}
                            x2={xPos}
                            y2={72 - tickH}
                            stroke="#92400e"
                            strokeWidth={isMajor ? 1.5 : 0.9}
                          />
                          {isMajor && idx > 0 && idx < Math.floor(ruler.length / 10) && (
                            <text
                              x={xPos}
                              y={30}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="600"
                              fill="#78350f"
                            >
                              {idx / 4}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>

                  {/* Ruler Controls: Angle badge, 0° reset, Rotate knob, Close */}
                  <div
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 bg-white/95 border border-amber-300 rounded-full px-2 py-0.5 shadow-sm text-[10px] font-medium text-amber-900"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setRuler((r) => ({ ...r, angle: 0 }))}
                      className="hover:underline"
                      title="Reset angle to 0°"
                    >
                      {Math.round(((ruler.angle % 360) + 360) % 360)}°
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const canvas = canvasRef.current;
                        if (!canvas) return;
                        const rect = canvas.getBoundingClientRect();
                        const cx = rect.left + (ruler.x / CANVAS_WIDTH) * rect.width;
                        const cy = rect.top + (ruler.y / CANVAS_HEIGHT) * rect.height;
                        const onMove = (ev: PointerEvent) => {
                          const deg = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI;
                          setRuler((prev) => ({ ...prev, angle: Math.round(deg) }));
                        };
                        const onUp = () => {
                          window.removeEventListener('pointermove', onMove);
                          window.removeEventListener('pointerup', onUp);
                        };
                        window.addEventListener('pointermove', onMove);
                        window.addEventListener('pointerup', onUp);
                      }}
                      className="p-0.5 rounded-full hover:bg-amber-100 cursor-ew-resize"
                      title="Drag to rotate ruler"
                    >
                      <RotateCw className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRuler((r) => ({ ...r, visible: false }))}
                      className="p-0.5 rounded-full hover:bg-amber-100 text-amber-700"
                      title="Hide ruler"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Interactive Geometry Compass Overlay */}
              {compass.visible && (
                <div
                  style={{
                    left: `${((compass.x - compass.radius) / CANVAS_WIDTH) * 100}%`,
                    top: `${((compass.y - compass.radius) / CANVAS_HEIGHT) * 100}%`,
                    width: `${((compass.radius * 2) / CANVAS_WIDTH) * 100}%`,
                    height: `${((compass.radius * 2) / CANVAS_HEIGHT) * 100}%`,
                  }}
                  className="absolute z-20 select-none pointer-events-none"
                >
                  <svg
                    viewBox={`0 0 ${compass.radius * 2} ${compass.radius * 2}`}
                    className="w-full h-full overflow-visible"
                  >
                    <circle
                      cx={compass.radius}
                      cy={compass.radius}
                      r={compass.radius}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="1.5"
                      strokeDasharray="6 4"
                      opacity="0.85"
                    />
                    {(() => {
                      const rad = (compass.angle * Math.PI) / 180;
                      const tipX = compass.radius + Math.cos(rad) * compass.radius;
                      const tipY = compass.radius + Math.sin(rad) * compass.radius;
                      return (
                        <>
                          <line
                            x1={compass.radius}
                            y1={compass.radius}
                            x2={tipX}
                            y2={tipY}
                            stroke="#047857"
                            strokeWidth="2.5"
                          />
                          <circle cx={tipX} cy={tipY} r="7" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
                        </>
                      );
                    })()}
                    <circle
                      cx={compass.radius}
                      cy={compass.radius}
                      r="8"
                      fill="#065f46"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  </svg>

                  {/* Center Needle Drag Handle */}
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const canvas = canvasRef.current;
                      if (!canvas) return;
                      const rect = canvas.getBoundingClientRect();
                      const startX = e.clientX;
                      const startY = e.clientY;
                      const origX = compass.x;
                      const origY = compass.y;
                      const onMove = (ev: PointerEvent) => {
                        const dx = ((ev.clientX - startX) / rect.width) * CANVAS_WIDTH;
                        const dy = ((ev.clientY - startY) / rect.height) * CANVAS_HEIGHT;
                        setCompass((c) => ({
                          ...c,
                          x: Math.max(40, Math.min(CANVAS_WIDTH - 40, Math.round(origX + dx))),
                          y: Math.max(40, Math.min(CANVAS_HEIGHT - 40, Math.round(origY + dy))),
                        }));
                      };
                      const onUp = () => {
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onUp);
                      };
                      window.addEventListener('pointermove', onMove);
                      window.addEventListener('pointerup', onUp);
                    }}
                    style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
                    className="absolute w-7 h-7 rounded-full cursor-move pointer-events-auto"
                    title="Drag compass center needle"
                  />

                  {/* Outer Pencil Tip Drag Handle */}
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const canvas = canvasRef.current;
                      if (!canvas) return;
                      const rect = canvas.getBoundingClientRect();
                      const cx = rect.left + (compass.x / CANVAS_WIDTH) * rect.width;
                      const cy = rect.top + (compass.y / CANVAS_HEIGHT) * rect.height;
                      const onMove = (ev: PointerEvent) => {
                        const dx = ((ev.clientX - cx) / rect.width) * CANVAS_WIDTH;
                        const dy = ((ev.clientY - cy) / rect.height) * CANVAS_HEIGHT;
                        const newR = Math.max(20, Math.min(500, Math.round(Math.hypot(dx, dy))));
                        const newAngle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
                        setCompass((c) => ({ ...c, radius: newR, angle: newAngle }));
                      };
                      const onUp = () => {
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onUp);
                      };
                      window.addEventListener('pointermove', onMove);
                      window.addEventListener('pointerup', onUp);
                    }}
                    style={{
                      left: `${50 + Math.cos((compass.angle * Math.PI) / 180) * 50}%`,
                      top: `${50 + Math.sin((compass.angle * Math.PI) / 180) * 50}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className="absolute w-7 h-7 rounded-full cursor-crosshair pointer-events-auto"
                    title="Drag to resize radius & rotate compass arm"
                  />

                  {/* Compass Control Pill */}
                  <div
                    style={{ left: '50%', top: 'calc(50% + 18px)', transform: 'translateX(-50%)' }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute pointer-events-auto flex items-center gap-1 bg-white/95 border border-emerald-300 rounded-full px-2.5 py-0.5 shadow-sm text-[10px] font-medium text-emerald-950 whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCompass((c) => ({ ...c, radius: Math.max(20, c.radius - 10) }))
                      }
                      className="px-1 rounded hover:bg-emerald-100"
                      title="Decrease radius"
                    >
                      −
                    </button>
                    <span className="font-semibold">r: {compass.radius}px</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCompass((c) => ({ ...c, radius: Math.min(500, c.radius + 10) }))
                      }
                      className="px-1 rounded hover:bg-emerald-100"
                      title="Increase radius"
                    >
                      +
                    </button>
                    {canDrawOnActiveBoard && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!sessionToken) return;
                          try {
                            const savedId = (await mAddElement({
                              sessionToken,
                              ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
                              ...(activePageIdForMutations
                                ? { pageId: activePageIdForMutations }
                                : {}),
                              type: 'circle',
                              x: Math.round(compass.x - compass.radius),
                              y: Math.round(compass.y - compass.radius),
                              width: Math.round(compass.radius * 2),
                              height: Math.round(compass.radius * 2),
                              color,
                              strokeWidth,
                            })) as string;
                            setUndoStack((prev) => [...prev.slice(-29), savedId]);
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error ? err.message : 'Failed to draw compass circle'
                            );
                          }
                        }}
                        className="ml-0.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-700"
                        title="Draw full circle on canvas"
                      >
                        Draw Circle
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCompass((c) => ({ ...c, visible: false }))}
                      className="p-0.5 rounded-full hover:bg-emerald-100 text-emerald-700"
                      title="Hide compass"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Interactive Geometry Protractor Overlay */}
              {protractor.visible && (
                <div
                  style={{
                    left: `${(protractor.x / CANVAS_WIDTH) * 100}%`,
                    top: `${(protractor.y / CANVAS_HEIGHT) * 100}%`,
                    width: `${Math.round(protractor.radius * 2 * zoom)}px`,
                    height: `${Math.round(protractor.radius * zoom)}px`,
                    transformOrigin: '50% 100%',
                    transform: `translate(-50%, -100%) rotate(${protractor.angle}deg)`,
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const el = e.currentTarget;
                    el.setPointerCapture(e.pointerId);
                    const startX = e.clientX;
                    const startY = e.clientY;
                    const origX = protractor.x;
                    const origY = protractor.y;
                    const onMove = (ev: PointerEvent) => {
                      setProtractor((prev) => ({
                        ...prev,
                        x: Math.round(origX + (ev.clientX - startX) / zoom),
                        y: Math.round(origY + (ev.clientY - startY) / zoom),
                      }));
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  className="absolute z-20 select-none cursor-grab active:cursor-grabbing"
                >
                  <svg
                    viewBox={`0 0 ${protractor.radius * 2} ${protractor.radius}`}
                    className="w-full h-full pointer-events-none drop-shadow-sm"
                  >
                    <path
                      d={`M 0 ${protractor.radius} A ${protractor.radius} ${protractor.radius} 0 0 1 ${
                        protractor.radius * 2
                      } ${protractor.radius} Z`}
                      fill="rgba(224, 231, 255, 0.55)"
                      stroke="#4338ca"
                      strokeWidth="2"
                    />
                    <path
                      d={`M ${protractor.radius * 0.45} ${protractor.radius} A ${
                        protractor.radius * 0.55
                      } ${protractor.radius * 0.55} 0 0 1 ${protractor.radius * 1.55} ${
                        protractor.radius
                      }`}
                      fill="none"
                      stroke="rgba(67, 56, 202, 0.35)"
                      strokeWidth="1"
                    />
                    {Array.from({ length: 37 }).map((_, idx) => {
                      const deg = idx * 5;
                      const rad = (deg * Math.PI) / 180;
                      const rOut = protractor.radius;
                      const isMajor = deg % 30 === 0;
                      const isMid = deg % 10 === 0;
                      const rIn = rOut - (isMajor ? 18 : isMid ? 12 : 7);
                      const cx = protractor.radius;
                      const cy = protractor.radius;
                      const x1 = cx + Math.cos(rad) * rOut;
                      const y1 = cy - Math.sin(rad) * rOut;
                      const x2 = cx + Math.cos(rad) * rIn;
                      const y2 = cy - Math.sin(rad) * rIn;
                      const lx = cx + Math.cos(rad) * (rOut - 28);
                      const ly = cy - Math.sin(rad) * (rOut - 28);
                      return (
                        <g key={deg}>
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke="#312e81"
                            strokeWidth={isMajor ? 1.5 : 0.8}
                          />
                          {isMajor && deg > 0 && deg < 180 && (
                            <text
                              x={lx}
                              y={ly + 3}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="600"
                              fill="#312e81"
                            >
                              {deg}°
                            </text>
                          )}
                        </g>
                      );
                    })}
                    <circle cx={protractor.radius} cy={protractor.radius} r="4" fill="#4338ca" />
                  </svg>

                  {/* Protractor Controls */}
                  <div
                    className="absolute left-1/2 bottom-2 -translate-x-1/2 flex items-center gap-1 bg-white/95 border border-indigo-300 rounded-full px-2 py-0.5 shadow-sm text-[10px] font-medium text-indigo-900"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setProtractor((p) => ({ ...p, angle: 0 }))}
                      className="hover:underline"
                      title="Reset baseline angle to 0°"
                    >
                      {protractorHoverAngle !== null
                        ? `Arc: ${protractorHoverAngle}°`
                        : `${Math.round(((protractor.angle % 360) + 360) % 360)}°`}
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const canvas = canvasRef.current;
                        if (!canvas) return;
                        const rect = canvas.getBoundingClientRect();
                        const cx = rect.left + (protractor.x / CANVAS_WIDTH) * rect.width;
                        const cy = rect.top + (protractor.y / CANVAS_HEIGHT) * rect.height;
                        const onMove = (ev: PointerEvent) => {
                          const deg = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI;
                          setProtractor((prev) => ({ ...prev, angle: Math.round(deg) }));
                        };
                        const onUp = () => {
                          window.removeEventListener('pointermove', onMove);
                          window.removeEventListener('pointerup', onUp);
                        };
                        window.addEventListener('pointermove', onMove);
                        window.addEventListener('pointerup', onUp);
                      }}
                      className="p-0.5 rounded-full hover:bg-indigo-100 cursor-ew-resize"
                      title="Drag to rotate protractor"
                    >
                      <RotateCw className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setProtractor((p) => ({ ...p, visible: false }))}
                      className="p-0.5 rounded-full hover:bg-indigo-100 text-indigo-700"
                      title="Hide protractor"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Interactive Geometry Compass Overlay */}
              {compass.visible && (
                <div
                  style={{
                    left: `${((compass.x - compass.radius) / CANVAS_WIDTH) * 100}%`,
                    top: `${((compass.y - compass.radius) / CANVAS_HEIGHT) * 100}%`,
                    width: `${((compass.radius * 2) / CANVAS_WIDTH) * 100}%`,
                    height: `${((compass.radius * 2) / CANVAS_HEIGHT) * 100}%`,
                  }}
                  className="absolute z-20 select-none pointer-events-none"
                >
                  <svg
                    viewBox={`0 0 ${compass.radius * 2} ${compass.radius * 2}`}
                    className="w-full h-full overflow-visible"
                  >
                    <circle
                      cx={compass.radius}
                      cy={compass.radius}
                      r={compass.radius}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="1.5"
                      strokeDasharray="6 4"
                      opacity="0.85"
                    />
                    {(() => {
                      const rad = (compass.angle * Math.PI) / 180;
                      const tipX = compass.radius + Math.cos(rad) * compass.radius;
                      const tipY = compass.radius + Math.sin(rad) * compass.radius;
                      return (
                        <>
                          <line
                            x1={compass.radius}
                            y1={compass.radius}
                            x2={tipX}
                            y2={tipY}
                            stroke="#047857"
                            strokeWidth="2.5"
                          />
                          <circle cx={tipX} cy={tipY} r="7" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
                        </>
                      );
                    })()}
                    <circle
                      cx={compass.radius}
                      cy={compass.radius}
                      r="8"
                      fill="#065f46"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  </svg>

                  {/* Center Needle Drag Handle */}
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const canvas = canvasRef.current;
                      if (!canvas) return;
                      const rect = canvas.getBoundingClientRect();
                      const startX = e.clientX;
                      const startY = e.clientY;
                      const origX = compass.x;
                      const origY = compass.y;
                      const onMove = (ev: PointerEvent) => {
                        const dx = ((ev.clientX - startX) / rect.width) * CANVAS_WIDTH;
                        const dy = ((ev.clientY - startY) / rect.height) * CANVAS_HEIGHT;
                        setCompass((c) => ({
                          ...c,
                          x: Math.max(40, Math.min(CANVAS_WIDTH - 40, Math.round(origX + dx))),
                          y: Math.max(40, Math.min(CANVAS_HEIGHT - 40, Math.round(origY + dy))),
                        }));
                      };
                      const onUp = () => {
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onUp);
                      };
                      window.addEventListener('pointermove', onMove);
                      window.addEventListener('pointerup', onUp);
                    }}
                    style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
                    className="absolute w-7 h-7 rounded-full cursor-move pointer-events-auto"
                    title="Drag compass center needle"
                  />

                  {/* Outer Pencil Tip Drag Handle */}
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const canvas = canvasRef.current;
                      if (!canvas) return;
                      const rect = canvas.getBoundingClientRect();
                      const cx = rect.left + (compass.x / CANVAS_WIDTH) * rect.width;
                      const cy = rect.top + (compass.y / CANVAS_HEIGHT) * rect.height;
                      const onMove = (ev: PointerEvent) => {
                        const dx = ((ev.clientX - cx) / rect.width) * CANVAS_WIDTH;
                        const dy = ((ev.clientY - cy) / rect.height) * CANVAS_HEIGHT;
                        const newR = Math.max(20, Math.min(500, Math.round(Math.hypot(dx, dy))));
                        const newAngle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
                        setCompass((c) => ({ ...c, radius: newR, angle: newAngle }));
                      };
                      const onUp = () => {
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onUp);
                      };
                      window.addEventListener('pointermove', onMove);
                      window.addEventListener('pointerup', onUp);
                    }}
                    style={{
                      left: `${50 + Math.cos((compass.angle * Math.PI) / 180) * 50}%`,
                      top: `${50 + Math.sin((compass.angle * Math.PI) / 180) * 50}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className="absolute w-7 h-7 rounded-full cursor-crosshair pointer-events-auto"
                    title="Drag to resize radius & rotate compass arm"
                  />

                  {/* Compass Control Pill */}
                  <div
                    style={{ left: '50%', top: 'calc(50% + 18px)', transform: 'translateX(-50%)' }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute pointer-events-auto flex items-center gap-1 bg-white/95 border border-emerald-300 rounded-full px-2.5 py-0.5 shadow-sm text-[10px] font-medium text-emerald-950 whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCompass((c) => ({ ...c, radius: Math.max(20, c.radius - 10) }))
                      }
                      className="px-1 rounded hover:bg-emerald-100"
                      title="Decrease radius"
                    >
                      −
                    </button>
                    <span className="font-semibold">r: {compass.radius}px</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCompass((c) => ({ ...c, radius: Math.min(500, c.radius + 10) }))
                      }
                      className="px-1 rounded hover:bg-emerald-100"
                      title="Increase radius"
                    >
                      +
                    </button>
                    {canDrawOnActiveBoard && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!sessionToken) return;
                          try {
                            const savedId = (await mAddElement({
                              sessionToken,
                              ...(activeProjectId ? { projectId: activeProjectId } : {}),
          ...(queryBoardId ? { boardId: queryBoardId } : {}),
                              ...(activePageIdForMutations
                                ? { pageId: activePageIdForMutations }
                                : {}),
                              type: 'circle',
                              x: Math.round(compass.x - compass.radius),
                              y: Math.round(compass.y - compass.radius),
                              width: Math.round(compass.radius * 2),
                              height: Math.round(compass.radius * 2),
                              color,
                              strokeWidth,
                            })) as string;
                            setUndoStack((prev) => [...prev.slice(-29), savedId]);
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error ? err.message : 'Failed to draw compass circle'
                            );
                          }
                        }}
                        className="ml-0.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-700"
                        title="Draw full circle on canvas"
                      >
                        Draw Circle
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCompass((c) => ({ ...c, visible: false }))}
                      className="p-0.5 rounded-full hover:bg-emerald-100 text-emerald-700"
                      title="Hide compass"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Textbox Overlay */}
              {inlineText && (
                <div
                  style={{
                    left: `${(inlineText.x / CANVAS_WIDTH) * 100}%`,
                    top: `${((inlineText.y - inlineText.fontSize) / CANVAS_HEIGHT) * 100}%`,
                  }}
                  className="absolute z-30 flex items-center gap-1"
                >
                  <input
                    ref={inlineInputRef}
                    type="text"
                    autoFocus
                    value={inlineText.value}
                    onChange={(e) =>
                      setInlineText((prev) => (prev ? { ...prev, value: e.target.value } : null))
                    }
                    onBlur={() => {
                      if (Date.now() - inlineOpenedAtRef.current < 250) {
                        inlineInputRef.current?.focus();
                        return;
                      }
                      commitInlineText();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitInlineText();
                      } else if (e.key === 'Escape') {
                        setInlineText(null);
                      }
                    }}
                    placeholder="Type text & press Enter..."
                    style={{
                      fontSize: `${Math.round(inlineText.fontSize * zoom)}px`,
                      fontFamily: inlineText.fontFamily,
                      fontWeight: inlineText.fontBold ? 700 : 400,
                      fontStyle: inlineText.fontItalic ? 'italic' : 'normal',
                      textDecoration: inlineText.fontUnderline ? 'underline' : 'none',
                      color,
                    }}
                    className="min-w-[180px] px-2 py-0.5 bg-white/95 border-2 border-blue-500 rounded shadow-md focus:outline-none"
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitInlineText();
                    }}
                    className="px-2 py-1 rounded bg-slate-900 text-white text-xs font-medium shadow"
                  >
                    Add
                  </button>
                </div>
              )}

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
                      const newX = Math.max(
                        20,
                        Math.min(
                          CANVAS_WIDTH - 20,
                          Math.round(((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH)
                        )
                      );
                      const newY = Math.max(
                        20,
                        Math.min(
                          CANVAS_HEIGHT - 20,
                          Math.round(((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT)
                        )
                      );
                      try {
                        await mUpdatePin({ sessionToken, pinId: pin.id, x: newX, y: newY });
                      } catch {
                        // Ignore if user lacks permission to move someone else's pin
                      }
                    }}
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

              {/* Live Collaborator Cursors */}
              {cursors.map((c) => {
                const leftPct = (c.x / CANVAS_WIDTH) * 100;
                const topPct = (c.y / CANVAS_HEIGHT) * 100;
                return (
                  <div
                    key={c.userId}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className="pointer-events-none absolute z-20 -translate-x-1 -translate-y-1 transition-all duration-100"
                  >
                    <div className="h-2.5 w-2.5 rounded-full bg-blue-600 ring-2 ring-white shadow" />
                    <span className="ml-2 -mt-1 inline-block px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-medium shadow">
                      {c.username}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Export PDF & Arrange Pages Modal */}
      {pdfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Export PDF &amp; Arrange Pages
                </h3>
                <p className="text-xs text-slate-500">
                  Reorder or select which notebook pages to include in your PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPdfModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {pdfArrangedPages.map((pg, idx) => (
                <div
                  key={pg.id ?? `pdf-pg-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pg.included}
                      onChange={() =>
                        setPdfArrangedPages((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, included: !item.included } : item
                          )
                        )
                      }
                      className="rounded border-slate-300"
                    />
                    <span>{pg.title}</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      ({PAPER_TYPES.find((pt) => pt.id === pg.paperType)?.label})
                    </span>
                  </label>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        setPdfArrangedPages((prev) => {
                          const next = [...prev];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          return next;
                        })
                      }
                      className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pdfArrangedPages.length - 1}
                      onClick={() =>
                        setPdfArrangedPages((prev) => {
                          const next = [...prev];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          return next;
                        })
                      }
                      className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => setPdfModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-lg"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>{exportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Whiteboard Modal */}
      {newBoardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <form
            onSubmit={handleCreatePersonalBoard}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Create New Whiteboard</h3>
              <button
                type="button"
                onClick={() => setNewBoardModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {canCreateTeamBoard && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewBoardKind('team')}
                  className={cn(
                    'py-2 px-3 rounded-lg border text-xs font-medium',
                    newBoardKind === 'team'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  )}
                >
                  Public Team Board
                </button>
                <button
                  type="button"
                  onClick={() => setNewBoardKind('personal')}
                  className={cn(
                    'py-2 px-3 rounded-lg border text-xs font-medium',
                    newBoardKind === 'personal'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  )}
                >
                  Personal Board
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Board Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={newBoardTitle}
                onChange={(e) => setNewBoardTitle(e.target.value)}
                placeholder="e.g. Teacher Portal Wireframes"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                autoFocus
              />
            </div>

            {newBoardKind === 'personal' && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newBoardAllowEdit}
                  onChange={(e) => setNewBoardAllowEdit(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Allow other team members to edit drawings</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNewBoardModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                Create Board
              </button>
            </div>
          </form>
        </div>
      )}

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
            <MentionTextarea
              rows={3}
              value={pinNote}
              onChange={setPinNote}
              profiles={profiles}
              dropdownPosition="bottom"
              placeholder="Design notes or @mention a teammate..."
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

            {/* Convert Pin to Tracked Kanban Issue */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <ListPlus className="h-3.5 w-3.5" />
                Convert Pin to Kanban Issue
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Issue category"
                  value={convertCategory}
                  onChange={(e) => setConvertCategory(e.target.value as IssueCategory)}
                  className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-md"
                >
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_META[c].label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Issue priority"
                  value={convertPriority}
                  onChange={(e) => setConvertPriority(e.target.value as IssuePriority)}
                  className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-md"
                >
                  {ALL_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_META[p].label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await createIssue({
                    title: selectedPin.title,
                    description: selectedPin.note
                      ? `${selectedPin.note}\n\n(Created from Design Whiteboard pin by ${selectedPin.createdByName})`
                      : `Created from Design Whiteboard pin by ${selectedPin.createdByName}`,
                    category: convertCategory,
                    priority: convertPriority,
                    status: 'not_started',
                  });
                  setConvertSuccess('Issue created on Development Board!');
                  setTimeout(() => setConvertSuccess(null), 3000);
                }}
                className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
              >
                Create Issue from Pin
              </button>
              {convertSuccess && (
                <div className="text-[11px] text-emerald-700 font-medium">{convertSuccess}</div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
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
