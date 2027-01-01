/* eslint-disable react/prop-types */
/* eslint-disable no-unused-vars */
import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { ALL_SUPPORTED_ACCEPT } from '../utils/allowedDocumentTypes';
import { Activity, AlertTriangle, Archive, Calendar, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Clock, Database, Download, Eye, FileCheck, FileCheck2, FileCode, FileImage, FileSpreadsheet, FileText, Filter, Folder, GitBranch, Loader2, Plus, RefreshCw, RotateCcw, Save, Search, Trash, Trash2, Upload, UploadCloud, User, X, XCircle, BarChart3, Table as TableIcon, Layers, TrendingUp, ArrowRight, ArrowLeftRight, ShieldCheck, GripVertical, LayoutList, PieChart as PieChartIcon, Mail, MousePointerClick, Inbox, Maximize2, LayoutGrid, Pencil, Move } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as XLSX from 'xlsx';
import { SidebarDatePicker, getTodayStr } from '../components/common/ReportSidebarDateFilter';
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    BarChart,
    Bar,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ReferenceLine,
    LabelList
} from 'recharts';
import APIbridge from '../services/APIbridge';
import { getCurrentTime, formatDate, formatTime, formatDateTime } from '../utils/dateUtils';

// Color Palette for charts
const COLORS = ['#2563eb', '#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe', '#dbeafe'];

const formatStorage = (mb) => {
    const value = Number(mb || 0);
    if (value >= 1024) return `${(value / 1024).toFixed(2)} GB`;
    return `${value.toFixed(2)} MB`;
};

const formatNumber = (value) => new Intl.NumberFormat().format(Number(value || 0));

// Robust date extractor across ISO strings, dates, and timestamps
const getDocDateString = (doc) => {
    if (!doc) return null;
    const raw = doc.creation || doc.created_at || doc.upload_date;
    if (!raw) return null;
    try {
        const dt = new Date(raw);
        if (isNaN(dt.getTime())) {
            if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
                return raw.slice(0, 10);
            }
            return null;
        }
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const day = String(dt.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    } catch {
        return null;
    }
};

const safeArray = (value) => (Array.isArray(value) ? value : []);

const getFileIcon = (fileName) => {
    const ext = String(fileName || '').split('.').pop().toLowerCase();
    if (ext === 'pdf') return { icon: FileText, color: 'text-red-500 bg-red-50 border border-red-100' };
    if (['xls', 'xlsx', 'csv'].includes(ext)) return { icon: FileSpreadsheet, color: 'text-emerald-500 bg-emerald-50 border border-emerald-100' };
    if (['png', 'jpg', 'jpeg', 'gif', 'svg'].includes(ext)) return { icon: FileImage, color: 'text-blue-500 bg-blue-50 border border-blue-100' };
    if (['txt', 'md', 'json', 'xml'].includes(ext)) return { icon: FileCode, color: 'text-slate-500 bg-slate-50 border border-slate-100' };
    return { icon: FileText, color: 'text-blue-500 bg-blue-50 border border-blue-100' };
};

// ---------------------------------------------------------
// SUB-COMPONENT: Mini Sparkline Curve (for 3-Way Match Rows)
// ---------------------------------------------------------
function MiniSparkline({ color = '#3b82f6', isUp = true }) {
    return (
        <svg width="48" height="20" viewBox="0 0 48 20" className="overflow-visible shrink-0">
            <path
                d={isUp ? "M 0 15 Q 12 17, 22 9 T 36 7 T 48 3" : "M 0 5 Q 12 3, 22 11 T 36 13 T 48 17"}
                fill="none"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
            />
            <path
                d={isUp ? "M 0 15 Q 12 17, 22 9 T 36 7 T 48 3 L 48 20 L 0 20 Z" : "M 0 5 Q 12 3, 22 11 T 36 13 T 48 17 L 48 20 L 0 20 Z"}
                fill={color}
                fillOpacity="0.12"
            />
        </svg>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Custom XAxis Tick for Document Status (Prevents clipping & overlapping)
// ---------------------------------------------------------
function CustomDocStatusTick({ x, y, payload }) {
    const rawVal = payload?.value || '';
    let label = rawVal;
    if (rawVal === 'All Statuses') {
        label = 'All';
    } else if (rawVal === 'Deleted / Trashed') {
        label = 'Trash / Del';
    }

    return (
        <g transform={`translate(${x},${y})`}>
            <text
                x={0}
                y={0}
                dy={10}
                dx={-4}
                transform="rotate(-24)"
                textAnchor="end"
                fill="#475569"
                fontSize={9.5}
                fontWeight={700}
                className="select-none"
            >
                {label}
            </text>
        </g>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Concentric Circular Progress Rings (Document Status)
// ---------------------------------------------------------
function ConcentricRingsChart({ outerPct = 0.54, middlePct = 0.70, innerPct = 0.35, centerText = "54%" }) {
    const cOuter = 2 * Math.PI * 66; // ~414.69
    const cMiddle = 2 * Math.PI * 50; // ~314.16
    const cInner = 2 * Math.PI * 34; // ~213.63

    const offsetOuter = cOuter * (1 - Math.min(1, Math.max(0, outerPct)));
    const offsetMiddle = cMiddle * (1 - Math.min(1, Math.max(0, middlePct)));
    const offsetInner = cInner * (1 - Math.min(1, Math.max(0, innerPct)));

    return (
        <div className="relative w-48 h-48 mx-auto flex items-center justify-center">
            <svg width="190" height="190" viewBox="0 0 190 190" className="transform -rotate-90">
                {/* Background tracks */}
                <circle cx="95" cy="95" r="66" fill="none" stroke="#f1f5f9" strokeWidth="8" />
                <circle cx="95" cy="95" r="50" fill="none" stroke="#f1f5f9" strokeWidth="8" />
                <circle cx="95" cy="95" r="34" fill="none" stroke="#f1f5f9" strokeWidth="8" />

                {/* Outer Ring (Mint/Teal - ERP Synced) */}
                <circle
                    cx="95"
                    cy="95"
                    r="66"
                    fill="none"
                    stroke="#2dd4bf"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={cOuter}
                    strokeDashoffset={offsetOuter}
                    className="transition-all duration-1000 ease-out"
                />

                {/* Middle Ring (Sky Blue - AI Intake & QC) */}
                <circle
                    cx="95"
                    cy="95"
                    r="50"
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={cMiddle}
                    strokeDashoffset={offsetMiddle}
                    className="transition-all duration-1000 ease-out"
                />

                {/* Inner Ring (Pink/Purple - Approval Pending) */}
                <circle
                    cx="95"
                    cy="95"
                    r="34"
                    fill="none"
                    stroke="#e879f9"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={cInner}
                    strokeDashoffset={offsetInner}
                    className="transition-all duration-1000 ease-out"
                />
            </svg>

            {/* Center Percentage Display */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-3xl font-extrabold text-slate-800 tracking-tight leading-none">
                    {centerText}
                </span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">
                    Completed
                </span>
            </div>
        </div>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Count Up / Animated Number
// ---------------------------------------------------------
function AnimatedCounter({ value, duration = 800 }) {
    const [displayVal, setDisplayVal] = useState(0);

    useEffect(() => {
        let start = 0;
        const target = Number(value) || 0;
        if (target === 0) {
            setDisplayVal(0);
            return;
        }
        const increment = target / (duration / 16);
        const timer = setInterval(() => {
            start += increment;
            if (start >= target) {
                setDisplayVal(target);
                clearInterval(timer);
            } else {
                setDisplayVal(Math.floor(start));
            }
        }, 16);

        return () => clearInterval(timer);
    }, [value, duration]);

    return <span>{formatNumber(displayVal)}</span>;
}

// ---------------------------------------------------------
// ---------------------------------------------------------
// SUB-COMPONENT: Arch Multi-Segment Gauge (3-Way Matching Graph View)
// Displays a multi-colored semi-circular arc with proportional segments,
// total count in the center, and all 6 category count badges below.
// ---------------------------------------------------------
function ArchMultiSegmentGauge({ total = 0, matched = 0, segments = [] }) {
    const [hoveredSeg, setHoveredSeg] = useState(null);
    const totalVal = Math.max(0, Number(total) || 0);
    // Radius R = 85, Center = (115, 96)
    // Semicircular perimeter = Math.PI * 85 ~= 267.035
    const arcCircumference = Math.PI * 85;

    // Filter to segments that actually have count to apply subtle gaps
    const activeSegmentsCount = segments.filter(s => (Number(s.value) || 0) > 0).length;
    const gap = activeSegmentsCount > 1 ? 2.5 : 0;

    let cumulativeOffset = 0;
    const renderedSegments = segments.map((seg) => {
        const val = Number(seg.value) || 0;
        const fraction = totalVal > 0 ? (val / totalVal) : 0;
        const rawLen = fraction * arcCircumference;
        const visibleLen = Math.max(0, rawLen - (val > 0 ? gap : 0));
        const offset = cumulativeOffset;
        cumulativeOffset += rawLen;

        // Calculate midpoint along the arch for contextual tooltip placement
        const midDist = offset + visibleLen / 2;
        const midFraction = totalVal > 0 && arcCircumference > 0 ? (midDist / arcCircumference) : 0.5;
        // Semicircular angle: theta ranges from PI (left, 180 deg) down to 0 (right, 0 deg)
        const theta = Math.PI * (1 - Math.min(1, Math.max(0, midFraction)));
        // Tooltip target position slightly outside the arch (radius 100)
        const tooltipR = 100;
        const anchorX = 115 + tooltipR * Math.cos(theta);
        const anchorY = 96 - tooltipR * Math.sin(theta);
        // Normalized coordinates in viewBox percentage (viewBox: "15 0 200 108")
        const anchorLeftPct = Math.max(0, Math.min(100, ((anchorX - 15) / 200) * 100));
        const anchorTopPct = Math.max(-5, Math.min(95, (anchorY / 108) * 100));

        return {
            ...seg,
            val,
            fraction,
            visibleLen,
            offset,
            anchorLeftPct,
            anchorTopPct,
        };
    });

    const matchPct = totalVal > 0 ? Math.round((matched / totalVal) * 100) : 0;

    return (
        <div className="flex flex-col items-center justify-between w-full h-full select-none min-h-0">
            {/* Arch Diagram SVG with Center Total & Segment-Adaptive Tooltip */}
            <div className="relative w-full max-w-[240px] flex items-center justify-center my-auto min-h-0">
                {/* Floating Light Pill Tooltip positioned on the EXACT side touched/hovered */}
                {hoveredSeg && (
                    <div
                        className="absolute z-20 pointer-events-none transition-all duration-200"
                        style={{
                            left: `${hoveredSeg.anchorLeftPct != null ? hoveredSeg.anchorLeftPct : 50}%`,
                            top: `${hoveredSeg.anchorTopPct != null ? hoveredSeg.anchorTopPct : 0}%`,
                            transform: (hoveredSeg.anchorLeftPct != null && hoveredSeg.anchorLeftPct < 25)
                                ? 'translate(0%, -100%)'
                                : (hoveredSeg.anchorLeftPct != null && hoveredSeg.anchorLeftPct > 75)
                                    ? 'translate(-100%, -100%)'
                                    : 'translate(-50%, -100%)',
                        }}
                    >
                        <div className="bg-white/95 backdrop-blur-sm border border-slate-200/90 shadow-md rounded-xl px-2.5 py-0.5 flex items-center gap-1.5 whitespace-nowrap">
                            <span className="w-2 h-2 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: hoveredSeg.color }} />
                            <span className="text-[11px] font-bold text-slate-700">{hoveredSeg.label || hoveredSeg.name}:</span>
                            <span className="font-mono text-[11px] font-black text-slate-900">{formatNumber(hoveredSeg.val)}</span>
                        </div>
                    </div>
                )}

                <svg viewBox="15 0 200 108" className="w-full h-auto max-h-[110px] sm:max-h-[125px] overflow-visible">
                    {/* Background Arc Track (Light Gray) */}
                    <path
                        d="M 30 96 A 85 85 0 0 1 200 96"
                        fill="none"
                        stroke="#f1f5f9"
                        strokeWidth={22}
                        strokeLinecap="butt"
                    />

                    {/* Proportional Multi-Colored Segments */}
                    {totalVal > 0 && renderedSegments.map((seg) => {
                        if (seg.val <= 0 || seg.visibleLen <= 0) return null;
                        const isHovered = hoveredSeg?.key === seg.key;
                        return (
                            <path
                                key={seg.key || seg.name}
                                d="M 30 96 A 85 85 0 0 1 200 96"
                                fill="none"
                                stroke={seg.color}
                                strokeWidth={isHovered ? 26 : 22}
                                strokeDasharray={`${seg.visibleLen} ${arcCircumference}`}
                                strokeDashoffset={-seg.offset}
                                strokeLinecap="butt"
                                className="transition-all duration-300 ease-out cursor-pointer"
                                onMouseEnter={() => setHoveredSeg(seg)}
                                onMouseLeave={() => setHoveredSeg(null)}
                                onTouchStart={() => setHoveredSeg(seg)}
                            />
                        );
                    })}

                    {/* Center stats locked directly into SVG coordinates so they NEVER clip or misalign */}
                    <text x="115" y="78" textAnchor="middle" fill="#0f172a" fontSize="24" fontWeight="900" fontFamily="ui-monospace, monospace">
                        {formatNumber(totalVal)}
                    </text>
                    <text x="115" y="93" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="800" letterSpacing="0.06em">
                        TOTAL INVOICES
                    </text>
                </svg>
            </div>

            {/* All Category Badges below the Arch: 2 Columns with zero overlap and full names */}
            <div className="grid grid-cols-2 gap-1 sm:gap-1.5 w-full pt-1 sm:pt-1.5 border-t border-slate-100 shrink-0">
                {renderedSegments.map((seg) => (
                    <div
                        key={seg.key || seg.name}
                        className="flex items-center justify-between py-0.5 px-2 rounded-lg bg-slate-50/80 border border-slate-100 hover:bg-slate-100/80 transition-colors cursor-pointer"
                        onMouseEnter={() => setHoveredSeg(seg)}
                        onMouseLeave={() => setHoveredSeg(null)}
                    >
                        <div className="flex items-center gap-1.5 min-w-0 pr-1">
                            <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: seg.color }}
                            />
                            <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                                {seg.name}
                            </span>
                        </div>
                        <span
                            className="text-xs sm:text-sm font-black px-1.5 py-0.5 rounded font-mono shrink-0 ml-1 leading-none min-w-[24px] text-center"
                            style={{
                                backgroundColor: `${seg.color}18`,
                                color: seg.color,
                            }}
                        >
                            {formatNumber(seg.value)}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Premium Stats Card (With Safe Bounds & Overflow Prevention)
// ---------------------------------------------------------
function StatsCard({ title, icon: Icon, value, isStorage = false, unit, subtitle, onClick, colorClass = 'text-blue-600 bg-blue-50 border border-blue-100/50' }) {
    return (
        <div
            onClick={onClick}
            className={`rounded-xl border border-slate-200/60 bg-white p-4 sm:p-5 shadow-[0_2px_8px_rgba(148,163,184,0.05)] hover:border-slate-300 hover:shadow-lg hover:shadow-slate-200/40 transition-all duration-200 flex flex-col justify-between h-full min-h-0 overflow-hidden select-none ${onClick ? 'cursor-pointer' : ''}`}
        >
            <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
                <span className="text-xs font-black uppercase tracking-wider text-slate-500 leading-snug line-clamp-2" title={title}>{title}</span>
                {Icon && (
                    <div className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl ${colorClass}`}>
                        <Icon size={18} strokeWidth={2.2} />
                    </div>
                )}
            </div>
            <div className="mt-2 sm:mt-3 shrink-0 min-w-0">
                <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight shrink-0">
                        {isStorage ? value : <AnimatedCounter value={value} />}
                    </span>
                    {unit && <span className="text-xs font-bold text-slate-500 truncate min-w-0">{unit}</span>}
                </div>
                {subtitle && <p className="mt-1 text-[11px] text-slate-600 font-bold truncate min-w-0" title={subtitle}>{subtitle}</p>}
            </div>
        </div>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Movable & Resizable Dashboard Widget Wrapper (Clean Professional || handles & _| corners)
// ---------------------------------------------------------
function DashboardWidgetWrapper({
    id,
    title,
    colSpan = 4,
    minColSpan = 2,
    maxColSpan = 12,
    width,
    minWidth = 160,
    maxWidth = 260,
    height,
    minHeight = 140,
    maxHeight = 600,
    isEditMode,
    isResizable = true,
    isGrid12 = true,
    isDragOver,
    dragOverPosition = 'after',
    isDragging,
    isResizing,
    resizingColSpan,
    resizingWidth,
    resizingHeight,
    resizingGhostWidth,
    resizingGhostHeight,
    resizingAxis,
    onEdgeResizeStart,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    onTouchDragStart,
    onTouchDragMove,
    onTouchDragEnd,
    onDelete,
    children
}) {
    // Keep host card strictly at committed dimensions so grid layout remains locked in place during drag/resize!
    const safeColSpan = Math.min(maxColSpan || 12, Math.max(minColSpan, Number(colSpan) || minColSpan));
    const safeHeight = Math.min(maxHeight || 600, Math.max(minHeight, Number(height) || minHeight));
    const safeWidth = width ? Math.min(maxWidth || 260, Math.max(minWidth || 160, Number(width))) : null;

    // Determine resize capabilities based on min vs max boundaries
    const canResizeWidth = isResizable && (isGrid12 ? (minColSpan < (maxColSpan || 12) && minColSpan < 12) : (minWidth < (maxWidth || 260)));
    const canResizeHeight = isResizable && minHeight < (maxHeight || 600);
    const canResizeAny = canResizeWidth || canResizeHeight;

    // Anchor orientation for Ghost Preview Box
    const anchorLeft = !resizingAxis?.includes('left');
    const anchorTop = !resizingAxis?.includes('top');
    const ghostW = resizingGhostWidth != null ? resizingGhostWidth : (safeWidth || (isGrid12 ? safeColSpan * 80 : 200));
    const ghostH = resizingGhostHeight != null ? resizingGhostHeight : safeHeight;
    const ghostColSpan = resizingColSpan != null ? resizingColSpan : safeColSpan;

    // Active touch/hover state: in normal resting view, hide side || bars and blue corner brackets.
    // Show them ONLY when the card is touched, hovered, or actively resizing!
    const [isCardActive, setIsCardActive] = useState(false);
    const touchTimerRef = useRef(null);

    const handleCardTouchStart = (e) => {
        setIsCardActive(true);
        if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
        if (!isEditMode) return;
        if (e.target.closest('[data-resize-handle="true"]') || e.target.closest('button')) return;
        onTouchDragStart && onTouchDragStart(e, id);
    };

    const handleCardTouchEnd = (e) => {
        if (!isResizing) {
            touchTimerRef.current = setTimeout(() => {
                setIsCardActive(false);
            }, 3000);
        }
        if (!isEditMode) return;
        onTouchDragEnd && onTouchDragEnd(e);
    };

    const handleCardMouseEnter = () => {
        setIsCardActive(true);
    };

    const handleCardMouseLeave = () => {
        if (!isResizing) {
            setIsCardActive(false);
        }
    };

    const showResizeHandles = isResizing || isCardActive;

    return (
        <div
            data-widget-id={id}
            draggable={isEditMode}
            onDragStart={(e) => {
                if (!isEditMode) return;
                if (e.target.closest('[data-resize-handle="true"]') || e.target.closest('button')) {
                    e.preventDefault();
                    return;
                }
                e.stopPropagation();
                onDragStart && onDragStart(e, id);
            }}
            onDragEnd={onDragEnd}
            onTouchStart={handleCardTouchStart}
            onTouchMove={onTouchDragMove}
            onTouchEnd={handleCardTouchEnd}
            onMouseEnter={handleCardMouseEnter}
            onMouseLeave={handleCardMouseLeave}
            onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDragOver && onDragOver(e, id);
            }}
            onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDrop && onDrop(e, id);
            }}
            style={{
                gridColumn: isGrid12 ? `span ${safeColSpan} / span ${safeColSpan}` : undefined,
                width: !isGrid12 && safeWidth ? `${safeWidth}px` : undefined,
                flex: !isGrid12 ? (safeWidth ? `0 0 ${safeWidth}px` : '1 1 0px') : undefined,
                minWidth: !isGrid12 ? (safeWidth ? `${safeWidth}px` : '170px') : undefined,
                minHeight: `${safeHeight}px`,
                height: `${safeHeight}px`
            }}
            className={`${isGrid12 ? 'col-span-12' : ''} group relative flex flex-col transition-all duration-150 rounded-2xl ${
                isEditMode
                    ? (showResizeHandles ? 'cursor-move ring-2 ring-blue-500/90 shadow-md' : 'cursor-move ring-1 ring-slate-200/90 hover:ring-2 hover:ring-blue-500/80 shadow-xs')
                    : ''
            } ${isResizing ? 'ring-2 ring-blue-500 shadow-xl' : ''} ${
                isDragging ? 'opacity-40 border-2 border-dashed border-blue-400' : ''
            }`}
        >
            {/* 4-Way Movable Badge (<> icon) & Delete Button visible in edit mode */}
            {isEditMode && (
                <div className="absolute top-2 right-2 z-30 flex items-center gap-1 pointer-events-auto">
                    <div
                        className="flex items-center justify-center w-6 h-6 rounded-md bg-white/95 text-blue-600 shadow-xs border border-blue-200/90 pointer-events-none transition-transform hover:scale-105"
                        title="Click and drag anywhere to move"
                    >
                        <Move size={13} strokeWidth={2.2} />
                    </div>
                    {onDelete && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onDelete(id);
                            }}
                            onMouseDown={(e) => {
                                e.stopPropagation();
                            }}
                            className="flex items-center justify-center w-6 h-6 rounded-md bg-white/95 text-rose-500 hover:text-white hover:bg-rose-500 shadow-xs border border-rose-200 hover:border-rose-500 transition-all cursor-pointer pointer-events-auto"
                            title={`Delete ${title || 'Card'}`}
                        >
                            <Trash2 size={12} strokeWidth={2.2} />
                        </button>
                    )}
                </div>
            )}

            {/* Widget Main Content Container: when in edit mode, pointer-events are disabled so dragging anywhere on the card initiates move */}
            <div className={`h-full w-full min-h-0 flex flex-col ${isDragging || isEditMode ? 'pointer-events-none select-none' : ''}`}>
                {children}
            </div>

            {/* Visual Insertion Indicator for Reordering (Vertical Glowing Bar on Left or Right) */}
            {isDragOver && (
                <div className="absolute inset-0 rounded-2xl pointer-events-none z-50 overflow-visible">
                    {/* Subtle Side Tint Highlight */}
                    <div
                        className={`absolute inset-0 rounded-2xl transition-all duration-150 ${
                            dragOverPosition === 'before'
                                ? 'bg-gradient-to-r from-blue-500/20 via-blue-500/5 to-transparent border-l-2 border-blue-600'
                                : 'bg-gradient-to-l from-blue-500/20 via-blue-500/5 to-transparent border-r-2 border-blue-600'
                        }`}
                    />

                    {/* Left Insertion Marker Bar (when inserting before this card) */}
                    {dragOverPosition === 'before' && (
                        <div className="absolute -left-1.5 top-0 bottom-0 w-1.5 bg-blue-600 rounded-full shadow-[0_0_14px_rgba(37,99,235,0.95)]">
                            <div className="absolute -top-1.5 -left-1 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-md" />
                            <div className="absolute -bottom-1.5 -left-1 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-md" />
                            <div className="absolute left-3 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-xs shadow-xl flex items-center gap-1.5 whitespace-nowrap">
                                <Move size={12} className="text-white" />
                                <span>Insert Before</span>
                            </div>
                        </div>
                    )}

                    {/* Right Insertion Marker Bar (when inserting after this card) */}
                    {dragOverPosition === 'after' && (
                        <div className="absolute -right-1.5 top-0 bottom-0 w-1.5 bg-blue-600 rounded-full shadow-[0_0_14px_rgba(37,99,235,0.95)]">
                            <div className="absolute -top-1.5 -right-1 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-md" />
                            <div className="absolute -bottom-1.5 -right-1 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-md" />
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-xs shadow-xl flex items-center gap-1.5 whitespace-nowrap">
                                <Move size={12} className="text-white" />
                                <span>Insert After</span>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Active Resizing Ghost Outline (Floating preview: keeps grid steady while showing new size live) */}
            {isResizing && (
                <div
                    className="absolute z-50 pointer-events-none rounded-2xl border-2 border-dashed border-blue-600 bg-blue-500/15 shadow-[0_12px_30px_rgba(37,99,235,0.25)] backdrop-blur-[1px] flex flex-col justify-between p-3.5"
                    style={{
                        width: `${Math.round(ghostW)}px`,
                        height: `${Math.round(ghostH)}px`,
                        top: anchorTop ? 0 : undefined,
                        bottom: anchorTop ? undefined : 0,
                        left: anchorLeft ? 0 : undefined,
                        right: anchorLeft ? undefined : 0,
                    }}
                >
                    {/* Live floating size badge */}
                    <div className="self-end px-3 py-1 rounded-lg bg-blue-600 text-white font-mono text-xs font-bold shadow-lg flex items-center gap-2 border border-blue-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>
                            {isGrid12
                                ? `Col: ${ghostColSpan}/12 · ${Math.round(ghostW)}px × ${Math.round(ghostH)}px`
                                : `${Math.round(ghostW)}px × ${Math.round(ghostH)}px`}
                        </span>
                        <span className="text-[10px] text-blue-200 font-medium ml-1">Release to apply</span>
                    </div>

                    {/* Live helper note at bottom */}
                    <div className="self-start px-2 py-0.5 rounded bg-blue-900/80 text-blue-100 text-[10px] font-semibold tracking-wide">
                        {isGrid12 && ghostColSpan !== safeColSpan
                            ? `Will expand to ${ghostColSpan} columns`
                            : Math.round(ghostH) !== safeHeight
                            ? `Height: ${Math.round(ghostH)}px`
                            : 'Drag handle to resize'}
                    </div>
                </div>
            )}

            {/* PROFESSIONAL EDGE HANDLES ('||' line alone, on resizable widgets only) */}
            {/* Right edge: vertical '||' handle (only if width is resizable) */}
            {isEditMode && canResizeWidth && (
                <div
                    data-resize-handle="true"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onEdgeResizeStart && onEdgeResizeStart(e, id, 'right');
                    }}
                    className={`absolute -right-2 top-1/2 -translate-y-1/2 w-5 h-10 flex items-center justify-center cursor-col-resize z-30 touch-none select-none transition-opacity duration-150 group/handle ${
                        showResizeHandles
                            ? 'opacity-100 pointer-events-auto'
                            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                    }`}
                    title="Drag to resize width"
                >
                    <div className="w-1.5 h-7 rounded-full bg-slate-400 group-hover/handle:bg-blue-600 transition-colors flex items-center justify-center shadow-xs">
                        <div className="w-[1px] h-3.5 bg-white" />
                    </div>
                </div>
            )}

            {/* Left edge: vertical '||' handle (only if width is resizable) */}
            {isEditMode && canResizeWidth && (
                <div
                    data-resize-handle="true"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onEdgeResizeStart && onEdgeResizeStart(e, id, 'left');
                    }}
                    className={`absolute -left-2 top-1/2 -translate-y-1/2 w-5 h-10 flex items-center justify-center cursor-col-resize z-30 touch-none select-none transition-opacity duration-150 group/handle ${
                        showResizeHandles
                            ? 'opacity-100 pointer-events-auto'
                            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                    }`}
                    title="Drag to resize width"
                >
                    <div className="w-1.5 h-7 rounded-full bg-slate-400 group-hover/handle:bg-blue-600 transition-colors flex items-center justify-center shadow-xs">
                        <div className="w-[1px] h-3.5 bg-white" />
                    </div>
                </div>
            )}

            {/* Bottom edge: horizontal '==' handle (only if height is resizable) */}
            {isEditMode && canResizeHeight && (
                <div
                    data-resize-handle="true"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onEdgeResizeStart && onEdgeResizeStart(e, id, 'bottom');
                    }}
                    className={`absolute -bottom-2 left-1/2 -translate-x-1/2 h-5 w-10 flex items-center justify-center cursor-row-resize z-30 touch-none select-none transition-opacity duration-150 group/handle ${
                        showResizeHandles
                            ? 'opacity-100 pointer-events-auto'
                            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                    }`}
                    title="Drag to resize height"
                >
                    <div className="h-1.5 w-7 rounded-full bg-slate-400 group-hover/handle:bg-blue-600 transition-colors flex flex-col items-center justify-center shadow-xs">
                        <div className="h-[1px] w-3.5 bg-white" />
                    </div>
                </div>
            )}

            {/* Top edge: horizontal '==' handle (only if height is resizable) */}
            {isEditMode && canResizeHeight && (
                <div
                    data-resize-handle="true"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onEdgeResizeStart && onEdgeResizeStart(e, id, 'top');
                    }}
                    className={`absolute -top-2 left-1/2 -translate-x-1/2 h-5 w-10 flex items-center justify-center cursor-row-resize z-30 touch-none select-none transition-opacity duration-150 group/handle ${
                        showResizeHandles
                            ? 'opacity-100 pointer-events-auto'
                            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                    }`}
                    title="Drag to resize height"
                >
                    <div className="h-1.5 w-7 rounded-full bg-slate-400 group-hover/handle:bg-blue-600 transition-colors flex flex-col items-center justify-center shadow-xs">
                        <div className="h-[1px] w-3.5 bg-white" />
                    </div>
                </div>
            )}

            {/* CORNER BRACKET HANDLES ('_|' corner brackets in Royal Blue) */}
            {/* Corner 1: Top-Left (⌜) */}
            {isEditMode && canResizeWidth && canResizeHeight && (
                <div
                    data-resize-handle="true"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onEdgeResizeStart && onEdgeResizeStart(e, id, 'top-left');
                    }}
                    className={`absolute -top-1 -left-1 w-5 h-5 flex items-start justify-start cursor-nwse-resize z-40 touch-none select-none p-0.5 transition-opacity duration-150 group/corner ${
                        showResizeHandles
                            ? 'opacity-100 pointer-events-auto'
                            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                    }`}
                    title="Drag corner to resize"
                >
                    <div className="w-2.5 h-2.5 border-t-2 border-l-2 border-blue-600 group-hover/corner:border-blue-700 transition-colors shadow-2xs" />
                </div>
            )}

            {/* Corner 2: Top-Right (⌝) */}
            {isEditMode && canResizeWidth && canResizeHeight && (
                <div
                    data-resize-handle="true"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onEdgeResizeStart && onEdgeResizeStart(e, id, 'top-right');
                    }}
                    className={`absolute -top-1 -right-1 w-5 h-5 flex items-start justify-end cursor-nesw-resize z-40 touch-none select-none p-0.5 transition-opacity duration-150 group/corner ${
                        showResizeHandles
                            ? 'opacity-100 pointer-events-auto'
                            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                    }`}
                    title="Drag corner to resize"
                >
                    <div className="w-2.5 h-2.5 border-t-2 border-r-2 border-blue-600 group-hover/corner:border-blue-700 transition-colors shadow-2xs" />
                </div>
            )}

            {/* Corner 3: Bottom-Left (⌞) */}
            {isEditMode && canResizeWidth && canResizeHeight && (
                <div
                    data-resize-handle="true"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onEdgeResizeStart && onEdgeResizeStart(e, id, 'bottom-left');
                    }}
                    className={`absolute -bottom-1 -left-1 w-5 h-5 flex items-end justify-start cursor-nesw-resize z-40 touch-none select-none p-0.5 transition-opacity duration-150 group/corner ${
                        showResizeHandles
                            ? 'opacity-100 pointer-events-auto'
                            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                    }`}
                    title="Drag corner to resize"
                >
                    <div className="w-2.5 h-2.5 border-b-2 border-l-2 border-blue-600 group-hover/corner:border-blue-700 transition-colors shadow-2xs" />
                </div>
            )}

            {/* Corner 4: Bottom-Right (_| shape) */}
            {isEditMode && canResizeWidth && canResizeHeight && (
                <div
                    data-resize-handle="true"
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onEdgeResizeStart && onEdgeResizeStart(e, id, 'bottom-right');
                    }}
                    className={`absolute -bottom-1 -right-1 w-5 h-5 flex items-end justify-end cursor-nwse-resize z-40 touch-none select-none p-0.5 transition-opacity duration-150 group/corner ${
                        showResizeHandles
                            ? 'opacity-100 pointer-events-auto'
                            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                    }`}
                    title="Drag corner to resize"
                >
                    <div className="w-2.5 h-2.5 border-b-2 border-r-2 border-blue-600 group-hover/corner:border-blue-700 transition-colors shadow-2xs" />
                </div>
            )}
        </div>
    );
}


// Vector SVG Empty State Illustration
function EmptyState({ title, message, type = 'bookmarks' }) {
    return (
        <div className="flex flex-col items-center justify-center p-8 text-center bg-slate-50/40 rounded-xl border border-dashed border-slate-200">
            {type === 'bookmarks' ? (
                <svg className="w-16 h-16 text-slate-300 mb-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                    <line x1="12" y1="7" x2="12" y2="13" />
                    <line x1="9" y1="10" x2="15" y2="10" />
                </svg>
            ) : (
                <svg className="w-16 h-16 text-slate-300 mb-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="9" y1="15" x2="15" y2="15" />
                    <line x1="9" y1="19" x2="15" y2="19" />
                    <line x1="9" y1="11" x2="11" y2="11" />
                </svg>
            )}
            <h4 className="text-xs font-bold text-slate-700">{title}</h4>
            <p className="mt-1 text-[11px] text-slate-600 font-semibold max-w-xs">{message}</p>
        </div>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Card Header with Table / Graph Toggle
// ---------------------------------------------------------
function CardHeaderToggle({ title, subtitle, icon: Icon, iconColor = 'text-blue-600 bg-blue-50 border-blue-100', viewMode, onToggle, badge, actionComponent }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 mb-4">
            <div className="flex items-center gap-2.5 min-w-0">
                {Icon && (
                    <div className={`h-8 w-8 rounded-xl flex items-center justify-center border flex-shrink-0 ${iconColor}`}>
                        <Icon size={16} strokeWidth={2.2} />
                    </div>
                )}
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 truncate">{title}</h3>
                        {badge}
                    </div>
                    {subtitle && <p className="text-[10px] text-slate-400 font-bold -mt-0.5 truncate">{subtitle}</p>}
                </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
                {actionComponent}
                {onToggle && (
                    <button
                        type="button"
                        onClick={onToggle}
                        className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-blue-600 shadow-2xs transition-all cursor-pointer flex items-center justify-center"
                        title={viewMode === 'graph' ? 'Switch to Table View' : 'Switch to Graph View'}
                    >
                        {viewMode === 'graph' ? (
                            <TableIcon size={15} strokeWidth={2.2} />
                        ) : (
                            <BarChart3 size={15} strokeWidth={2.2} />
                        )}
                    </button>
                )}
            </div>
        </div>
    );
}

// Bulk Upload Drag and Drop Modal
function BulkUploadModal({ isOpen, onClose, cabinet, initialFiles = [], onUploadComplete }) {
    const [files, setFiles] = useState([]);
    const [alertedDuplicates, setAlertedDuplicates] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef(null);

    useEffect(() => {
        if (files.length === 0) {
            setAlertedDuplicates(false);
            return;
        }

        const allFinished = files.every(f => f.status === 'success' || f.status === 'error');
        if (allFinished && !alertedDuplicates) {
            const duplicateFiles = files.filter(f => f.status === 'error' && (f.errorMsg.toLowerCase().includes('duplicate') || f.errorMsg.toLowerCase().includes('checksum')));
            if (duplicateFiles.length > 0) {
                setAlertedDuplicates(true);
                const fileNames = duplicateFiles.map(f => `⚠ ${f.name}`).join('\n');
                setTimeout(() => {
                    alert(`Some files were skipped because they already exist in this cabinet:\n\n${fileNames}`);
                }, 300);
            }
        }
    }, [files, alertedDuplicates]);

    useEffect(() => {
        if (initialFiles && initialFiles.length > 0) {
            setAlertedDuplicates(false);
            const newQueue = initialFiles.map(file => ({
                id: Math.random().toString(36).substring(7),
                file,
                name: file.name,
                size: file.size,
                progress: 0,
                status: 'queued',
                errorMsg: ''
            }));
            setFiles(newQueue);

            // Trigger uploads directly
            newQueue.forEach(async (fileObj) => {
                try {
                    setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, status: 'uploading', progress: 5 } : f));

                    await APIbridge.uploadFile(fileObj.file, {
                        cabinetId: cabinet.name,
                        onUploadProgress: (progressEvent) => {
                            const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                            setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, progress: percentCompleted } : f));
                        }
                    });

                    setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, status: 'success', progress: 100 } : f));
                } catch (error) {
                    const rawMsg = error.message || 'Upload failed';
                    const isDuplicate = rawMsg.toLowerCase().includes('duplicate') || rawMsg.toLowerCase().includes('checksum');
                    const errorMsg = isDuplicate ? 'Duplicate file detected in this cabinet' : rawMsg;
                    setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, status: 'error', errorMsg } : f));
                }
            });
        }
    }, [initialFiles]);

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        const droppedFiles = Array.from(e.dataTransfer.files);
        addFilesToQueue(droppedFiles);
    };

    const handleFileSelect = (e) => {
        const selectedFiles = Array.from(e.target.files);
        addFilesToQueue(selectedFiles);
    };

    const addFilesToQueue = (newFiles) => {
        const newQueue = newFiles.map(file => ({
            id: Math.random().toString(36).substring(7),
            file,
            name: file.name,
            size: file.size,
            progress: 0,
            status: 'queued', // queued, uploading, success, error
            errorMsg: ''
        }));
        setFiles(prev => [...prev, ...newQueue]);
    };

    const uploadSingleFile = async (fileObj) => {
        setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, status: 'uploading', progress: 5 } : f));

        try {
            await APIbridge.uploadFile(fileObj.file, {
                cabinetId: cabinet.name,
                onUploadProgress: (progressEvent) => {
                    const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                    setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, progress: percentCompleted } : f));
                }
            });
            setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, status: 'success', progress: 100 } : f));
        } catch (error) {
            const rawMsg = error.message || 'Upload failed';
            const isDuplicate = rawMsg.toLowerCase().includes('duplicate') || rawMsg.toLowerCase().includes('checksum');
            const errorMsg = isDuplicate ? 'Duplicate file detected in this cabinet' : rawMsg;
            setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, status: 'error', errorMsg } : f));
        }
    };

    const startUploads = () => {
        files.forEach(fileObj => {
            if (fileObj.status === 'queued' || fileObj.status === 'error') {
                uploadSingleFile(fileObj);
            }
        });
    };

    const removeFile = (id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
    };

    const resetQueue = () => {
        setFiles([]);
        setAlertedDuplicates(false);
    };

    const handleClose = () => {
        const hadSuccessfulUploads = files.some(f => f.status === 'success');
        resetQueue();
        onClose();
        if (hadSuccessfulUploads) {
            onUploadComplete();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
                initial={{ scale: 0.96, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.96, opacity: 0 }}
                className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            >
                {/* Header */}
                <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div>
                        <h3 className="text-sm font-bold text-slate-800">Bulk Document Ingestion</h3>
                        <p className="text-[11px] text-slate-600 font-bold">Target Cabinet: <span className="font-bold text-blue-600">{cabinet?.cabinet_name || cabinet?.name}</span></p>
                    </div>
                    <button onClick={handleClose} className="p-1.5 text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors">
                        <X size={16} />
                    </button>
                </div>

                {/* Drag and Drop Zone */}
                <div className="p-5 flex-1 overflow-y-auto space-y-5">
                    <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`cursor-pointer border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-all ${isDragging ? 'border-blue-500 bg-blue-50/20' : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50/50'
                            }`}
                    >
                        <input
                            type="file"
                            ref={fileInputRef}
                            multiple
                            onChange={handleFileSelect}
                            className="hidden"
                        />
                        <UploadCloud size={32} className="text-blue-500 mb-2.5" />
                        <h4 className="text-xs font-bold text-slate-700">Drag files here to upload</h4>
                        <p className="mt-0.5 text-[10px] text-slate-600 font-bold">PDF, images, spreadsheets supported</p>
                    </div>

                    {/* Queue List */}
                    {files.length > 0 && (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-500">Queue List ({files.length})</h5>
                                <button onClick={resetQueue} className="text-[10px] font-bold text-red-600 hover:text-red-700">Clear All</button>
                            </div>

                            <div className="space-y-2 max-h-[30vh] overflow-y-auto pr-1">
                                {files.map(fileObj => (
                                    <div key={fileObj.id} className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-between gap-3">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between mb-1">
                                                <p className="text-xs font-bold text-slate-700 truncate">{fileObj.name}</p>
                                                <span className="text-[9px] text-slate-600 font-bold">{(fileObj.size / 1024 / 1024).toFixed(2)} MB</span>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-300 ${fileObj.status === 'error' ? 'bg-red-500' : 'bg-blue-600'
                                                            }`}
                                                        style={{ width: `${fileObj.progress}%` }}
                                                    />
                                                </div>
                                                <span className="text-[9px] font-bold text-slate-500 whitespace-nowrap">{fileObj.progress}%</span>
                                            </div>
                                            {fileObj.status === 'error' && (
                                                <p className="text-[10px] font-bold text-red-500 mt-1">{fileObj.errorMsg}</p>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            {fileObj.status === 'success' && <CheckCircle2 size={15} className="text-emerald-500" />}
                                            {fileObj.status === 'error' && (
                                                <button onClick={() => uploadSingleFile(fileObj)} title={fileObj.errorMsg} className="p-1 hover:bg-slate-200 rounded text-red-500">
                                                    <RotateCcw size={12} />
                                                </button>
                                            )}
                                            {fileObj.status === 'uploading' && <Loader2 size={12} className="text-blue-500 animate-spin" />}
                                            <button onClick={() => removeFile(fileObj.id)} className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-700">
                                                <X size={12} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2.5">
                    <button onClick={handleClose} className="px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-xl transition-colors">
                        Close
                    </button>
                    <button
                        onClick={startUploads}
                        disabled={files.length === 0 || files.every(f => f.status === 'success')}
                        className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 font-bold text-xs text-white rounded-xl transition-colors shadow-sm"
                    >
                        Ingest Queue
                    </button>
                </div>
            </motion.div>
        </div>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Custom Cabinet Dropdown
// ---------------------------------------------------------
function DashboardCabinetDropdown({ cabinets = [], value, onChange }) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const containerRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const selectedCabinet = useMemo(() => {
        if (!value) return null;
        return safeArray(cabinets).find(c => String(c?.name) === String(value) || String(c?.cabinet_name) === String(value));
    }, [cabinets, value]);

    const filteredList = useMemo(() => {
        if (!search.trim()) return safeArray(cabinets);
        const q = search.toLowerCase();
        return safeArray(cabinets).filter(c => {
            const name = String(c?.cabinet_name || c?.name || '').toLowerCase();
            return name.includes(q);
        });
    }, [cabinets, search]);

    return (
        <div className="relative min-w-[190px]" ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen(prev => !prev)}
                className={`w-full bg-white border rounded-xl px-4 text-sm font-bold transition-all flex items-center justify-between gap-2 shadow-sm h-10 cursor-pointer ${
                    value ? 'border-blue-400 text-blue-900 bg-blue-50/20' : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
            >
                <div className="flex items-center gap-2 min-w-0">
                    <Folder size={16} className={value ? "text-blue-600 shrink-0" : "text-slate-400 shrink-0"} />
                    <span className="truncate">
                        {selectedCabinet?.cabinet_name || selectedCabinet?.name || 'All Cabinets'}
                    </span>
                </div>
                <ChevronDown size={14} className={`text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-600' : ''}`} />
            </button>

            {isOpen && (
                <div className="absolute left-0 top-[calc(100%+6px)] z-50 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/90 p-2 space-y-1.5 animate-in fade-in zoom-in-95 duration-100">
                    {safeArray(cabinets).length > 4 && (
                        <div className="relative mb-1">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search cabinets..."
                                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-blue-500 font-medium"
                                autoFocus
                            />
                        </div>
                    )}
                    <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
                        <button
                            type="button"
                            onClick={() => { onChange(''); setIsOpen(false); setSearch(''); }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                !value ? 'bg-blue-50 text-blue-700 font-extrabold' : 'text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <span className="flex items-center gap-2">
                                <Layers size={13} className={!value ? "text-blue-600" : "text-slate-400"} />
                                All Cabinets
                            </span>
                            {!value && <Check size={13} className="text-blue-600" />}
                        </button>

                        {filteredList.map(cab => {
                            const isSelected = String(cab.name) === String(value);
                            return (
                                <button
                                    key={cab.name}
                                    type="button"
                                    onClick={() => { onChange(cab.name); setIsOpen(false); setSearch(''); }}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                        isSelected ? 'bg-blue-50 text-blue-700 font-extrabold' : 'text-slate-700 hover:bg-slate-50'
                                    }`}
                                >
                                    <span className="flex items-center gap-2 truncate">
                                        <Folder size={13} className={isSelected ? "text-blue-600" : "text-slate-400"} />
                                        <span className="truncate">{cab.cabinet_name || cab.name}</span>
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {cab.file_count != null && (
                                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium font-mono">
                                                {cab.file_count}
                                            </span>
                                        )}
                                        {isSelected && <Check size={13} className="text-blue-600" />}
                                    </div>
                                </button>
                            );
                        })}

                        {filteredList.length === 0 && (
                            <p className="text-[11px] text-slate-400 text-center py-3 font-medium">No matching cabinets</p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Custom Date Filter Popover Panel
// ---------------------------------------------------------
function DashboardDateFilterPopover({ startDate, endDate, onStartDateChange, onEndDateChange, onReset }) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);
    const todayStr = useMemo(() => getTodayStr(), []);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Format display range for trigger button
    const triggerLabel = useMemo(() => {
        const formatDMY = (iso) => {
            if (!iso) return '';
            const p = iso.split('-');
            if (p.length === 3) return `${p[2]}-${p[1]}-${p[0]}`;
            return iso;
        };

        if (startDate && endDate) {
            return `${formatDMY(startDate)} → ${formatDMY(endDate)}`;
        }
        if (startDate) {
            return `From: ${formatDMY(startDate)}`;
        }
        if (endDate) {
            return `To: ${formatDMY(endDate)}`;
        }
        return 'Date Filter';
    }, [startDate, endDate]);

    const hasActiveDate = Boolean(startDate || endDate);

    // Preset shortcuts
    const handlePreset = (type) => {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        const today = `${y}-${m}-${d}`;

        if (type === 'today') {
            onStartDateChange(today);
            onEndDateChange(today);
        } else if (type === '7days') {
            const past = new Date(now);
            past.setDate(past.getDate() - 6);
            const py = past.getFullYear();
            const pm = String(past.getMonth() + 1).padStart(2, '0');
            const pd = String(past.getDate()).padStart(2, '0');
            onStartDateChange(`${py}-${pm}-${pd}`);
            onEndDateChange(today);
        } else if (type === 'month') {
            const firstDay = `${y}-${m}-01`;
            onStartDateChange(firstDay);
            onEndDateChange(today);
        }
    };

    return (
        <div className="relative min-w-[190px]" ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen(prev => !prev)}
                className={`w-full bg-white border rounded-xl px-4 text-sm font-bold transition-all flex items-center justify-between gap-2 shadow-sm h-10 cursor-pointer ${
                    hasActiveDate ? 'border-blue-400 text-blue-900 bg-blue-50/30' : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
            >
                <div className="flex items-center gap-2 min-w-0">
                    <Calendar size={16} className={hasActiveDate ? "text-blue-600 shrink-0" : "text-slate-400 shrink-0"} />
                    <span className="truncate">{triggerLabel}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    {hasActiveDate && (
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                    )}
                    <ChevronDown size={14} className={`text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-600' : ''}`} />
                </div>
            </button>

            {isOpen && (
                <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-80 sm:w-84 bg-white rounded-2xl shadow-2xl border border-slate-200/90 p-4 space-y-3.5 animate-in fade-in zoom-in-95 duration-100">
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                                <Calendar size={14} />
                            </div>
                            <div>
                                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">Date Range Filter</h4>
                                <p className="text-[10px] text-slate-400 font-semibold">Strict DD-MM-YYYY past dates only</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                            <X size={15} />
                        </button>
                    </div>

                    {/* Quick Presets */}
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => handlePreset('today')}
                            className="flex-1 py-1 px-2 text-[10px] font-bold rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200/70 transition-colors cursor-pointer"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => handlePreset('7days')}
                            className="flex-1 py-1 px-2 text-[10px] font-bold rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200/70 transition-colors cursor-pointer"
                        >
                            Last 7 Days
                        </button>
                        <button
                            type="button"
                            onClick={() => handlePreset('month')}
                            className="flex-1 py-1 px-2 text-[10px] font-bold rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200/70 transition-colors cursor-pointer"
                        >
                            This Month
                        </button>
                    </div>

                    {/* Pickers (From Date & To Date) */}
                    <div className="space-y-2.5">
                        <SidebarDatePicker
                            label="FROM DATE"
                            value={startDate}
                            onChange={(val) => {
                                if (val && val > todayStr) return;
                                if (val && endDate && val > endDate) {
                                    onEndDateChange(val);
                                }
                                onStartDateChange(val);
                            }}
                            maxDate={endDate && endDate < todayStr ? endDate : todayStr}
                        />

                        <SidebarDatePicker
                            label="TO DATE"
                            value={endDate}
                            onChange={(val) => {
                                if (val && val > todayStr) return;
                                if (val && startDate && val < startDate) {
                                    onStartDateChange(val);
                                }
                                onEndDateChange(val);
                            }}
                            minDate={startDate || undefined}
                            maxDate={todayStr}
                        />
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        {hasActiveDate ? (
                            <button
                                type="button"
                                onClick={() => {
                                    onStartDateChange('');
                                    onEndDateChange('');
                                }}
                                className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                            >
                                Clear Dates
                            </button>
                        ) : <div />}
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs cursor-pointer"
                        >
                            Apply Filter
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------
// SUB-COMPONENT: Dynamic Dots for Document Intake Flow Chart
// Highlighted when day circle is clicked, Teal for intake > 0, Slate when 0
// ---------------------------------------------------------
function CustomFlowDot(props) {
    const { cx, cy, payload, selectedDay, onSelectDay } = props;
    if (cx == null || cy == null || isNaN(cx) || isNaN(cy) || !payload) return null;

    const count = Number(payload.count || 0);
    const isSelected = selectedDay && selectedDay.targetDateStr === payload.targetDateStr;

    // Do not draw orphaned dots below the axis when count is 0 and not selected
    if (count === 0 && !isSelected) return null;

    const fillColor = count > 0 ? '#0f766e' : '#cbd5e1';
    const strokeColor = isSelected ? '#5eead4' : '#ffffff';

    return (
        <circle
            cx={cx}
            cy={cy}
            r={isSelected ? 6.5 : 5}
            fill={isSelected ? '#0d9488' : fillColor}
            stroke={strokeColor}
            strokeWidth={isSelected ? 3 : 2}
            className="cursor-pointer transition-colors duration-150"
            style={{ filter: count > 0 ? 'drop-shadow(0 1px 2px rgba(0,0,0,0.2))' : 'none' }}
            onClick={(e) => {
                e.stopPropagation();
                if (onSelectDay) onSelectDay(isSelected ? null : payload);
            }}
        />
    );
}

function CustomFlowActiveDot(props) {
    const { cx, cy, payload } = props;
    if (cx == null || cy == null || isNaN(cx) || isNaN(cy) || !payload) return null;

    return (
        <g className="cursor-pointer">
            <circle cx={cx} cy={cy} r={8} fill="#99f6e4" opacity={0.65} />
            <circle cx={cx} cy={cy} r={5} fill="#0f766e" stroke="#ffffff" strokeWidth={2} />
        </g>
    );
}

function CustomFlowBarLabel(props) {
    const { x, y, width, value, flowDays, onSelectDay } = props;
    if (x == null || y == null || isNaN(x) || isNaN(y)) return null;

    // Accurately locate the entry for this specific bar by matching date strings (prevents any Recharts index-skipping misalignment)
    const entry = (flowDays && flowDays.find(d => d.day === value || d.targetDateStr === value))
        || (props.payload && props.payload.day ? props.payload : {})
        || (flowDays && flowDays[props.index])
        || {};

    const count = Number(entry.count ?? 0);
    if (count <= 0) return null;

    // Extract non-zero intake sources for this day
    const sources = entry.sources || {};
    const sourceEntries = Object.entries(sources)
        .filter(([_, c]) => Number(c) > 0)
        .map(([rawName, c]) => {
            const lower = rawName.toLowerCase();
            let name = rawName;
            if (lower.includes('manual')) name = 'Manual';
            else if (lower.includes('zoho')) name = 'Zoho';
            else if (lower.includes('gmail')) name = 'Gmail';
            else if (lower.includes('outlook')) name = 'Outlook';
            return { name, count: Number(c) };
        });

    if (sourceEntries.length === 0 && count > 0) {
        sourceEntries.push({ name: 'Manual', count });
    }

    // Determine lines to display:
    // If 2 sources (e.g. Manual and Zoho), display stacked:
    // Line 1: 2 Manual
    // Line 2: 8 Zoho (underneath, as requested)
    let lines = [];
    if (sourceEntries.length === 1) {
        lines = [`${sourceEntries[0].count} ${sourceEntries[0].name}`];
    } else {
        // Sort so Manual is on top if present, and Zoho is underneath
        const sorted = [...sourceEntries].sort((a, b) => {
            if (a.name === 'Manual') return -1;
            if (b.name === 'Manual') return 1;
            return b.count - a.count;
        });
        lines = sorted.slice(0, 2).map(s => `${s.count} ${s.name}`);
    }

    const isDoubleLine = lines.length >= 2;
    const pillHeight = isDoubleLine ? 34 : 22;
    const maxChars = Math.max(...lines.map(l => l.length));
    const pillWidth = Math.max(56, Math.min(84, Math.round(maxChars * 6.8 + 16)));
    const pillX = Math.round(x + (width - pillWidth) / 2);
    const pillY = Math.max(2, Math.round(y - pillHeight - 5));

    return (
        <g
            className="cursor-pointer select-none transition-transform hover:scale-105"
            onClick={(e) => {
                e.stopPropagation();
                if (onSelectDay) onSelectDay(prev => prev && prev.targetDateStr === entry.targetDateStr ? null : entry);
            }}
        >
            <rect
                x={pillX}
                y={pillY}
                width={pillWidth}
                height={pillHeight}
                rx={6}
                fill="#f0fdfa"
                stroke="#99f6e4"
                strokeWidth={1.2}
                style={{ filter: 'drop-shadow(0 1px 2px rgba(15, 118, 110, 0.10))' }}
            />
            {isDoubleLine ? (
                <>
                    <text
                        x={x + width / 2}
                        y={pillY + 13}
                        textAnchor="middle"
                        fill="#b45309"
                        fontSize={9.5}
                        fontWeight={900}
                    >
                        {lines[0]}
                    </text>
                    <text
                        x={x + width / 2}
                        y={pillY + 26.5}
                        textAnchor="middle"
                        fill="#042f2e"
                        fontSize={9.5}
                        fontWeight={900}
                    >
                        {lines[1]}
                    </text>
                </>
            ) : (
                <text
                    x={x + width / 2}
                    y={pillY + 14.5}
                    textAnchor="middle"
                    fill="#042f2e"
                    fontSize={9.5}
                    fontWeight={900}
                >
                    {lines[0]}
                </text>
            )}
        </g>
    );
}

// ---------------------------------------------------------
// MAIN EXPORTED COMPONENT
// ---------------------------------------------------------

// Helper: generate a user-scoped localStorage key so each user's
// dashboard customization is stored independently on the same device.
const getUserScopedKey = (baseKey, userEmail) => {
    if (!userEmail) return baseKey;
    // Sanitize email to be safe as a key suffix
    const safeSuffix = userEmail.replace(/[^a-zA-Z0-9@._-]/g, '_');
    return `${baseKey}__${safeSuffix}`;
};

export default function Dashboard() {
    const { user, organisation, activeWorkspace, cabinets: contextCabinets } = useApp();
    const navigate = useNavigate();

    // Application loading & statistics state
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastSync, setLastSync] = useState(null);
    const [currentTime, setCurrentTime] = useState(() => getCurrentTime());
    const [syncRotation, setSyncRotation] = useState(0);
    const [isSyncing, setIsSyncing] = useState(false);

    useEffect(() => {
        const updateTime = () => setCurrentTime(getCurrentTime());
        updateTime();
        const interval = setInterval(updateTime, 1000);
        window.addEventListener('scanify_timezone_changed', updateTime);
        return () => {
            clearInterval(interval);
            window.removeEventListener('scanify_timezone_changed', updateTime);
        };
    }, []);

    // Remove padding from main.scanify-content on dashboard so margins/padding are strictly equal on left and right
    useEffect(() => {
        const main = document.querySelector('.scanify-content');
        if (main) {
            const originalPadding = main.style.padding;
            main.style.padding = '0';
            return () => {
                main.style.padding = originalPadding;
            };
        }
    }, []);

    // Core data caches
    const [cabinets, setCabinets] = useState([]);
    const [workspaces, setWorkspaces] = useState([]);
    const [allDocuments, setAllDocuments] = useState([]);
    const [trashDocuments, setTrashDocuments] = useState([]);
    const [tags, setTags] = useState([]);

    // ---------------------------------------------------------
    // MOVABLE & RESIZABLE WIDGET DASHBOARD STATE
    // ---------------------------------------------------------
    const getWidgetMeta = useCallback((id) => {
        switch (id) {
            case 'total_docs':
            case 'cab_total_docs':
            case 'cab_std_total_docs':
                return { icon: FileText, category: 'KPI Metric', color: 'text-blue-600 bg-blue-50/90' };
            case 'three_way_match':
            case 'cab_matching_success':
            case 'three_way_detail':
            case 'cab_std_three_way_detail':
                return { icon: ShieldCheck, category: 'Reconciliation', color: 'text-emerald-600 bg-emerald-50/90' };
            case 'trash_docs':
                return { icon: Trash2, category: 'KPI Metric', color: 'text-rose-600 bg-rose-50/90' };
            case 'processing_docs':
            case 'cab_std_expiring_docs':
            case 'cab_std_expiring_horizon':
                return { icon: Clock, category: 'Status & Queue', color: 'text-amber-600 bg-amber-50/90' };
            case 'storage_used':
            case 'cab_std_storage_usage':
                return { icon: Database, category: 'Storage Usage', color: 'text-cyan-600 bg-cyan-50/90' };
            case 'doc_status':
            case 'cab_std_doc_status':
            case 'cab_std_monthly_analytics':
                return { icon: BarChart3, category: 'Analytics Chart', color: 'text-indigo-600 bg-indigo-50/90' };
            case 'intake_flow':
            case 'cab_std_intake_flow':
                return { icon: TrendingUp, category: 'Daily Intake Flow', color: 'text-teal-600 bg-teal-50/90' };
            case 'workflow_pending':
            case 'cab_std_workflow_pending':
                return { icon: GitBranch, category: 'Workflow Queue', color: 'text-violet-600 bg-violet-50/90' };
            case 'bookmarks':
            case 'cab_std_bookmarks':
                return { icon: Archive, category: 'Saved Documents', color: 'text-amber-600 bg-amber-50/90' };
            case 'cabinet_list':
            case 'cab_std_properties':
                return { icon: Folder, category: 'Cabinet Management', color: 'text-sky-600 bg-sky-50/90' };
            case 'pending_activities':
            case 'cab_std_activity_timeline':
                return { icon: Activity, category: 'Activity Timeline', color: 'text-orange-600 bg-orange-50/90' };
            case 'approved_docs':
                return { icon: CheckCircle2, category: 'Approvals & Verification', color: 'text-emerald-600 bg-emerald-50/90' };
            case 'cab_matching_failed':
            case 'cab_extraction_failed':
                return { icon: AlertTriangle, category: 'Exceptions & Errors', color: 'text-rose-600 bg-rose-50/90' };
            case 'cab_docs_extracted':
                return { icon: FileCheck2, category: 'Extraction', color: 'text-emerald-600 bg-emerald-50/90' };
            case 'cab_std_my_docs':
                return { icon: User, category: 'Personal Documents', color: 'text-purple-600 bg-purple-50/90' };
            case 'cab_std_checkout_docs':
            case 'cab_std_checkout_list':
                return { icon: ArrowRight, category: 'Checkout Documents', color: 'text-blue-600 bg-blue-50/90' };
            case 'cab_std_recent_uploads':
                return { icon: UploadCloud, category: 'Recent Uploads', color: 'text-blue-600 bg-blue-50/90' };
            default:
                return { icon: LayoutGrid, category: 'Dashboard Card', color: 'text-slate-600 bg-slate-50/90' };
        }
    }, []);

    const KPI_WIDGET_IDS = useMemo(() => ['total_docs', 'three_way_match', 'trash_docs', 'processing_docs', 'storage_used'], []);

    const DEFAULT_WIDGET_LAYOUT = useMemo(() => [
        { id: 'total_docs', title: 'Total Documents', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'three_way_match', title: '3-Way Match Status', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'trash_docs', title: 'Documents in Trash', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'processing_docs', title: 'Documents Processing', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'storage_used', title: 'Total File Storage', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'doc_status', title: 'Document Status', colSpan: 5, minColSpan: 4, maxColSpan: 12, height: 350, minHeight: 280, maxHeight: 500 },
        { id: 'intake_flow', title: 'Daily Document Intake & Extraction Flow', colSpan: 7, minColSpan: 4, maxColSpan: 7, height: 350, minHeight: 280, maxHeight: 600 },
        { id: 'three_way_detail', title: '3-Way Matching', colSpan: 4, minColSpan: 4, maxColSpan: 7, height: 350, minHeight: 280, maxHeight: 600 },
        { id: 'workflow_pending', title: 'Workflow', colSpan: 4, minColSpan: 4, maxColSpan: 7, height: 350, minHeight: 280, maxHeight: 600 },
        { id: 'bookmarks', title: 'Bookmark Documents', colSpan: 4, minColSpan: 4, maxColSpan: 7, height: 350, minHeight: 280, maxHeight: 600 },
        { id: 'cabinet_list', title: 'Cabinet List', colSpan: 12, minColSpan: 7, maxColSpan: 12, height: 420, minHeight: 360, maxHeight: 450 },
        { id: 'pending_activities', title: 'My Pending Activities', colSpan: 6, minColSpan: 4, maxColSpan: 7, height: 360, minHeight: 280, maxHeight: 600 },
        { id: 'approved_docs', title: 'Approved Documents', colSpan: 6, minColSpan: 4, maxColSpan: 7, height: 360, minHeight: 280, maxHeight: 600 }
    ], []);

    // ---------------------------------------------------------
    // ---------------------------------------------------------
    // MOVABLE & RESIZABLE CABINET CARDS STATE
    // ---------------------------------------------------------
    const DEFAULT_CABINET_CARDS_LAYOUT = useMemo(() => [
        { id: 'cab_total_docs', title: 'Total Documents', height: 148, minHeight: 140, maxHeight: 220 },
        { id: 'cab_docs_extracted', title: 'Documents Extracted', height: 148, minHeight: 140, maxHeight: 220 },
        { id: 'cab_matching_success', title: 'Matching Success', height: 148, minHeight: 140, maxHeight: 220 },
        { id: 'cab_matching_failed', title: 'Matching Failed', height: 148, minHeight: 140, maxHeight: 220 },
        { id: 'cab_extraction_failed', title: 'Extraction Failed', height: 148, minHeight: 140, maxHeight: 220 }
    ], []);

    const [cabinetCardsLayout, setCabinetCardsLayout] = useState(() => {
        const defaults = [
            { id: 'cab_total_docs', title: 'Total Documents', height: 148, minHeight: 140, maxHeight: 220 },
            { id: 'cab_docs_extracted', title: 'Documents Extracted', height: 148, minHeight: 140, maxHeight: 220 },
            { id: 'cab_matching_success', title: 'Matching Success', height: 148, minHeight: 140, maxHeight: 220 },
            { id: 'cab_matching_failed', title: 'Matching Failed', height: 148, minHeight: 140, maxHeight: 220 },
            { id: 'cab_extraction_failed', title: 'Extraction Failed', height: 148, minHeight: 140, maxHeight: 220 }
        ];
        try {
            const raw = localStorage.getItem('scanify_cabinet_cards_layout');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    const existingMap = new Map(parsed.map(w => [w.id, w]));
                    const merged = [];
                    parsed.forEach(p => {
                        const def = defaults.find(d => d.id === p.id);
                        if (def) {
                            const parsedHeight = Number(p.height);
                            const safeHeight = Math.max(def.minHeight, Math.min(def.maxHeight, parsedHeight || def.height));
                            merged.push({
                                ...def,
                                ...p,
                                height: safeHeight
                            });
                        }
                    });
                    return merged;
                }
            }
        } catch (_) {}
        return defaults;
    });

    // ---------------------------------------------------------
    // STANDARD CABINET VIEW: MOVABLE & RESIZABLE CARDS STATE
    // ---------------------------------------------------------
    const CABINET_STD_KPI_IDS = useMemo(() => [
        'cab_std_total_docs',
        'cab_std_my_docs',
        'cab_std_expiring_docs',
        'cab_std_checkout_docs'
    ], []);

    const CABINET_STD_MAIN_IDS = useMemo(() => [
        'cab_std_expiring_horizon',
        'cab_std_properties',
        'cab_std_checkout_list',
        'cab_std_doc_status',
        'cab_std_intake_flow',
        'cab_std_three_way_detail',
        'cab_std_workflow_pending',
        'cab_std_bookmarks',
        'cab_std_monthly_analytics',
        'cab_std_storage_usage',
        'cab_std_recent_uploads',
        'cab_std_activity_timeline'
    ], []);

    const DEFAULT_CABINET_STD_LAYOUT = useMemo(() => [
        { id: 'cab_std_total_docs', title: 'Total Documents', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'cab_std_my_docs', title: 'My Documents', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'cab_std_expiring_docs', title: 'Doc Expiring in 10 Days', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'cab_std_checkout_docs', title: 'Check Out Document', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
        { id: 'cab_std_expiring_horizon', title: 'Expiring Documents', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
        { id: 'cab_std_properties', title: 'Cabinet Property', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
        { id: 'cab_std_checkout_list', title: 'CheckOut Documents', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
        { id: 'cab_std_doc_status', title: 'Document Status', colSpan: 5, minColSpan: 4, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 500 },
        { id: 'cab_std_intake_flow', title: 'Daily Document Intake & Extraction Flow', colSpan: 7, minColSpan: 4, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 600 },
        { id: 'cab_std_three_way_detail', title: '3-Way Matching', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 600 },
        { id: 'cab_std_workflow_pending', title: 'Workflow', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 600 },
        { id: 'cab_std_bookmarks', title: 'Bookmark Documents', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 600 },
        { id: 'cab_std_monthly_analytics', title: 'Monthly Document Analytics', colSpan: 8, minColSpan: 4, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
        { id: 'cab_std_storage_usage', title: 'Storage Usage', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
        { id: 'cab_std_recent_uploads', title: 'Recent Uploads', colSpan: 6, minColSpan: 4, maxColSpan: 12, height: 400, minHeight: 300, maxHeight: 600 },
        { id: 'cab_std_activity_timeline', title: 'Activity Timeline', colSpan: 6, minColSpan: 4, maxColSpan: 12, height: 400, minHeight: 300, maxHeight: 600 }
    ], []);

    const [cabinetStdLayout, setCabinetStdLayout] = useState(() => {
        const defaults = [
            { id: 'cab_std_total_docs', title: 'Total Documents', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'cab_std_my_docs', title: 'My Documents', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'cab_std_expiring_docs', title: 'Doc Expiring in 10 Days', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'cab_std_checkout_docs', title: 'Check Out Document', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'cab_std_expiring_horizon', title: 'Expiring Documents', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
            { id: 'cab_std_properties', title: 'Cabinet Property', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
            { id: 'cab_std_checkout_list', title: 'CheckOut Documents', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
            { id: 'cab_std_doc_status', title: 'Document Status', colSpan: 5, minColSpan: 4, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 500 },
            { id: 'cab_std_intake_flow', title: 'Daily Document Intake & Extraction Flow', colSpan: 7, minColSpan: 4, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 600 },
            { id: 'cab_std_three_way_detail', title: '3-Way Matching', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 600 },
            { id: 'cab_std_workflow_pending', title: 'Workflow', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 600 },
            { id: 'cab_std_bookmarks', title: 'Bookmark Documents', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 420, minHeight: 380, maxHeight: 600 },
            { id: 'cab_std_monthly_analytics', title: 'Monthly Document Analytics', colSpan: 8, minColSpan: 4, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
            { id: 'cab_std_storage_usage', title: 'Storage Usage', colSpan: 4, minColSpan: 3, maxColSpan: 12, height: 380, minHeight: 280, maxHeight: 550 },
            { id: 'cab_std_recent_uploads', title: 'Recent Uploads', colSpan: 6, minColSpan: 4, maxColSpan: 12, height: 400, minHeight: 300, maxHeight: 600 },
            { id: 'cab_std_activity_timeline', title: 'Activity Timeline', colSpan: 6, minColSpan: 4, maxColSpan: 12, height: 400, minHeight: 300, maxHeight: 600 }
        ];
        try {
            const raw = localStorage.getItem('scanify_cabinet_std_layout');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    const existingMap = new Map(parsed.map(w => [w.id, w]));
                    const merged = [];
                    parsed.forEach(p => {
                        const def = defaults.find(d => d.id === p.id);
                        if (def) {
                            const isKpi = ['cab_std_total_docs', 'cab_std_my_docs', 'cab_std_expiring_docs', 'cab_std_checkout_docs'].includes(def.id);
                            const parsedColSpan = Number(p.colSpan) || def.colSpan;
                            const safeColSpan = isKpi
                                ? 1
                                : Math.max(def.minColSpan, Math.min(def.maxColSpan || 12, parsedColSpan));
                            const parsedHeight = Number(p.height);
                            const safeHeight = isKpi
                                ? Math.max(140, Math.min(180, parsedHeight || 160))
                                : Math.max(def.minHeight, Math.min(def.maxHeight || 600, parsedHeight || def.height));
                            const parsedWidth = isKpi && p.width ? Number(p.width) : null;
                            const safeWidth = parsedWidth ? Math.max(160, Math.min(260, parsedWidth)) : null;
                            merged.push({
                                ...def,
                                ...p,
                                colSpan: safeColSpan,
                                width: safeWidth,
                                height: safeHeight
                            });
                        }
                    });
                    return merged;
                }
            }
        } catch (_) {}
        return defaults;
    });

    const [isWidgetEditMode, setIsWidgetEditMode] = useState(false);
    const [hasCustomLayout, setHasCustomLayout] = useState(() => {
        try {
            return Boolean(localStorage.getItem('scanify_dashboard_custom_layout'));
        } catch (_) {
            return false;
        }
    });
    const [widgetLayout, setWidgetLayout] = useState(() => {
        const defaults = [
            { id: 'total_docs', title: 'Total Documents', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'three_way_match', title: '3-Way Match Status', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'trash_docs', title: 'Documents in Trash', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'processing_docs', title: 'Documents Processing', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'storage_used', title: 'Total File Storage', colSpan: 1, minColSpan: 1, maxColSpan: 1, width: null, minWidth: 160, maxWidth: 260, height: 160, minHeight: 140, maxHeight: 180 },
            { id: 'doc_status', title: 'Document Status', colSpan: 5, minColSpan: 4, maxColSpan: 12, height: 350, minHeight: 280, maxHeight: 500 },
            { id: 'intake_flow', title: 'Daily Document Intake & Extraction Flow', colSpan: 7, minColSpan: 4, maxColSpan: 7, height: 350, minHeight: 280, maxHeight: 600 },
            { id: 'three_way_detail', title: '3-Way Matching', colSpan: 4, minColSpan: 4, maxColSpan: 7, height: 350, minHeight: 280, maxHeight: 600 },
            { id: 'workflow_pending', title: 'Workflow', colSpan: 4, minColSpan: 4, maxColSpan: 7, height: 350, minHeight: 280, maxHeight: 600 },
            { id: 'bookmarks', title: 'Bookmark Documents', colSpan: 4, minColSpan: 4, maxColSpan: 7, height: 350, minHeight: 280, maxHeight: 600 },
            { id: 'cabinet_list', title: 'Cabinet List', colSpan: 12, minColSpan: 7, maxColSpan: 12, height: 420, minHeight: 360, maxHeight: 450 },
            { id: 'pending_activities', title: 'My Pending Activities', colSpan: 6, minColSpan: 4, maxColSpan: 7, height: 360, minHeight: 280, maxHeight: 600 },
            { id: 'approved_docs', title: 'Approved Documents', colSpan: 6, minColSpan: 4, maxColSpan: 7, height: 360, minHeight: 280, maxHeight: 600 }
        ];
        try {
            const raw = localStorage.getItem('scanify_dashboard_custom_layout');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    const existingMap = new Map(parsed.map(w => [w.id, w]));
                    const merged = [];
                    parsed.forEach(p => {
                        const def = defaults.find(d => d.id === p.id);
                        if (def) {
                            const isKpi = ['total_docs', 'three_way_match', 'trash_docs', 'processing_docs', 'storage_used'].includes(def.id);
                            const parsedColSpan = Number(p.colSpan) || def.colSpan;
                            const safeColSpan = isKpi
                                ? 1
                                : Math.max(def.minColSpan, Math.min(def.maxColSpan || 12, parsedColSpan));
                            const parsedHeight = Number(p.height);
                            // Enforce strict height limit: KPI cards between [140, 180]; other widgets clamped within [def.minHeight, def.maxHeight]
                            const safeHeight = isKpi
                                ? Math.max(140, Math.min(180, parsedHeight || 160))
                                : Math.max(def.minHeight, Math.min(def.maxHeight || 600, parsedHeight || def.height));
                            const parsedWidth = isKpi && p.width ? Number(p.width) : null;
                            const safeWidth = parsedWidth ? Math.max(160, Math.min(260, parsedWidth)) : null;
                            merged.push({
                                ...def,
                                ...p,
                                colSpan: safeColSpan,
                                minColSpan: def.minColSpan,
                                maxColSpan: def.maxColSpan,
                                width: safeWidth,
                                minWidth: isKpi ? 160 : undefined,
                                maxWidth: isKpi ? 260 : undefined,
                                height: safeHeight,
                                minHeight: isKpi ? 140 : def.minHeight,
                                maxHeight: isKpi ? 180 : def.maxHeight
                            });
                        }
                    });
                    return merged;
                }
            }
        } catch (_) {}
        return defaults;
    });

    // ----------------------------------------------------------------
    // Load user-scoped layouts once the authenticated user is known.
    // The useState lazy initializers above run before `user` is set,
    // so they may read the wrong (generic) keys. This effect fires
    // whenever the user changes and applies the correct per-user layout.
    // ----------------------------------------------------------------
    useEffect(() => {
        if (!user?.email) return;
        const email = user.email;

        // Helper to safely parse localStorage JSON
        const tryGet = (key) => {
            try {
                const raw = localStorage.getItem(getUserScopedKey(key, email));
                if (raw) return JSON.parse(raw);
            } catch (_) {}
            return null;
        };

        const hasAny = Boolean(
            localStorage.getItem(getUserScopedKey('scanify_dashboard_custom_layout', email)) ||
            localStorage.getItem(getUserScopedKey('scanify_cabinet_cards_layout', email)) ||
            localStorage.getItem(getUserScopedKey('scanify_cabinet_std_layout', email))
        );
        setHasCustomLayout(hasAny);

        const savedLayout = tryGet('scanify_dashboard_custom_layout');
        if (Array.isArray(savedLayout) && savedLayout.length > 0) {
            setWidgetLayout(savedLayout);
        }

        const savedCabCards = tryGet('scanify_cabinet_cards_layout');
        if (Array.isArray(savedCabCards) && savedCabCards.length > 0) {
            setCabinetCardsLayout(savedCabCards);
        }

        const savedCabStd = tryGet('scanify_cabinet_std_layout');
        if (Array.isArray(savedCabStd) && savedCabStd.length > 0) {
            setCabinetStdLayout(savedCabStd);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.email]);

    // Step-by-Step Undo History: records snapshots before every move or resize
    const [undoHistory, setUndoHistory] = useState([]);

    const pushUndoSnapshot = useCallback(() => {
        setUndoHistory(prev => [
            ...prev.slice(-30),
            {
                widgets: JSON.parse(JSON.stringify(widgetLayout)),
                cabinetCards: JSON.parse(JSON.stringify(cabinetCardsLayout)),
                cabinetStd: JSON.parse(JSON.stringify(cabinetStdLayout))
            }
        ]);
    }, [widgetLayout, cabinetCardsLayout, cabinetStdLayout]);

    const handleUndoStep = useCallback(() => {
        setUndoHistory(prev => {
            if (prev.length === 0) return prev;
            const historyCopy = [...prev];
            const lastSnapshot = historyCopy.pop();
            if (lastSnapshot) {
                if (lastSnapshot.widgets) {
                    setWidgetLayout(JSON.parse(JSON.stringify(lastSnapshot.widgets)));
                }
                if (lastSnapshot.cabinetCards) {
                    setCabinetCardsLayout(JSON.parse(JSON.stringify(lastSnapshot.cabinetCards)));
                }
                if (lastSnapshot.cabinetStd) {
                    setCabinetStdLayout(JSON.parse(JSON.stringify(lastSnapshot.cabinetStd)));
                }
            }
            return historyCopy;
        });
    }, []);

    const cabinetStdKpiWidgets = useMemo(() => {
        return cabinetStdLayout.filter(w => CABINET_STD_KPI_IDS.includes(w.id));
    }, [cabinetStdLayout, CABINET_STD_KPI_IDS]);

    const cabinetStdMainWidgets = useMemo(() => {
        return cabinetStdLayout.filter(w => CABINET_STD_MAIN_IDS.includes(w.id));
    }, [cabinetStdLayout, CABINET_STD_MAIN_IDS]);

    const kpiWidgets = useMemo(() => {
        const kpiIds = ['total_docs', 'three_way_match', 'trash_docs', 'processing_docs', 'storage_used'];
        return widgetLayout.filter(w => kpiIds.includes(w.id));
    }, [widgetLayout]);

    const mainWidgets = useMemo(() => {
        const kpiIds = ['total_docs', 'three_way_match', 'trash_docs', 'processing_docs', 'storage_used'];
        return widgetLayout.filter(w => !kpiIds.includes(w.id));
    }, [widgetLayout]);

    // Card deletion & restoration for Main and Cabinet dashboards
    const [isAddCardOpen, setIsAddCardOpen] = useState(false);
    const [isCabAddCardOpen, setIsCabAddCardOpen] = useState(false);
    const addCardDropdownRef = useRef(null);
    const cabAddCardDropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (addCardDropdownRef.current && !addCardDropdownRef.current.contains(e.target)) {
                setIsAddCardOpen(false);
            }
            if (cabAddCardDropdownRef.current && !cabAddCardDropdownRef.current.contains(e.target)) {
                setIsCabAddCardOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleDeleteWidget = useCallback((widgetId) => {
        pushUndoSnapshot();
        setWidgetLayout(prev => prev.filter(w => w.id !== widgetId));
    }, [pushUndoSnapshot]);

    const handleRestoreWidget = useCallback((widgetDef) => {
        pushUndoSnapshot();
        setWidgetLayout(prev => {
            if (prev.some(w => w.id === widgetDef.id)) return prev;
            const isKpi = KPI_WIDGET_IDS.includes(widgetDef.id);
            if (isKpi) {
                let lastKpiIndex = -1;
                for (let i = 0; i < prev.length; i++) {
                    if (KPI_WIDGET_IDS.includes(prev[i].id)) lastKpiIndex = i;
                }
                const updated = [...prev];
                if (lastKpiIndex >= 0) {
                    updated.splice(lastKpiIndex + 1, 0, widgetDef);
                } else {
                    updated.unshift(widgetDef);
                }
                return updated;
            } else {
                return [...prev, widgetDef];
            }
        });
        setTimeout(() => {
            const el = document.querySelector(`[data-widget-id="${widgetDef.id}"]`);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.classList.add('ring-4', 'ring-blue-500/70');
                setTimeout(() => el.classList.remove('ring-4', 'ring-blue-500/70'), 1500);
            }
        }, 80);
    }, [KPI_WIDGET_IDS, pushUndoSnapshot]);

    const handleDeleteCabinetCard = useCallback((cardId) => {
        pushUndoSnapshot();
        setCabinetCardsLayout(prev => prev.filter(w => w.id !== cardId));
    }, [pushUndoSnapshot]);

    const handleRestoreCabinetCard = useCallback((cardDef) => {
        pushUndoSnapshot();
        setCabinetCardsLayout(prev => {
            if (prev.some(w => w.id === cardDef.id)) return prev;
            return [...prev, cardDef];
        });
        setTimeout(() => {
            const el = document.querySelector(`[data-widget-id="${cardDef.id}"]`);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.classList.add('ring-4', 'ring-blue-500/70');
                setTimeout(() => el.classList.remove('ring-4', 'ring-blue-500/70'), 1500);
            }
        }, 80);
    }, [pushUndoSnapshot]);

    const handleDeleteCabinetStdWidget = useCallback((widgetId) => {
        pushUndoSnapshot();
        setCabinetStdLayout(prev => prev.filter(w => w.id !== widgetId));
    }, [pushUndoSnapshot]);

    const handleRestoreCabinetStdWidget = useCallback((widgetDef) => {
        pushUndoSnapshot();
        setCabinetStdLayout(prev => {
            if (prev.some(w => w.id === widgetDef.id)) return prev;
            const isKpi = CABINET_STD_KPI_IDS.includes(widgetDef.id);
            if (isKpi) {
                let lastKpiIndex = -1;
                for (let i = 0; i < prev.length; i++) {
                    if (CABINET_STD_KPI_IDS.includes(prev[i].id)) lastKpiIndex = i;
                }
                const updated = [...prev];
                if (lastKpiIndex >= 0) {
                    updated.splice(lastKpiIndex + 1, 0, widgetDef);
                } else {
                    updated.unshift(widgetDef);
                }
                return updated;
            } else {
                return [...prev, widgetDef];
            }
        });
        setTimeout(() => {
            const el = document.querySelector(`[data-widget-id="${widgetDef.id}"]`);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.classList.add('ring-4', 'ring-blue-500/70');
                setTimeout(() => el.classList.remove('ring-4', 'ring-blue-500/70'), 1500);
            }
        }, 80);
    }, [CABINET_STD_KPI_IDS, pushUndoSnapshot]);

    const deletedWidgets = useMemo(() => {
        return DEFAULT_WIDGET_LAYOUT.filter(d => !widgetLayout.some(w => w.id === d.id));
    }, [DEFAULT_WIDGET_LAYOUT, widgetLayout]);

    const deletedCabinetCards = useMemo(() => {
        return DEFAULT_CABINET_CARDS_LAYOUT.filter(d => !cabinetCardsLayout.some(w => w.id === d.id));
    }, [DEFAULT_CABINET_CARDS_LAYOUT, cabinetCardsLayout]);

    const deletedCabinetStdWidgets = useMemo(() => {
        return DEFAULT_CABINET_STD_LAYOUT.filter(d => !cabinetStdLayout.some(w => w.id === d.id));
    }, [DEFAULT_CABINET_STD_LAYOUT, cabinetStdLayout]);

    const [draggedWidgetId, setDraggedWidgetId] = useState(null);
    const draggedWidgetRef = useRef(null);
    const [dragOverWidgetId, setDragOverWidgetId] = useState(null);
    const [dragOverPosition, setDragOverPosition] = useState('after');
    const [emptyDropTarget, setEmptyDropTarget] = useState(null);
    const touchDragRef = useRef(null);

    const [resizingWidget, setResizingWidget] = useState(null);
    const resizingRef = useRef(null);


    const handleWidgetDragStart = (e, widgetId) => {
        if (!isWidgetEditMode) return;
        draggedWidgetRef.current = widgetId;
        e.dataTransfer.setData('text/plain', widgetId);
        e.dataTransfer.effectAllowed = 'move';
        setDraggedWidgetId(widgetId);
        setEmptyDropTarget(null);
    };

    const handleWidgetDragOver = (e, widgetId) => {
        if (!isWidgetEditMode) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        setEmptyDropTarget(null);
        const sourceId = draggedWidgetRef.current || draggedWidgetId;
        if (sourceId && sourceId !== widgetId) {
            let pos = 'after';
            const targetEl = e.currentTarget || document.querySelector(`[data-widget-id="${widgetId}"]`);
            if (targetEl && e.clientX != null) {
                const rect = targetEl.getBoundingClientRect();
                if (e.clientX < rect.left + rect.width * 0.5) {
                    pos = 'before';
                }
            }
            const isSourceCabExtraction = sourceId?.startsWith('cab_') && !sourceId?.startsWith('cab_std_');
            const isTargetCabExtraction = widgetId?.startsWith('cab_') && !widgetId?.startsWith('cab_std_');
            let isValid = false;
            if (isSourceCabExtraction && isTargetCabExtraction) {
                isValid = true;
            } else if (CABINET_STD_KPI_IDS.includes(sourceId) && CABINET_STD_KPI_IDS.includes(widgetId)) {
                isValid = true;
            } else if (CABINET_STD_MAIN_IDS.includes(sourceId) && CABINET_STD_MAIN_IDS.includes(widgetId)) {
                isValid = true;
            } else if (!isSourceCabExtraction && !sourceId?.startsWith('cab_std_') && !widgetId?.startsWith('cab_')) {
                const isSourceKpi = KPI_WIDGET_IDS.includes(sourceId);
                const isTargetKpi = KPI_WIDGET_IDS.includes(widgetId);
                if (isSourceKpi === isTargetKpi) {
                    isValid = true;
                }
            }
            if (isValid) {
                if (dragOverWidgetId !== widgetId) setDragOverWidgetId(widgetId);
                if (dragOverPosition !== pos) setDragOverPosition(pos);
            }
        }
    };

    // Reorder Card: Finalize position on drop cleanly and reliably
    // Supports:
    // 1. Direct card drop: inserts before or after depending on which half of the card was hovered
    // 2. Empty/allocated grid space drop: places card into the open space next to a card or at row/dashboard end
    const handleWidgetDrop = (e, targetWidgetId, forcePosition = null) => {
        if (!isWidgetEditMode) return;
        if (e) {
            if (e.preventDefault) e.preventDefault();
            if (e.stopPropagation) e.stopPropagation();
        }
        const sourceId = draggedWidgetRef.current || (e && e.dataTransfer && e.dataTransfer.getData('text/plain')) || draggedWidgetId;
        draggedWidgetRef.current = null;
        if (!sourceId) {
            setDraggedWidgetId(null);
            setDragOverWidgetId(null);
            setDragOverPosition('after');
            return;
        }

        const isSourceCabExtraction = sourceId?.startsWith('cab_') && !sourceId?.startsWith('cab_std_');
        const isSourceKpi = KPI_WIDGET_IDS.includes(sourceId);
        const isSourceCabStdKpi = CABINET_STD_KPI_IDS.includes(sourceId);
        const isSourceCabStdMain = CABINET_STD_MAIN_IDS.includes(sourceId);

        // Determine if dropped before or after target card
        let placeAfter = forcePosition === 'after' || (forcePosition == null && dragOverPosition === 'after');
        if (forcePosition == null && targetWidgetId && e && e.clientX != null) {
            const targetEl = document.querySelector(`[data-widget-id="${targetWidgetId}"]`);
            if (targetEl) {
                const rect = targetEl.getBoundingClientRect();
                placeAfter = e.clientX >= rect.left + rect.width * 0.5;
            }
        }

        if (sourceId && targetWidgetId && sourceId !== targetWidgetId) {
            const isTargetCabExtraction = targetWidgetId?.startsWith('cab_') && !targetWidgetId?.startsWith('cab_std_');
            if (isSourceCabExtraction && isTargetCabExtraction) {
                pushUndoSnapshot();
                setCabinetCardsLayout(prev => {
                    const sourceIndex = prev.findIndex(w => w.id === sourceId);
                    if (sourceIndex < 0) return prev;
                    const updated = [...prev];
                    const [movedItem] = updated.splice(sourceIndex, 1);
                    const targetIndex = updated.findIndex(w => w.id === targetWidgetId);
                    if (targetIndex < 0) return prev;
                    const finalIndex = placeAfter ? targetIndex + 1 : targetIndex;
                    updated.splice(finalIndex, 0, movedItem);
                    return updated;
                });
            } else if (
                (isSourceCabStdKpi && CABINET_STD_KPI_IDS.includes(targetWidgetId)) ||
                (isSourceCabStdMain && CABINET_STD_MAIN_IDS.includes(targetWidgetId))
            ) {
                pushUndoSnapshot();
                setCabinetStdLayout(prev => {
                    const sourceIndex = prev.findIndex(w => w.id === sourceId);
                    if (sourceIndex < 0) return prev;
                    const updated = [...prev];
                    const [movedItem] = updated.splice(sourceIndex, 1);
                    const targetIndex = updated.findIndex(w => w.id === targetWidgetId);
                    if (targetIndex < 0) return prev;
                    const finalIndex = placeAfter ? targetIndex + 1 : targetIndex;
                    updated.splice(finalIndex, 0, movedItem);
                    return updated;
                });
            } else if (!isSourceCabExtraction && !sourceId?.startsWith('cab_std_') && !targetWidgetId?.startsWith('cab_')) {
                const isTargetKpi = KPI_WIDGET_IDS.includes(targetWidgetId);
                if (isSourceKpi === isTargetKpi) {
                    pushUndoSnapshot();
                    setWidgetLayout(prev => {
                        const sourceIndex = prev.findIndex(w => w.id === sourceId);
                        if (sourceIndex < 0) return prev;
                        const updated = [...prev];
                        const [movedItem] = updated.splice(sourceIndex, 1);
                        const targetIndex = updated.findIndex(w => w.id === targetWidgetId);
                        if (targetIndex < 0) return prev;
                        const finalIndex = placeAfter ? targetIndex + 1 : targetIndex;
                        updated.splice(finalIndex, 0, movedItem);
                        return updated;
                    });
                }
            }
        } else if (sourceId && !targetWidgetId && e && e.clientX != null) {
            // Drop onto empty / allocated space in any dashboard container!
            handleAnyEmptySpaceDrop(e, sourceId);
        }
        setDraggedWidgetId(null);
        setDragOverWidgetId(null);
        setDragOverPosition('after');
        setEmptyDropTarget(null);
    };

    // Empty space drop for Main Dashboard KPI cards row
    const handleKpiRowEmptySpaceDrop = (e, sourceId) => {
        if (!KPI_WIDGET_IDS.includes(sourceId)) return;
        const kpiCards = KPI_WIDGET_IDS
            .filter(id => id !== sourceId)
            .map(id => {
                const el = document.querySelector(`[data-widget-id="${id}"]`);
                return el ? { id, rect: el.getBoundingClientRect() } : null;
            })
            .filter(Boolean);

        if (kpiCards.length === 0) return;
        kpiCards.sort((a, b) => a.rect.left - b.rect.left);
        const mouseX = e?.clientX ?? (window.innerWidth / 2);
        const leftmost = kpiCards[0];
        const rightmost = kpiCards[kpiCards.length - 1];

        let targetId = rightmost.id;
        let placeAfter = true;

        if (mouseX <= leftmost.rect.left + 20) {
            targetId = leftmost.id;
            placeAfter = false;
        } else if (mouseX >= rightmost.rect.right - 20) {
            targetId = rightmost.id;
            placeAfter = true;
        } else {
            for (let i = 0; i < kpiCards.length - 1; i++) {
                if (mouseX >= kpiCards[i].rect.left && mouseX <= kpiCards[i + 1].rect.right) {
                    const mid = (kpiCards[i].rect.right + kpiCards[i + 1].rect.left) / 2;
                    targetId = mouseX < mid ? kpiCards[i].id : kpiCards[i + 1].id;
                    placeAfter = mouseX < mid;
                    break;
                }
            }
        }

        pushUndoSnapshot();
        setWidgetLayout(prev => {
            const sourceIndex = prev.findIndex(w => w.id === sourceId);
            if (sourceIndex < 0) return prev;
            const updated = [...prev];
            const [movedItem] = updated.splice(sourceIndex, 1);
            const targetIndex = updated.findIndex(w => w.id === targetId);
            if (targetIndex < 0) return prev;
            const finalIndex = placeAfter ? targetIndex + 1 : targetIndex;
            updated.splice(finalIndex, 0, movedItem);
            return updated;
        });
    };

    // Empty space drop for Cabinet Extraction cards row
    const handleCabinetCardsEmptySpaceDrop = (e, sourceId) => {
        const isSourceCabExtraction = sourceId?.startsWith('cab_') && !sourceId?.startsWith('cab_std_');
        if (!isSourceCabExtraction) return;

        const cards = cabinetCardsLayout
            .filter(w => w.id !== sourceId)
            .map(w => {
                const el = document.querySelector(`[data-widget-id="${w.id}"]`);
                return el ? { id: w.id, rect: el.getBoundingClientRect() } : null;
            })
            .filter(Boolean);

        if (cards.length === 0) return;
        cards.sort((a, b) => a.rect.left - b.rect.left);
        const mouseX = e?.clientX ?? (window.innerWidth / 2);
        const leftmost = cards[0];
        const rightmost = cards[cards.length - 1];

        let targetId = rightmost.id;
        let placeAfter = true;

        if (mouseX <= leftmost.rect.left + 20) {
            targetId = leftmost.id;
            placeAfter = false;
        } else if (mouseX >= rightmost.rect.right - 20) {
            targetId = rightmost.id;
            placeAfter = true;
        } else {
            for (let i = 0; i < cards.length - 1; i++) {
                if (mouseX >= cards[i].rect.left && mouseX <= cards[i + 1].rect.right) {
                    const mid = (cards[i].rect.right + cards[i + 1].rect.left) / 2;
                    targetId = mouseX < mid ? cards[i].id : cards[i + 1].id;
                    placeAfter = mouseX < mid;
                    break;
                }
            }
        }

        pushUndoSnapshot();
        setCabinetCardsLayout(prev => {
            const sourceIndex = prev.findIndex(w => w.id === sourceId);
            if (sourceIndex < 0) return prev;
            const updated = [...prev];
            const [movedItem] = updated.splice(sourceIndex, 1);
            const targetIndex = updated.findIndex(w => w.id === targetId);
            if (targetIndex < 0) return prev;
            const finalIndex = placeAfter ? targetIndex + 1 : targetIndex;
            updated.splice(finalIndex, 0, movedItem);
            return updated;
        });
    };

    // Empty space drop for Cabinet Standard KPI cards row
    const handleCabinetStdKpiEmptySpaceDrop = (e, sourceId) => {
        if (!CABINET_STD_KPI_IDS.includes(sourceId)) return;
        const cards = cabinetStdLayout
            .filter(w => CABINET_STD_KPI_IDS.includes(w.id) && w.id !== sourceId)
            .map(w => {
                const el = document.querySelector(`[data-widget-id="${w.id}"]`);
                return el ? { id: w.id, rect: el.getBoundingClientRect() } : null;
            })
            .filter(Boolean);

        if (cards.length === 0) return;
        cards.sort((a, b) => a.rect.left - b.rect.left);
        const mouseX = e?.clientX ?? (window.innerWidth / 2);
        const leftmost = cards[0];
        const rightmost = cards[cards.length - 1];

        let targetId = rightmost.id;
        let placeAfter = true;

        if (mouseX <= leftmost.rect.left + 20) {
            targetId = leftmost.id;
            placeAfter = false;
        } else if (mouseX >= rightmost.rect.right - 20) {
            targetId = rightmost.id;
            placeAfter = true;
        } else {
            for (let i = 0; i < cards.length - 1; i++) {
                if (mouseX >= cards[i].rect.left && mouseX <= cards[i + 1].rect.right) {
                    const mid = (cards[i].rect.right + cards[i + 1].rect.left) / 2;
                    targetId = mouseX < mid ? cards[i].id : cards[i + 1].id;
                    placeAfter = mouseX < mid;
                    break;
                }
            }
        }

        pushUndoSnapshot();
        setCabinetStdLayout(prev => {
            const sourceIndex = prev.findIndex(w => w.id === sourceId);
            if (sourceIndex < 0) return prev;
            const updated = [...prev];
            const [movedItem] = updated.splice(sourceIndex, 1);
            const targetIndex = updated.findIndex(w => w.id === targetId);
            if (targetIndex < 0) return prev;
            const finalIndex = placeAfter ? targetIndex + 1 : targetIndex;
            updated.splice(finalIndex, 0, movedItem);
            return updated;
        });
    };

    // Empty space drop for Cabinet Standard Main widgets
    const handleCabinetStdMainEmptySpaceDrop = (e, sourceId) => {
        if (!CABINET_STD_MAIN_IDS.includes(sourceId)) return;
        const otherWidgets = cabinetStdLayout
            .filter(w => CABINET_STD_MAIN_IDS.includes(w.id) && w.id !== sourceId)
            .map(w => {
                const el = document.querySelector(`[data-widget-id="${w.id}"]`);
                return el ? { id: w.id, rect: el.getBoundingClientRect(), colSpan: w.colSpan || 4, height: w.height || 380 } : null;
            })
            .filter(Boolean);

        if (otherWidgets.length === 0) return;

        const mouseX = e?.clientX ?? (window.innerWidth / 2);
        const mouseY = e?.clientY ?? (window.innerHeight / 2);

        // Group into visual rows based on top coordinate
        const sorted = [...otherWidgets].sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
        const rows = [];
        sorted.forEach(item => {
            const matchingRow = rows.find(r => Math.abs(r.top - item.rect.top) < 35);
            if (matchingRow) {
                matchingRow.items.push(item);
                matchingRow.top = Math.min(matchingRow.top, item.rect.top);
                matchingRow.bottom = Math.max(matchingRow.bottom, item.rect.bottom);
            } else {
                rows.push({
                    top: item.rect.top,
                    bottom: item.rect.bottom,
                    items: [item]
                });
            }
        });

        rows.forEach(r => {
            r.items.sort((a, b) => a.rect.left - b.rect.left);
        });

        const firstRow = rows[0];
        const lastRow = rows[rows.length - 1];

        let targetWidgetId = null;
        let placeAfter = true;

        if (mouseY < firstRow.top - 15) {
            targetWidgetId = firstRow.items[0].id;
            placeAfter = false;
        } else if (mouseY > lastRow.bottom + 15) {
            targetWidgetId = lastRow.items[lastRow.items.length - 1].id;
            placeAfter = true;
        } else {
            let targetRow = rows.find(r => mouseY >= r.top - 25 && mouseY <= r.bottom + 25);
            if (!targetRow) {
                let minDist = Infinity;
                rows.forEach(r => {
                    const midY = (r.top + r.bottom) / 2;
                    const d = Math.abs(mouseY - midY);
                    if (d < minDist) {
                        minDist = d;
                        targetRow = r;
                    }
                });
            }

            if (targetRow) {
                const leftmost = targetRow.items[0];
                const rightmost = targetRow.items[targetRow.items.length - 1];

                if (mouseX >= rightmost.rect.right - 20) {
                    targetWidgetId = rightmost.id;
                    placeAfter = true;
                } else if (mouseX <= leftmost.rect.left + 20) {
                    targetWidgetId = leftmost.id;
                    placeAfter = false;
                } else {
                    for (let i = 0; i < targetRow.items.length - 1; i++) {
                        const cA = targetRow.items[i];
                        const cB = targetRow.items[i + 1];
                        if (mouseX >= cA.rect.left && mouseX <= cB.rect.right) {
                            const midX = (cA.rect.right + cB.rect.left) / 2;
                            if (mouseX < midX) {
                                targetWidgetId = cA.id;
                                placeAfter = true;
                            } else {
                                targetWidgetId = cB.id;
                                placeAfter = false;
                            }
                            break;
                        }
                    }
                    if (!targetWidgetId) {
                        targetWidgetId = rightmost.id;
                        placeAfter = true;
                    }
                }
            }
        }

        if (!targetWidgetId) return;

        pushUndoSnapshot();
        setCabinetStdLayout(prev => {
            const sourceIndex = prev.findIndex(w => w.id === sourceId);
            if (sourceIndex < 0) return prev;
            const updated = [...prev];
            const [movedItem] = updated.splice(sourceIndex, 1);
            const targetIndex = updated.findIndex(w => w.id === targetWidgetId);
            if (targetIndex < 0) return prev;
            const finalIndex = placeAfter ? targetIndex + 1 : targetIndex;
            updated.splice(finalIndex, 0, movedItem);
            return updated;
        });
    };

    // Intelligent empty / allocated grid space drop placement for Main Dashboard:
    // Enables placing cards into the open space next to another card (e.g. empty space next to Approved Documents)
    const handleMainGridEmptySpaceDrop = (e, sourceId) => {
        const mainWidgetIds = widgetLayout.filter(w => !KPI_WIDGET_IDS.includes(w.id)).map(w => w.id);
        if (!mainWidgetIds.includes(sourceId)) return;

        const otherWidgets = mainWidgetIds
            .filter(id => id !== sourceId)
            .map(id => {
                const el = document.querySelector(`[data-widget-id="${id}"]`);
                const widgetDef = widgetLayout.find(w => w.id === id);
                return el ? { id, rect: el.getBoundingClientRect(), colSpan: widgetDef?.colSpan || 4, height: widgetDef?.height || 400 } : null;
            })
            .filter(Boolean);

        if (otherWidgets.length === 0) return;

        const mouseX = e?.clientX ?? (window.innerWidth / 2);
        const mouseY = e?.clientY ?? (window.innerHeight / 2);

        // Group into visual rows based on top coordinate
        const sorted = [...otherWidgets].sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
        const rows = [];
        sorted.forEach(item => {
            const matchingRow = rows.find(r => Math.abs(r.top - item.rect.top) < 35);
            if (matchingRow) {
                matchingRow.items.push(item);
                matchingRow.top = Math.min(matchingRow.top, item.rect.top);
                matchingRow.bottom = Math.max(matchingRow.bottom, item.rect.bottom);
            } else {
                rows.push({
                    top: item.rect.top,
                    bottom: item.rect.bottom,
                    items: [item]
                });
            }
        });

        rows.forEach(r => {
            r.items.sort((a, b) => a.rect.left - b.rect.left);
            r.left = r.items[0].rect.left;
            r.right = r.items[r.items.length - 1].rect.right;
            r.usedColSpan = r.items.reduce((acc, it) => acc + (it.colSpan || 4), 0);
            r.remainingColSpan = Math.max(0, 12 - r.usedColSpan);
        });

        let targetWidgetId = null;
        let placeAfter = true;
        let fittedColSpan = null;

        const sourceWidgetDef = widgetLayout.find(w => w.id === sourceId);
        const originalColSpan = sourceWidgetDef?.colSpan || 6;
        const minColSpan = sourceWidgetDef?.minColSpan || 4;

        const firstRow = rows[0];
        const lastRow = rows[rows.length - 1];

        if (mouseY < firstRow.top - 15) {
            targetWidgetId = firstRow.items[0].id;
            placeAfter = false;
        } else if (mouseY > lastRow.bottom + 15) {
            targetWidgetId = lastRow.items[lastRow.items.length - 1].id;
            placeAfter = true;
        } else {
            let targetRow = rows.find(r => mouseY >= r.top - 25 && mouseY <= r.bottom + 25);
            if (!targetRow) {
                let minDist = Infinity;
                rows.forEach(r => {
                    const midY = (r.top + r.bottom) / 2;
                    const d = Math.abs(mouseY - midY);
                    if (d < minDist) {
                        minDist = d;
                        targetRow = r;
                    }
                });
            }

            if (targetRow) {
                const leftmost = targetRow.items[0];
                const rightmost = targetRow.items[targetRow.items.length - 1];

                if (mouseX >= rightmost.rect.right - 20) {
                    targetWidgetId = rightmost.id;
                    placeAfter = true;
                    if (targetRow.remainingColSpan >= minColSpan) {
                        fittedColSpan = Math.min(originalColSpan, targetRow.remainingColSpan);
                    } else if (targetRow.remainingColSpan >= 3) {
                        fittedColSpan = targetRow.remainingColSpan;
                    }
                } else if (mouseX <= leftmost.rect.left + 20) {
                    targetWidgetId = leftmost.id;
                    placeAfter = false;
                } else {
                    for (let i = 0; i < targetRow.items.length - 1; i++) {
                        const cA = targetRow.items[i];
                        const cB = targetRow.items[i + 1];
                        if (mouseX >= cA.rect.left && mouseX <= cB.rect.right) {
                            const midX = (cA.rect.right + cB.rect.left) / 2;
                            if (mouseX < midX) {
                                targetWidgetId = cA.id;
                                placeAfter = true;
                            } else {
                                targetWidgetId = cB.id;
                                placeAfter = false;
                            }
                            break;
                        }
                    }
                    if (!targetWidgetId) {
                        targetWidgetId = rightmost.id;
                        placeAfter = true;
                    }
                }
            }
        }

        if (!targetWidgetId) {
            targetWidgetId = otherWidgets[otherWidgets.length - 1].id;
            placeAfter = true;
        }

        pushUndoSnapshot();

        setWidgetLayout(prev => {
            const sourceIndex = prev.findIndex(w => w.id === sourceId);
            if (sourceIndex < 0) return prev;
            const updated = [...prev];
            const [movedItem] = updated.splice(sourceIndex, 1);

            if (fittedColSpan != null && fittedColSpan >= (movedItem.minColSpan || 3)) {
                movedItem.colSpan = fittedColSpan;
            }

            const targetIndex = updated.findIndex(w => w.id === targetWidgetId);
            if (targetIndex < 0) {
                updated.push(movedItem);
                return updated;
            }
            const insertIndex = placeAfter ? targetIndex + 1 : targetIndex;
            updated.splice(insertIndex, 0, movedItem);
            return updated;
        });
    };

    // Unified drop router for dropping onto empty space in any section
    const handleAnyEmptySpaceDrop = (e, sourceId) => {
        if (!sourceId) return;
        if (KPI_WIDGET_IDS.includes(sourceId)) {
            handleKpiRowEmptySpaceDrop(e, sourceId);
        } else if (CABINET_STD_KPI_IDS.includes(sourceId)) {
            handleCabinetStdKpiEmptySpaceDrop(e, sourceId);
        } else if (CABINET_STD_MAIN_IDS.includes(sourceId)) {
            handleCabinetStdMainEmptySpaceDrop(e, sourceId);
        } else if (sourceId.startsWith('cab_') && !sourceId.startsWith('cab_std_')) {
            handleCabinetCardsEmptySpaceDrop(e, sourceId);
        } else {
            handleMainGridEmptySpaceDrop(e, sourceId);
        }
    };

    // Real-time calculation of active empty drop slot to show visual feedback during drag
    const updateEmptyDropPreview = (e) => {
        if (!isWidgetEditMode) return;
        const sourceId = draggedWidgetRef.current || draggedWidgetId;
        if (!sourceId) return;

        const targetEl = e.target.closest('[data-widget-id]');
        if (targetEl) {
            const targetId = targetEl.getAttribute('data-widget-id');
            if (targetId && targetId !== sourceId) {
                setEmptyDropTarget(null);
                return;
            }
        }

        const mouseX = e.clientX;
        const mouseY = e.clientY;

        const isSourceKpi = KPI_WIDGET_IDS.includes(sourceId);
        const isSourceCabStdKpi = CABINET_STD_KPI_IDS.includes(sourceId);
        const isSourceCabStdMain = CABINET_STD_MAIN_IDS.includes(sourceId);
        const isSourceCabExtraction = sourceId?.startsWith('cab_') && !sourceId?.startsWith('cab_std_');

        if (isSourceKpi) {
            setEmptyDropTarget({ type: 'kpi', sourceId });
            setDragOverWidgetId(null);
            return;
        }
        if (isSourceCabStdKpi) {
            setEmptyDropTarget({ type: 'cab_std_kpi', sourceId });
            setDragOverWidgetId(null);
            return;
        }
        if (isSourceCabExtraction) {
            setEmptyDropTarget({ type: 'cab_cards', sourceId });
            setDragOverWidgetId(null);
            return;
        }
        if (isSourceCabStdMain) {
            setEmptyDropTarget({ type: 'cab_std_main', sourceId });
            setDragOverWidgetId(null);
            return;
        }

        // Main Dashboard 12-column grid widget
        const mainWidgetIds = widgetLayout.filter(w => !KPI_WIDGET_IDS.includes(w.id)).map(w => w.id);
        if (!mainWidgetIds.includes(sourceId)) return;

        const otherWidgets = mainWidgetIds
            .filter(id => id !== sourceId)
            .map(id => {
                const el = document.querySelector(`[data-widget-id="${id}"]`);
                const widgetDef = widgetLayout.find(w => w.id === id);
                return el ? { id, rect: el.getBoundingClientRect(), colSpan: widgetDef?.colSpan || 4, height: widgetDef?.height || 400 } : null;
            })
            .filter(Boolean);

        if (otherWidgets.length === 0) return;

        const sorted = [...otherWidgets].sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
        const rows = [];
        sorted.forEach(item => {
            const matchingRow = rows.find(r => Math.abs(r.top - item.rect.top) < 35);
            if (matchingRow) {
                matchingRow.items.push(item);
                matchingRow.top = Math.min(matchingRow.top, item.rect.top);
                matchingRow.bottom = Math.max(matchingRow.bottom, item.rect.bottom);
            } else {
                rows.push({
                    top: item.rect.top,
                    bottom: item.rect.bottom,
                    items: [item]
                });
            }
        });

        rows.forEach(r => {
            r.items.sort((a, b) => a.rect.left - b.rect.left);
            r.left = r.items[0].rect.left;
            r.right = r.items[r.items.length - 1].rect.right;
            r.usedColSpan = r.items.reduce((acc, it) => acc + (it.colSpan || 4), 0);
            r.remainingColSpan = Math.max(0, 12 - r.usedColSpan);
        });

        const sourceDef = widgetLayout.find(w => w.id === sourceId);
        const originalColSpan = sourceDef?.colSpan || 6;
        const minColSpan = sourceDef?.minColSpan || 4;

        const lastRow = rows[rows.length - 1];
        if (mouseY > lastRow.bottom + 20) {
            setEmptyDropTarget({
                type: 'main',
                targetId: lastRow.items[lastRow.items.length - 1].id,
                position: 'bottom',
                colSpan: originalColSpan,
                height: sourceDef?.height || 380
            });
            setDragOverWidgetId(null);
            return;
        }

        const firstRow = rows[0];
        if (mouseY < firstRow.top - 20) {
            setEmptyDropTarget({
                type: 'main',
                targetId: firstRow.items[0].id,
                position: 'before',
                colSpan: originalColSpan,
                height: sourceDef?.height || 380
            });
            setDragOverWidgetId(null);
            return;
        }

        let targetRow = rows.find(r => mouseY >= r.top - 25 && mouseY <= r.bottom + 25);
        if (!targetRow) {
            let minDist = Infinity;
            rows.forEach(r => {
                const midY = (r.top + r.bottom) / 2;
                const d = Math.abs(mouseY - midY);
                if (d < minDist) {
                    minDist = d;
                    targetRow = r;
                }
            });
        }

        if (targetRow) {
            const rightmost = targetRow.items[targetRow.items.length - 1];
            const leftmost = targetRow.items[0];

            if (mouseX >= rightmost.rect.right - 20) {
                const col = targetRow.remainingColSpan >= minColSpan 
                    ? Math.min(originalColSpan, targetRow.remainingColSpan)
                    : (targetRow.remainingColSpan >= 3 ? targetRow.remainingColSpan : originalColSpan);
                setEmptyDropTarget({
                    type: 'main',
                    targetId: rightmost.id,
                    position: 'after',
                    colSpan: col,
                    height: rightmost.height || 400
                });
                setDragOverWidgetId(null);
                return;
            } else if (mouseX <= leftmost.rect.left + 20) {
                setEmptyDropTarget({
                    type: 'main',
                    targetId: leftmost.id,
                    position: 'before',
                    colSpan: originalColSpan,
                    height: leftmost.height || 400
                });
                setDragOverWidgetId(null);
                return;
            } else {
                for (let i = 0; i < targetRow.items.length - 1; i++) {
                    const cA = targetRow.items[i];
                    const cB = targetRow.items[i + 1];
                    if (mouseX >= cA.rect.left && mouseX <= cB.rect.right) {
                        const midX = (cA.rect.right + cB.rect.left) / 2;
                        if (mouseX < midX) {
                            setEmptyDropTarget({
                                type: 'main',
                                targetId: cA.id,
                                position: 'after',
                                colSpan: originalColSpan,
                                height: cA.height || 400
                            });
                        } else {
                            setEmptyDropTarget({
                                type: 'main',
                                targetId: cB.id,
                                position: 'before',
                                colSpan: originalColSpan,
                                height: cB.height || 400
                            });
                        }
                        setDragOverWidgetId(null);
                        return;
                    }
                }
                setEmptyDropTarget({
                    type: 'main',
                    targetId: rightmost.id,
                    position: 'after',
                    colSpan: originalColSpan,
                    height: rightmost.height || 400
                });
                setDragOverWidgetId(null);
                return;
            }
        }
    };

    const handleWidgetDragEnd = () => {
        draggedWidgetRef.current = null;
        setDraggedWidgetId(null);
        setDragOverWidgetId(null);
        setEmptyDropTarget(null);
    };

    // Touch drag-and-move support for mobile / tablets
    const handleTouchDragStart = (e, widgetId) => {
        if (!isWidgetEditMode) return;
        const touch = e.touches[0];
        if (!touch) return;
        touchDragRef.current = {
            widgetId,
            startX: touch.clientX,
            startY: touch.clientY,
            lastX: touch.clientX,
            lastY: touch.clientY
        };
        setDraggedWidgetId(widgetId);
        setEmptyDropTarget(null);
    };

    const handleTouchDragMove = (e) => {
        const touch = e.touches[0];
        if (!touch) return;
        touchDragRef.current.lastX = touch.clientX;
        touchDragRef.current.lastY = touch.clientY;
        const targetEl = document.elementFromPoint(touch.clientX, touch.clientY)?.closest('[data-widget-id]');
        if (targetEl) {
            setEmptyDropTarget(null);
            const targetId = targetEl.getAttribute('data-widget-id');
            const sourceId = touchDragRef.current.widgetId;
            if (targetId && targetId !== sourceId) {
                let pos = 'after';
                const rect = targetEl.getBoundingClientRect();
                if (touch.clientX < rect.left + rect.width * 0.5) {
                    pos = 'before';
                }
                const isSourceCabExtraction = sourceId?.startsWith('cab_') && !sourceId?.startsWith('cab_std_');
                const isTargetCabExtraction = targetId?.startsWith('cab_') && !targetId?.startsWith('cab_std_');
                let isValid = false;
                if (isSourceCabExtraction && isTargetCabExtraction) {
                    isValid = true;
                } else if (CABINET_STD_KPI_IDS.includes(sourceId) && CABINET_STD_KPI_IDS.includes(targetId)) {
                    isValid = true;
                } else if (CABINET_STD_MAIN_IDS.includes(sourceId) && CABINET_STD_MAIN_IDS.includes(targetId)) {
                    isValid = true;
                } else if (!isSourceCabExtraction && !sourceId?.startsWith('cab_std_') && !targetId?.startsWith('cab_')) {
                    const isSourceKpi = KPI_WIDGET_IDS.includes(sourceId);
                    const isTargetKpi = KPI_WIDGET_IDS.includes(targetId);
                    if (isSourceKpi === isTargetKpi) {
                        isValid = true;
                    }
                }
                if (isValid) {
                    if (dragOverWidgetId !== targetId) setDragOverWidgetId(targetId);
                    if (dragOverPosition !== pos) setDragOverPosition(pos);
                }
            }
        } else {
            updateEmptyDropPreview({ clientX: touch.clientX, clientY: touch.clientY, target: e.target });
        }
    };

    const handleTouchDragEnd = () => {
        if (!isWidgetEditMode || !touchDragRef.current) return;
        const sourceId = touchDragRef.current.widgetId;
        const targetId = dragOverWidgetId;
        const lastX = touchDragRef.current.lastX || touchDragRef.current.startX;
        const lastY = touchDragRef.current.lastY || touchDragRef.current.startY;
        touchDragRef.current = null;
        if (sourceId && targetId && sourceId !== targetId) {
            handleWidgetDrop({ clientX: lastX, clientY: lastY }, targetId);
        } else if (sourceId && !targetId) {
            handleAnyEmptySpaceDrop({ clientX: lastX, clientY: lastY }, sourceId);
        }
        setDraggedWidgetId(null);
        setDragOverWidgetId(null);
        setDragOverPosition('after');
        setEmptyDropTarget(null);
    };

    // Edge Resizing handlers with Ghost Outline Preview
    const handleEdgeResizeStart = useCallback((e, widgetId, axis) => {
        e.preventDefault();
        e.stopPropagation();
        try {
            e.target.setPointerCapture(e.pointerId);
        } catch (_) {}

        const isCabExtraction = widgetId?.startsWith('cab_') && !widgetId?.startsWith('cab_std_');
        const isCabStd = widgetId?.startsWith('cab_std_');
        const isCabStdKpi = CABINET_STD_KPI_IDS.includes(widgetId);

        let widget = null;
        if (isCabExtraction) {
            widget = cabinetCardsLayout.find(w => w.id === widgetId);
        } else if (isCabStd) {
            widget = cabinetStdLayout.find(w => w.id === widgetId);
        } else {
            widget = widgetLayout.find(w => w.id === widgetId);
        }
        if (!widget) return;

        const cardEl = e.currentTarget.closest('[data-widget-id]');
        const gridEl = cardEl?.parentElement;
        const gridWidth = gridEl ? gridEl.getBoundingClientRect().width : window.innerWidth;
        const colWidth = gridWidth / 12;
        const cardRect = cardEl ? cardEl.getBoundingClientRect() : { width: widget.width || 200, height: widget.height || 160 };

        const isKpi = KPI_WIDGET_IDS.includes(widgetId) || isCabStdKpi;

        resizingRef.current = {
            widgetId,
            axis,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            colWidth,
            isKpi,
            initialCardWidth: cardRect.width,
            initialCardHeight: cardRect.height,
            initialWidth: widget.width || cardRect.width,
            minWidth: isKpi ? 160 : undefined,
            maxWidth: isKpi ? 260 : undefined,
            initialColSpan: isCabExtraction || isKpi ? 1 : (widget.colSpan || widget.minColSpan || 2),
            minColSpan: isCabExtraction || isKpi ? 1 : (widget.minColSpan || 2),
            maxColSpan: isCabExtraction || isKpi ? 1 : (widget.maxColSpan || 12),
            initialHeight: widget.height || cardRect.height,
            minHeight: isKpi ? 140 : (widget.minHeight || (isCabExtraction ? 140 : 110)),
            maxHeight: isKpi ? 180 : (widget.maxHeight || (isCabExtraction ? 220 : 600)),
            targetWidth: widget.width || cardRect.width,
            targetColSpan: isCabExtraction || isKpi ? 1 : (widget.colSpan || widget.minColSpan || 2),
            targetHeight: widget.height || cardRect.height,
            ghostWidth: cardRect.width,
            ghostHeight: cardRect.height,
            hasMovedPastThreshold: false
        };

        setResizingWidget({
            widgetId,
            axis,
            isKpi,
            width: widget.width || cardRect.width,
            colSpan: isCabExtraction || isKpi ? 1 : (widget.colSpan || widget.minColSpan || 2),
            height: widget.height || cardRect.height,
            initialWidth: widget.width || cardRect.width,
            initialColSpan: isCabExtraction || isKpi ? 1 : (widget.colSpan || widget.minColSpan || 2),
            initialHeight: widget.height || cardRect.height,
            ghostWidth: cardRect.width,
            ghostHeight: cardRect.height,
            targetColSpan: isCabExtraction || isKpi ? 1 : (widget.colSpan || widget.minColSpan || 2),
            targetWidth: widget.width || cardRect.width,
            targetHeight: widget.height || cardRect.height,
        });
    }, [widgetLayout, cabinetCardsLayout, cabinetStdLayout, KPI_WIDGET_IDS, CABINET_STD_KPI_IDS]);

    const handleEdgeResizeMove = useCallback((e) => {
        if (!resizingRef.current) return;
        const {
            widgetId,
            axis,
            isKpi,
            startX,
            startY,
            colWidth,
            initialCardWidth,
            initialCardHeight,
            initialWidth,
            minWidth,
            maxWidth,
            initialColSpan,
            minColSpan,
            maxColSpan,
            initialHeight,
            minHeight,
            maxHeight
        } = resizingRef.current;

        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;

        let nextWidth = initialWidth;
        let nextColSpan = initialColSpan;
        let nextHeight = initialHeight;
        let ghostWidth = initialCardWidth;
        let ghostHeight = initialCardHeight;
        let pastThreshold = false;

        const isCabExtraction = widgetId?.startsWith('cab_') && !widgetId?.startsWith('cab_std_');

        if (isKpi) {
            // Horizontal resizing (Left or Right) for KPI card
            if (axis === 'right' || axis === 'bottom-right' || axis === 'top-right' || axis === 'width' || axis === 'both') {
                const rawW = initialWidth + deltaX;
                nextWidth = Math.max(minWidth || 160, Math.min(maxWidth || 260, Math.round(rawW / 5) * 5));
                ghostWidth = Math.max(160, Math.min(260, initialCardWidth + deltaX));
                if (Math.abs(deltaX) > 5 && nextWidth !== initialWidth) pastThreshold = true;
            } else if (axis === 'left' || axis === 'bottom-left' || axis === 'top-left') {
                const rawW = initialWidth - deltaX;
                nextWidth = Math.max(minWidth || 160, Math.min(maxWidth || 260, Math.round(rawW / 5) * 5));
                ghostWidth = Math.max(160, Math.min(260, initialCardWidth - deltaX));
                if (Math.abs(deltaX) > 5 && nextWidth !== initialWidth) pastThreshold = true;
            }

            // Vertical height resizing (clamped strictly between 140px and 180px for KPI cards)
            if (axis === 'bottom' || axis === 'bottom-right' || axis === 'bottom-left' || axis === 'height' || axis === 'both') {
                const rawHeight = initialHeight + deltaY;
                nextHeight = Math.max(140, Math.min(180, Math.round(rawHeight / 5) * 5));
                ghostHeight = Math.max(140, Math.min(180, initialCardHeight + deltaY));
                if (Math.abs(deltaY) > 5 && nextHeight !== initialHeight) pastThreshold = true;
            } else if (axis === 'top' || axis === 'top-right' || axis === 'top-left') {
                const rawHeight = initialHeight - deltaY;
                nextHeight = Math.max(140, Math.min(180, Math.round(rawHeight / 5) * 5));
                ghostHeight = Math.max(140, Math.min(180, initialCardHeight - deltaY));
                if (Math.abs(deltaY) > 5 && nextHeight !== initialHeight) pastThreshold = true;
            }
        } else if (isCabExtraction) {
            // Cabinet extraction cards only resize vertical height (140px to 220px)
            if (axis === 'bottom' || axis === 'bottom-right' || axis === 'bottom-left' || axis === 'height') {
                const rawHeight = initialHeight + deltaY;
                nextHeight = Math.max(140, Math.min(220, Math.round(rawHeight / 5) * 5));
                ghostHeight = Math.max(140, Math.min(220, initialCardHeight + deltaY));
                if (Math.abs(deltaY) > 5 && nextHeight !== initialHeight) pastThreshold = true;
            } else if (axis === 'top' || axis === 'top-right' || axis === 'top-left') {
                const rawHeight = initialHeight - deltaY;
                nextHeight = Math.max(140, Math.min(220, Math.round(rawHeight / 5) * 5));
                ghostHeight = Math.max(140, Math.min(220, initialCardHeight - deltaY));
                if (Math.abs(deltaY) > 5 && nextHeight !== initialHeight) pastThreshold = true;
            }
        } else {
            // 12-column grid cards (Main dashboard and Cabinet Standard Main)
            if (minColSpan < (maxColSpan || 12)) {
                if (axis === 'right' || axis === 'bottom-right' || axis === 'top-right' || axis === 'width' || axis === 'both') {
                    const colDelta = Math.round(deltaX / colWidth);
                    nextColSpan = Math.max(minColSpan, Math.min(maxColSpan || 12, initialColSpan + colDelta));
                    const minW = minColSpan * colWidth;
                    const maxW = (maxColSpan || 12) * colWidth;
                    ghostWidth = Math.max(minW, Math.min(maxW, initialCardWidth + deltaX));
                    if (Math.abs(deltaX) > colWidth * 0.25 && nextColSpan !== initialColSpan) pastThreshold = true;
                } else if (axis === 'left' || axis === 'bottom-left' || axis === 'top-left') {
                    const colDelta = Math.round(-deltaX / colWidth);
                    nextColSpan = Math.max(minColSpan, Math.min(maxColSpan || 12, initialColSpan + colDelta));
                    const minW = minColSpan * colWidth;
                    const maxW = (maxColSpan || 12) * colWidth;
                    ghostWidth = Math.max(minW, Math.min(maxW, initialCardWidth - deltaX));
                    if (Math.abs(deltaX) > colWidth * 0.25 && nextColSpan !== initialColSpan) pastThreshold = true;
                }
            }

            // Vertical resizing (Top or Bottom)
            if (minHeight < (maxHeight || 600)) {
                if (axis === 'bottom' || axis === 'bottom-right' || axis === 'bottom-left' || axis === 'height' || axis === 'both') {
                    const rawHeight = initialHeight + deltaY;
                    nextHeight = Math.max(minHeight, Math.min(maxHeight || 600, Math.round(rawHeight / 10) * 10));
                    ghostHeight = Math.max(minHeight, Math.min(maxHeight || 600, initialCardHeight + deltaY));
                    if (Math.abs(deltaY) > 10 && nextHeight !== initialHeight) pastThreshold = true;
                } else if (axis === 'top' || axis === 'top-right' || axis === 'top-left') {
                    const rawHeight = initialHeight - deltaY;
                    nextHeight = Math.max(minHeight, Math.min(maxHeight || 600, Math.round(rawHeight / 10) * 10));
                    ghostHeight = Math.max(minHeight, Math.min(maxHeight || 600, initialCardHeight - deltaY));
                    if (Math.abs(deltaY) > 10 && nextHeight !== initialHeight) pastThreshold = true;
                }
            }
        }

        resizingRef.current.targetWidth = nextWidth;
        resizingRef.current.targetColSpan = nextColSpan;
        resizingRef.current.targetHeight = nextHeight;
        resizingRef.current.ghostWidth = ghostWidth;
        resizingRef.current.ghostHeight = ghostHeight;
        resizingRef.current.hasMovedPastThreshold = pastThreshold;

        setResizingWidget(prev => prev ? {
            ...prev,
            width: nextWidth,
            colSpan: nextColSpan,
            height: nextHeight,
            targetColSpan: nextColSpan,
            targetWidth: nextWidth,
            targetHeight: nextHeight,
            ghostWidth,
            ghostHeight,
            hasMovedPastThreshold: pastThreshold
        } : null);
    }, []);

    const handleEdgeResizeEnd = useCallback((e) => {
        if (!resizingRef.current) return;
        try {
            if (e && e.target && e.target.releasePointerCapture) {
                e.target.releasePointerCapture(resizingRef.current.pointerId);
            }
        } catch (_) {}

        const {
            widgetId,
            isKpi,
            targetWidth,
            targetColSpan,
            targetHeight,
            initialWidth,
            initialColSpan,
            initialHeight,
            hasMovedPastThreshold
        } = resizingRef.current;

        resizingRef.current = null;
        setResizingWidget(null);

        // If not past threshold or no change, snap back
        if (!hasMovedPastThreshold || (
            isKpi
                ? (targetWidth === initialWidth && targetHeight === initialHeight)
                : (targetColSpan === initialColSpan && targetHeight === initialHeight)
        )) {
            return;
        }

        // Push snapshot for step-by-step undo
        pushUndoSnapshot();

        if (widgetId?.startsWith('cab_std_')) {
            setCabinetStdLayout(prev => {
                const updated = prev.map(w => {
                    if (w.id !== widgetId) return w;
                    if (CABINET_STD_KPI_IDS.includes(w.id)) {
                        const safeW = targetWidth ? Math.max(160, Math.min(260, Math.round(targetWidth))) : null;
                        const safeH = Math.max(140, Math.min(180, Math.round(targetHeight)));
                        return {
                            ...w,
                            width: safeW,
                            height: safeH
                        };
                    }
                    const safeCol = Math.max(w.minColSpan || 3, Math.min(w.maxColSpan || 12, targetColSpan));
                    const safeH = Math.max(w.minHeight || 280, Math.min(w.maxHeight || 550, targetHeight));
                    return {
                        ...w,
                        colSpan: safeCol,
                        height: safeH
                    };
                });
                return updated;
            });
            return;
        }

        if (widgetId?.startsWith('cab_')) {
            setCabinetCardsLayout(prev => {
                const updated = prev.map(w => {
                    if (w.id !== widgetId) return w;
                    const safeH = Math.max(w.minHeight || 140, Math.min(w.maxHeight || 220, targetHeight));
                    return {
                        ...w,
                        height: safeH
                    };
                });
                return updated;
            });
            return;
        }

        // Commit the new width and height in state (persists only on Save)
        setWidgetLayout(prev => {
            const updated = prev.map(w => {
                if (w.id !== widgetId) return w;
                const isThisKpi = KPI_WIDGET_IDS.includes(w.id);
                if (isThisKpi) {
                    const safeW = targetWidth ? Math.max(160, Math.min(260, Math.round(targetWidth))) : null;
                    const safeH = Math.max(140, Math.min(180, Math.round(targetHeight)));
                    return {
                        ...w,
                        width: safeW,
                        height: safeH,
                        minHeight: 140,
                        maxHeight: 180
                    };
                }
                let safeCol = Math.max(w.minColSpan || 2, Math.min(w.maxColSpan || 12, targetColSpan));
                const safeH = Math.max(w.minHeight || 110, Math.min(w.maxHeight || 600, targetHeight));
                return {
                    ...w,
                    colSpan: safeCol,
                    height: safeH
                };
            });
            return updated;
        });
    }, [pushUndoSnapshot, KPI_WIDGET_IDS, CABINET_STD_KPI_IDS]);

    // Global pointer listeners while actively resizing
    useEffect(() => {
        if (!resizingWidget) return;
        const onMove = (e) => handleEdgeResizeMove(e);
        const onUp = (e) => handleEdgeResizeEnd(e);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        return () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
        };
    }, [resizingWidget, handleEdgeResizeMove, handleEdgeResizeEnd]);

    // Snapshot of layout before entering customization mode (ensures unsaved changes are strictly discarded)
    const layoutBeforeEditRef = useRef(null);

    // Toggle edit mode: if exiting without clicking "Save", revert to saved snapshot!
    const handleToggleEditMode = () => {
        setIsWidgetEditMode(prev => {
            if (prev) {
                // User is EXITING without clicking Save: revert immediately!
                setUndoHistory([]);
                if (layoutBeforeEditRef.current) {
                    if (layoutBeforeEditRef.current.widgets) {
                        setWidgetLayout(JSON.parse(JSON.stringify(layoutBeforeEditRef.current.widgets)));
                    }
                    if (layoutBeforeEditRef.current.cabinetCards) {
                        setCabinetCardsLayout(JSON.parse(JSON.stringify(layoutBeforeEditRef.current.cabinetCards)));
                    }
                    if (layoutBeforeEditRef.current.cabinetStd) {
                        setCabinetStdLayout(JSON.parse(JSON.stringify(layoutBeforeEditRef.current.cabinetStd)));
                    }
                } else {
                    handleResetToSavedLayout();
                }
                return false;
            } else {
                // Entering edit mode: take snapshot of current saved state and reset undo history
                setUndoHistory([]);
                layoutBeforeEditRef.current = {
                    widgets: JSON.parse(JSON.stringify(widgetLayout)),
                    cabinetCards: JSON.parse(JSON.stringify(cabinetCardsLayout)),
                    cabinetStd: JSON.parse(JSON.stringify(cabinetStdLayout))
                };
                return true;
            }
        });
    };

    // 1. Reset to Last Saved Layout (reverts unsaved movements / resizing during current session)
    const handleResetToSavedLayout = () => {
        setUndoHistory([]);
        const userEmail = user?.email || null;
        try {
            const raw = localStorage.getItem(getUserScopedKey('scanify_dashboard_custom_layout', userEmail));
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    const sanitized = parsed.map(p => {
                        const def = DEFAULT_WIDGET_LAYOUT.find(d => d.id === p.id);
                        if (!def) return p;
                        const isKpi = KPI_WIDGET_IDS.includes(p.id);
                        const parsedColSpan = Number(p.colSpan) || def.colSpan;
                        const safeColSpan = isKpi
                            ? 1
                            : Math.max(def.minColSpan, Math.min(def.maxColSpan || 12, parsedColSpan));
                        const parsedHeight = Number(p.height);
                        const safeHeight = isKpi
                            ? Math.max(140, Math.min(180, parsedHeight || 160))
                            : Math.max(def.minHeight, Math.min(def.maxHeight || 600, parsedHeight || def.height));
                        const parsedWidth = isKpi && p.width ? Number(p.width) : null;
                        const safeWidth = parsedWidth ? Math.max(160, Math.min(260, parsedWidth)) : null;
                        return {
                            ...def,
                            ...p,
                            colSpan: safeColSpan,
                            width: safeWidth,
                            minWidth: isKpi ? 160 : undefined,
                            maxWidth: isKpi ? 260 : undefined,
                            height: safeHeight,
                            minHeight: isKpi ? 140 : def.minHeight,
                            maxHeight: isKpi ? 180 : def.maxHeight,
                            minColSpan: def.minColSpan,
                            maxColSpan: def.maxColSpan
                        };
                    });
                    setWidgetLayout(sanitized);
                } else {
                    setWidgetLayout(DEFAULT_WIDGET_LAYOUT);
                }
            } else {
                setWidgetLayout(DEFAULT_WIDGET_LAYOUT);
            }
        } catch (_) {
            setWidgetLayout(DEFAULT_WIDGET_LAYOUT);
        }

        try {
            const rawCab = localStorage.getItem(getUserScopedKey('scanify_cabinet_cards_layout', userEmail));
            if (rawCab) {
                const parsedCab = JSON.parse(rawCab);
                if (Array.isArray(parsedCab) && parsedCab.length > 0) {
                    const sanitizedCab = parsedCab.map(p => {
                        const def = DEFAULT_CABINET_CARDS_LAYOUT.find(d => d.id === p.id);
                        if (!def) return p;
                        const parsedH = Number(p.height);
                        const safeH = Math.max(def.minHeight, Math.min(def.maxHeight, parsedH || def.height));
                        return { ...def, ...p, height: safeH };
                    });
                    setCabinetCardsLayout(sanitizedCab);
                } else {
                    setCabinetCardsLayout(DEFAULT_CABINET_CARDS_LAYOUT);
                }
            } else {
                setCabinetCardsLayout(DEFAULT_CABINET_CARDS_LAYOUT);
            }
        } catch (_) {
            setCabinetCardsLayout(DEFAULT_CABINET_CARDS_LAYOUT);
        }

        try {
            const rawCabStd = localStorage.getItem(getUserScopedKey('scanify_cabinet_std_layout', userEmail));
            if (rawCabStd) {
                const parsedCabStd = JSON.parse(rawCabStd);
                if (Array.isArray(parsedCabStd) && parsedCabStd.length > 0) {
                    const sanitized = parsedCabStd.map(p => {
                        const def = DEFAULT_CABINET_STD_LAYOUT.find(d => d.id === p.id);
                        if (!def) return p;
                        const isKpi = CABINET_STD_KPI_IDS.includes(p.id);
                        const parsedColSpan = Number(p.colSpan) || def.colSpan;
                        const safeColSpan = isKpi ? 1 : Math.max(def.minColSpan, Math.min(def.maxColSpan || 12, parsedColSpan));
                        const parsedHeight = Number(p.height);
                        const safeHeight = isKpi ? Math.max(140, Math.min(180, parsedHeight || 160)) : Math.max(def.minHeight, Math.min(def.maxHeight || 550, parsedHeight || def.height));
                        const parsedWidth = isKpi && p.width ? Number(p.width) : null;
                        const safeWidth = parsedWidth ? Math.max(160, Math.min(260, parsedWidth)) : null;
                        return { ...def, ...p, colSpan: safeColSpan, width: safeWidth, height: safeHeight };
                    });
                    setCabinetStdLayout(sanitized);
                } else {
                    setCabinetStdLayout(DEFAULT_CABINET_STD_LAYOUT);
                }
            } else {
                setCabinetStdLayout(DEFAULT_CABINET_STD_LAYOUT);
            }
        } catch (_) {
            setCabinetStdLayout(DEFAULT_CABINET_STD_LAYOUT);
        }
    };

    // 2. Restore Original Default Layout (wipes customized layout and restores pristine system design)
    const handleRestoreOriginalLayout = () => {
        const userEmail = user?.email || null;
        try {
            localStorage.removeItem(getUserScopedKey('scanify_dashboard_custom_layout', userEmail));
            localStorage.removeItem(getUserScopedKey('scanify_cabinet_cards_layout', userEmail));
            localStorage.removeItem(getUserScopedKey('scanify_cabinet_std_layout', userEmail));
        } catch (_) {}
        setUndoHistory([]);
        layoutBeforeEditRef.current = null;
        setHasCustomLayout(false);
        setWidgetLayout(DEFAULT_WIDGET_LAYOUT);
        setCabinetCardsLayout(DEFAULT_CABINET_CARDS_LAYOUT);
        setCabinetStdLayout(DEFAULT_CABINET_STD_LAYOUT);
        setIsWidgetEditMode(false);
    };

    // 3. Save customized layout and exit edit mode
    const handleSaveCustomLayout = () => {
        const userEmail = user?.email || null;
        setUndoHistory([]);
        try {
            localStorage.setItem(getUserScopedKey('scanify_dashboard_custom_layout', userEmail), JSON.stringify(widgetLayout));
            localStorage.setItem(getUserScopedKey('scanify_cabinet_cards_layout', userEmail), JSON.stringify(cabinetCardsLayout));
            localStorage.setItem(getUserScopedKey('scanify_cabinet_std_layout', userEmail), JSON.stringify(cabinetStdLayout));
        } catch (_) {}
        layoutBeforeEditRef.current = {
            widgets: JSON.parse(JSON.stringify(widgetLayout)),
            cabinetCards: JSON.parse(JSON.stringify(cabinetCardsLayout)),
            cabinetStd: JSON.parse(JSON.stringify(cabinetStdLayout))
        };
        setHasCustomLayout(true);
        setIsWidgetEditMode(false);
    };


    const handleResetWidgetLayout = handleRestoreOriginalLayout;

    // UI state - initialized from storage so refreshing the page preserves the active cabinet dashboard
    const [activeCabinetId, setActiveCabinetId] = useState(() => {
        try {
            return sessionStorage.getItem('last_active_cabinet_id') || localStorage.getItem('scanify_last_active_cabinet_id') || null;
        } catch {
            return null;
        }
    });

    const handleSetActiveCabinetId = (id) => {
        setActiveCabinetId(id || null);
        // Reset all filters so cabinet-specific filters never leak between views
        setCabinetFilter('');
        setStartDateFilter('');
        setEndDateFilter('');
        setSearchQuery('');
        try {
            if (id) {
                sessionStorage.setItem('last_active_cabinet_id', id);
                localStorage.setItem('scanify_last_active_cabinet_id', id);
            } else {
                sessionStorage.removeItem('last_active_cabinet_id');
                localStorage.removeItem('scanify_last_active_cabinet_id');
            }
        } catch {
            // ignore storage errors
        }
        setTimeout(() => {
            const main = document.querySelector('.scanify-content') || document.querySelector('main');
            if (main) {
                main.scrollTo({ top: 0, behavior: 'smooth' });
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 10);
    };

    // If a saved active cabinet no longer exists in loaded workspace cabinets, fall back gracefully
    useEffect(() => {
        if (!loading && cabinets && cabinets.length > 0 && activeCabinetId) {
            const exists = cabinets.some(c => String(c.name) === String(activeCabinetId) || String(c.cabinet_name) === String(activeCabinetId));
            if (!exists) {
                handleSetActiveCabinetId(null);
            }
        }
    }, [loading, cabinets, activeCabinetId]);

    // Guarantee scrolling to top whenever activeCabinetId changes
    useEffect(() => {
        const scrollToTop = () => {
            const main = document.querySelector('.scanify-content') || document.querySelector('main');
            if (main) {
                main.scrollTo({ top: 0, behavior: 'smooth' });
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };
        scrollToTop();
        const timer = setTimeout(scrollToTop, 60);
        return () => clearTimeout(timer);
    }, [activeCabinetId]);

    const [searchQuery, setSearchQuery] = useState('');
    const [globalSearchFocused, setGlobalSearchFocused] = useState(false);
    const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
    const [bulkCabinet, setBulkCabinet] = useState(null);
    const [initialUploadFiles, setInitialUploadFiles] = useState([]);
    const [uploadTargetCabinet, setUploadTargetCabinet] = useState(null);
    const dashUploadInputRef = useRef(null);
    const [myPendingTasks, setMyPendingTasks] = useState([]);
    const [cabinetMetaMap, setCabinetMetaMap] = useState({});
    const [selectedFlowDay, setSelectedFlowDay] = useState(null);

    const handleDashboardFileSelect = (e) => {
        const selectedFiles = Array.from(e.target.files);
        if (selectedFiles.length === 0 || !uploadTargetCabinet) return;

        setInitialUploadFiles(selectedFiles);
        setBulkCabinet(uploadTargetCabinet);
        setUploadTargetCabinet(null);
        e.target.value = '';
    };

    // Search query states for inner sections
    const [recentSearch, setRecentSearch] = useState('');
    const [bookmarkSearch, setBookmarkSearch] = useState('');
    const [checkoutSearch, setCheckoutSearch] = useState('');

    // Filter values
    const [cabinetFilter, setCabinetFilter] = useState('');
    const [dateRangeFilter, setDateRangeFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [tagsFilter, setTagsFilter] = useState('');
    const [createdByFilter, setCreatedByFilter] = useState('');
    const [startDateFilter, setStartDateFilter] = useState('');
    const [endDateFilter, setEndDateFilter] = useState('');

    // Pagination for Cabinet Table
    const [cabinetPage, setCabinetPage] = useState(1);
    const cabinetPageSize = 5;

    // Pagination for Document List Table
    const [docListPage, setDocListPage] = useState(1);
    const docListPageSize = 20;

    // LocalStorage State Hooks
    
    // Per-cabinet extraction view state (defaults to Standard View / false)
    const [extractionViewMap, setExtractionViewMap] = useState(() => {
        try {
            sessionStorage.removeItem('scanify_cabinet_standard_views');
            localStorage.removeItem('scanify_cabinet_standard_views');
            const sessionVal = sessionStorage.getItem('scanify_cabinet_extraction_views');
            if (sessionVal) return JSON.parse(sessionVal);
            const localVal = localStorage.getItem('scanify_cabinet_extraction_views');
            if (localVal) return JSON.parse(localVal);
            return {};
        } catch {
            return {};
        }
    });
    const isExtractionView = Boolean(activeCabinetId && extractionViewMap[activeCabinetId]);

    const handleToggleExtractionView = (val) => {
        if (!activeCabinetId) return;
        if (val) {
            setIsWidgetEditMode(false);
        }
        setExtractionViewMap(prev => {
            const next = { ...prev, [activeCabinetId]: val };
            try {
                sessionStorage.setItem('scanify_cabinet_extraction_views', JSON.stringify(next));
                localStorage.setItem('scanify_cabinet_extraction_views', JSON.stringify(next));
            } catch {}
            return next;
        });
    };

    const [downloadedDocIds, setDownloadedDocIds] = useState(new Set());
    const [matchingStatusFilter, setMatchingStatusFilter] = useState('');

    const [bookmarks, setBookmarks] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('scanify_bookmarks')) || [];
        } catch {
            return [];
        }
    });

    const [recentlyViewed, setRecentlyViewed] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('scanify_recently_viewed')) || [];
        } catch {
            return [];
        }
    });

    const [checkedOutDocs, setCheckedOutDocs] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('scanify_checked_out')) || [];
        } catch {
            return [];
        }
    });

    // Save localStorage states whenever they modify
    useEffect(() => {
        localStorage.setItem('scanify_bookmarks', JSON.stringify(bookmarks));
    }, [bookmarks]);

    useEffect(() => {
        localStorage.setItem('scanify_recently_viewed', JSON.stringify(recentlyViewed));
    }, [recentlyViewed]);

    useEffect(() => {
        localStorage.setItem('scanify_checked_out', JSON.stringify(checkedOutDocs));
    }, [checkedOutDocs]);

    // Per-Card Dual View Modes (Table vs Graph) - 3-Way Match & Doc Status only
    const [cardViewModes, setCardViewModes] = useState({
        threeWayMatch: 'graph',     // default graph
        docStatus: 'graph',         // default graph
    });

    const toggleCardView = (cardKey) => {
        setCardViewModes(prev => ({
            ...prev,
            [cardKey]: prev[cardKey] === 'graph' ? 'table' : 'graph'
        }));
    };

    const [activeMatchTouch, setActiveMatchTouch] = useState('matched');
    const [activeDocStatusTouch, setActiveDocStatusTouch] = useState('approvalPending');
    const [docStatusChartMode, setDocStatusChartMode] = useState('cabinet'); // 'cabinet' | 'status'
    const [docStatusNormalView, setDocStatusNormalView] = useState(false); // false = Graph View (default, toggle OFF); true = Normal View (toggle ON)
    const [threeWayNormalView, setThreeWayNormalView] = useState(false); // false = Graph View (Arch Gauge); true = List View (toggle ON)
    const [workflowNormalView, setWorkflowNormalView] = useState(false); // false = Graph View (Horizontal Bar); true = List View (toggle ON)
    const [flowChartMode, setFlowChartMode] = useState('graph'); // 'graph' (Area flow) | 'bar' (Vertical Bars)

    const activeCabinetName = useMemo(() => {
        if (!activeCabinetId) return '';
        const found = cabinets.find(c => String(c.name) === String(activeCabinetId) || String(c.cabinet_name) === String(activeCabinetId));
        return found?.cabinet_name || found?.name || 'Cabinet';
    }, [activeCabinetId, cabinets]);

    // Featured Hero State: Daily Document Intake & Extraction Flow (Real-time computed from allDocuments)
    const [selectedFlowDate, setSelectedFlowDate] = useState('Today');
    const [flowWeekOffset, setFlowWeekOffset] = useState(0);

    // Reset flow date offset when filters change
    useEffect(() => {
        setFlowWeekOffset(0);
        setSelectedFlowDay(null);
    }, [startDateFilter, endDateFilter, cabinetFilter]);

    const todayIntakeTotal = useMemo(() => {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        const todayStr = `${y}-${m}-${d}`;

        const activeCab = activeCabinetId || cabinetFilter;
        const baseDocs = activeCab
            ? safeArray(allDocuments).filter(doc => {
                const docCab = String(doc.cabinet?.name || doc.cabinet || doc.cabinet_id || '');
                const docCabName = String(doc.cabinetName || doc.cabinet_name || '');
                return docCab === String(activeCab) || docCabName === String(activeCab);
            })
            : safeArray(allDocuments);

        const matching = baseDocs.filter(doc => {
            return getDocDateString(doc) === todayStr;
        });
        return matching.length;
    }, [allDocuments, cabinetFilter, activeCabinetId]);

    // Helper to calculate flow chart pagination limits and mode
    const flowPagination = useMemo(() => {
        if (startDateFilter || endDateFilter) {
            let filterStart;
            let filterEnd;
            if (startDateFilter && endDateFilter) {
                filterStart = new Date(startDateFilter + 'T00:00:00');
                filterEnd = new Date(endDateFilter + 'T00:00:00');
            } else if (startDateFilter) {
                filterStart = new Date(startDateFilter + 'T00:00:00');
                const now = new Date();
                filterEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            } else {
                filterEnd = new Date(endDateFilter + 'T00:00:00');
                filterStart = new Date(filterEnd);
                filterStart.setDate(filterStart.getDate() - 6);
            }

            if (filterStart > filterEnd) {
                const temp = filterStart;
                filterStart = filterEnd;
                filterEnd = temp;
            }

            const totalSpan = Math.round((filterEnd - filterStart) / (1000 * 60 * 60 * 24)) + 1;
            if (totalSpan <= 7) {
                return { hasPagination: false, maxOffset: 0, isFiltered: true, totalSpan };
            }
            const maxOffset = Math.floor((totalSpan - 1) / 7);
            return { hasPagination: true, maxOffset, isFiltered: true, totalSpan };
        }

        // Unfiltered default rolling 7-day view
        return { hasPagination: true, maxOffset: 104, isFiltered: false, totalSpan: 7 };
    }, [startDateFilter, endDateFilter]);

    const currentFlowPageDays = useMemo(() => {
        const activeCab = activeCabinetId || cabinetFilter;
        const baseDocs = activeCab
            ? safeArray(allDocuments).filter(doc => {
                const docCab = String(doc.cabinet?.name || doc.cabinet || doc.cabinet_id || '');
                const docCabName = String(doc.cabinetName || doc.cabinet_name || '');
                return docCab === String(activeCab) || docCabName === String(activeCab);
            })
            : safeArray(allDocuments);

        // Compute date range:
        // Case A: User explicitly picked a date filter:
        //   - If span <= 7 days: show all days in single view without pagination
        //   - If span > 7 days: paginate in 7-day chunks starting from latest dates
        // Case B: No date filter -> rolling 7 days ending at today, shifted by flowWeekOffset
        let startD;
        let endD;

        if (startDateFilter || endDateFilter) {
            let filterStart;
            let filterEnd;
            if (startDateFilter && endDateFilter) {
                filterStart = new Date(startDateFilter + 'T00:00:00');
                filterEnd = new Date(endDateFilter + 'T00:00:00');
            } else if (startDateFilter) {
                filterStart = new Date(startDateFilter + 'T00:00:00');
                const now = new Date();
                filterEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            } else {
                filterEnd = new Date(endDateFilter + 'T00:00:00');
                filterStart = new Date(filterEnd);
                filterStart.setDate(filterStart.getDate() - 6);
            }

            if (filterStart > filterEnd) {
                const temp = filterStart;
                filterStart = filterEnd;
                filterEnd = temp;
            }

            const totalSpan = Math.round((filterEnd - filterStart) / (1000 * 60 * 60 * 24)) + 1;

            if (totalSpan <= 7) {
                startD = filterStart;
                endD = filterEnd;
            } else {
                const maxOffset = Math.floor((totalSpan - 1) / 7);
                const clampedOffset = Math.min(maxOffset, Math.max(0, flowWeekOffset));

                // Start from filterStart forward by clampedOffset * 7 days (starts with first day range)
                startD = new Date(filterStart);
                startD.setDate(startD.getDate() + (clampedOffset * 7));

                endD = new Date(startD);
                endD.setDate(endD.getDate() + 6);
                if (endD > filterEnd) {
                    endD = new Date(filterEnd);
                }
            }
        } else {
            const now = new Date();
            const baseEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            endD = new Date(baseEnd);
            endD.setDate(endD.getDate() - (flowWeekOffset * 7));

            startD = new Date(endD);
            startD.setDate(startD.getDate() - 6);
        }

        // Safety swap if startD > endD
        if (startD > endD) {
            const temp = startD;
            startD = endD;
            endD = temp;
        }

        const days = [];
        const curr = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate());
        const stopD = new Date(endD.getFullYear(), endD.getMonth(), endD.getDate());

        let dayCount = 0;
        // Limit maximum generated days to 90 for performance
        while (curr <= stopD && dayCount < 90) {
            dayCount++;
            const y = curr.getFullYear();
            const m = String(curr.getMonth() + 1).padStart(2, '0');
            const dayNum = String(curr.getDate()).padStart(2, '0');
            const targetDateStr = `${y}-${m}-${dayNum}`;
            const dateFormatted = `${dayNum}-${m}-${y}`;

            const docsOnDay = baseDocs.filter(doc => {
                return getDocDateString(doc) === targetDateStr;
            });

            const count = docsOnDay.length;

            // Group by Document Source for this day (ZohoMail, Gmail, Outlook, Manual Upload, etc.)
            const sources = {};
            docsOnDay.forEach(doc => {
                const rawSrc = String(doc?.document_source || doc?.source_type || doc?.source || '').trim();
                const lower = rawSrc.toLowerCase();
                let src = 'Manual Upload';
                if (lower.includes('zoho')) {
                    src = 'ZohoMail';
                } else if (lower.includes('gmail') || lower.includes('google')) {
                    src = 'Gmail';
                } else if (lower.includes('outlook') || lower.includes('office') || lower.includes('microsoft')) {
                    src = 'Outlook';
                } else {
                    src = 'Manual Upload';
                }

                sources[src] = (sources[src] || 0) + 1;
            });

            const erpPushed = docsOnDay.filter(doc => {
                const st = String(doc?.workflow_status || doc?.status || '').toLowerCase();
                return st.includes('push') || st.includes('sync') || st.includes('complet');
            }).length;
            const failed = docsOnDay.filter(doc => {
                const ai = String(doc?.ai_status || '').toLowerCase();
                const st = String(doc?.status || '').toLowerCase();
                return ai.includes('fail') || ai.includes('error') || st.includes('fail') || st.includes('error');
            }).length;
            const processing = docsOnDay.filter(doc => {
                const st = String(doc?.workflow_status || doc?.status || '').toLowerCase();
                const ai = String(doc?.ai_status || '').toLowerCase();
                return ai === 'processing' || ai === 'pending' || st.includes('process');
            }).length;
            const yieldPct = count > 0 ? Math.round((erpPushed / count) * 100) : 0;

            const nonManualCount = Object.entries(sources)
                .filter(([k]) => !k.toLowerCase().includes('manual'))
                .reduce((sum, [, v]) => sum + Number(v || 0), 0);
            const manualCount = Math.max(0, count - nonManualCount);
            if (manualCount > 0 && !sources['Manual Upload']) {
                sources['Manual Upload'] = manualCount;
            }

            days.push({
                id: `day-${targetDateStr}`,
                day: dateFormatted,
                targetDateStr,
                count,
                sources,
                manualCount,
                processing,
                failed,
                erpPushed,
                erpSynced: erpPushed,
                yield: yieldPct,
            });

            curr.setDate(curr.getDate() + 1);
        }

        return days.length > 0 ? days : [];
    }, [allDocuments, cabinetFilter, activeCabinetId, startDateFilter, endDateFilter, flowWeekOffset]);

    const flowRangeLabel = useMemo(() => {
        if (!currentFlowPageDays || currentFlowPageDays.length === 0) return '';
        const first = currentFlowPageDays[0]?.day || '';
        const last = currentFlowPageDays[currentFlowPageDays.length - 1]?.day || '';
        if (first === last) return first;
        return `${first} - ${last}`;
    }, [currentFlowPageDays]);

    const dailyFlowData = currentFlowPageDays;

    const recentActivityList = useMemo(() => {
        if (allDocuments && allDocuments.length > 0) {
            return allDocuments.slice(0, 15).map((d, i) => ({
                id: `live-doc-${d.id || d.name || i}`,
                docId: d.document_name ? d.document_name.replace(/\.[^/.]+$/, '').slice(0, 24) : (d.name || d.id || `Doc #${i + 1}`),
                type: d.cabinet_name || d.cabinet || 'Document',
                time: d.creation ? formatTime(d.creation) : '—',
                source: d.owner ? d.owner.split('@')[0] : 'System',
                status: d.status || d.ai_status || 'Pending',
                doc: d,
            }));
        }

        return [];
    }, [allDocuments]);

    const averageFlowYield = useMemo(() => {
        if (!currentFlowPageDays || currentFlowPageDays.length === 0) return 0;
        const totalYield = currentFlowPageDays.reduce((acc, d) => acc + (d.yield || 0), 0);
        return Math.round(totalYield / currentFlowPageDays.length);
    }, [currentFlowPageDays]);

    const CustomYieldDot = useCallback(({ cx, cy, payload }) => {
        if (cx == null || cy == null || !payload) return null;
        const isActive = selectedFlowDate === payload.date || selectedFlowDate === payload.id;
        const isBelowAverage = payload.yield < averageFlowYield;
        const dotColor = isBelowAverage ? '#ea580c' : '#0f766e';

        if (isActive) {
            return (
                <g key={`flow-dot-${payload.date}`} className="cursor-pointer" onClick={() => setSelectedFlowDate(payload.date)}>
                    <circle cx={cx} cy={cy} r={8.5} fill="#ccfbf1" stroke="#0f766e" strokeWidth={2.2} />
                    <circle cx={cx} cy={cy} r={4.5} fill="#0f766e" />
                </g>
            );
        }

        return (
            <circle
                key={`flow-dot-${payload.date}`}
                cx={cx}
                cy={cy}
                r={3.8}
                fill={dotColor}
                stroke="#ffffff"
                strokeWidth={1.2}
                className="cursor-pointer transition-transform hover:scale-125"
                onClick={() => setSelectedFlowDate(payload.date)}
            />
        );
    }, [selectedFlowDate, averageFlowYield]);

    // Custom drag-and-drop movable mode for Cabinets
    const [draggedCabinetIndex, setDraggedCabinetIndex] = useState(null);
    const [customCabinetOrder, setCustomCabinetOrder] = useState([]);

    const handleCabinetDragStart = (e, index) => {
        setDraggedCabinetIndex(index);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleCabinetDragOver = (e, index) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const handleCabinetDrop = (e, targetIndex) => {
        e.preventDefault();
        if (draggedCabinetIndex === null || draggedCabinetIndex === targetIndex) return;

        const currentList = customCabinetOrder.length > 0 ? [...customCabinetOrder] : [...filteredCabinets];
        const [movedItem] = currentList.splice(draggedCabinetIndex, 1);
        currentList.splice(targetIndex, 0, movedItem);
        setCustomCabinetOrder(currentList);
        setDraggedCabinetIndex(null);
    };

    // Fullscreen Toggler
    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => {
                console.error(`Error attempting to enable fullscreen: ${err.message}`);
            });
        } else {
            document.exitFullscreen();
        }
    };

    // Parallel API data retrieval orchestrator
    const loadData = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        try {
            const [wsList, cabList, trashList, tagsList, myTasks, wfCabinetsRes] = await Promise.all([
                APIbridge.getList('Scanify Workspace').catch(() => []),
                APIbridge.getList('Scanify Cabinet').catch(() => []),
                APIbridge.callMethod('dashboard.getTrashedDocuments').catch(() => []),
                APIbridge.callMethod('tags.list').catch(() => []),
                APIbridge.client.get('/org/workflows/my-tasks').then(res => res.data).catch(() => []),
                APIbridge.getWorkflowCabinets().catch(() => ({ data: [] }))
            ]);

            setWorkspaces(wsList);
            setTrashDocuments(trashList);
            setTags(tagsList);
            setMyPendingTasks(myTasks || []);

            const activeWfCabIds = new Set(
                (wfCabinetsRes?.data || [])
                    .filter(w => w.is_active)
                    .map(w => String(w.cabinet_id))
            );
            const activeWfCabNames = new Set(
                (wfCabinetsRes?.data || [])
                    .filter(w => w.is_active)
                    .map(w => String(w.cabinet_name || '').toLowerCase())
            );

            // Build meta map for cabinet property lookups (3-way matching and active workflow status)
            const metaMap = {};
            (cabList || []).forEach(cab => {
                const idKey = String(cab.id || cab.name);
                const nameKey = String(cab.cabinet_name || cab.name || '').toLowerCase();
                const hasActiveWf = activeWfCabIds.has(String(cab.id)) || activeWfCabNames.has(nameKey);
                const entry = {
                    id: cab.id,
                    name: cab.name,
                    cabinet_name: cab.cabinet_name || cab.name,
                    enable_three_way_matching: Boolean(cab.enable_three_way_matching),
                    hasActiveWorkflow: hasActiveWf
                };
                metaMap[idKey] = entry;
                metaMap[nameKey] = entry;
            });
            setCabinetMetaMap(metaMap);

            if (cabList.length > 0) {
                const docPromises = cabList.map(cab =>
                    APIbridge.getList('Scanify Document', { filters: { cabinet: cab.name } })
                        .then(docs => docs.map(d => {
                            const nameKey = String(cab.cabinet_name || cab.name || '').toLowerCase();
                            const hasActiveWf = activeWfCabIds.has(String(cab.id)) || activeWfCabNames.has(nameKey);
                            return {
                                ...d,
                                cabinetId: cab.id || cab.name,
                                cabinetName: cab.cabinet_name || cab.name,
                                enable_three_way_matching: Boolean(cab.enable_three_way_matching),
                                hasActiveWorkflow: hasActiveWf
                            };
                        }))
                        .catch(() => [])
                );

                const documentsLists = await Promise.all(docPromises);
                const flattenedDocs = documentsLists.flat();
                setAllDocuments(flattenedDocs);

                const enrichedCabinets = cabList.map((cab, idx) => {
                    const cabinetDocs = documentsLists[idx] || [];
                    const sizeSum = cabinetDocs.reduce((sum, d) => {
                        const roundedSize = Math.round(Number(d.file_size_mb || 0) * 100) / 100;
                        return sum + roundedSize;
                    }, 0);
                    return {
                        ...cab,
                        file_count: cabinetDocs.length,
                        storage_used: sizeSum
                    };
                });
                setCabinets(enrichedCabinets);
            } else {
                setAllDocuments([]);
                setCabinets([]);
            }

            setLastSync(new Date());
        } catch (error) {
            console.error('Failed loading workspace dashboard data:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData, activeWorkspace]);

    // Auto-refresh dashboard when documents are processing/pending
    useEffect(() => {
        const hasProcessing = allDocuments.some(d => {
            const aiStatus = String(d.ai_status || '').toLowerCase();
            return aiStatus === 'pending' || aiStatus === 'processing';
        });

        if (!hasProcessing) return;

        const interval = setInterval(() => {
            loadData(true);
        }, 5000);

        return () => clearInterval(interval);
    }, [allDocuments, loadData]);

    // Handle view details (Navigates or registers view)
    const handleDocumentView = (doc) => {
        const updatedRecent = [
            { id: doc.name, name: doc.document_name, viewedAt: new Date().toISOString() },
            ...recentlyViewed.filter(r => r.id !== doc.name)
        ].slice(0, 10);
        setRecentlyViewed(updatedRecent);
        navigate(`/documents/${doc.name}`);
    };

    const handleToggleBookmark = (docId) => {
        if (bookmarks.includes(docId)) {
            setBookmarks(prev => prev.filter(id => id !== docId));
        } else {
            setBookmarks(prev => [...prev, docId]);
        }
    };

    const handleToggleCheckout = (docId) => {
        if (checkedOutDocs.includes(docId)) {
            setCheckedOutDocs(prev => prev.filter(id => id !== docId));
        } else {
            setCheckedOutDocs(prev => [...prev, docId]);
        }
    };

    // ---------------------------------------------------------
    // COMPUTED SELECTORS
    // ---------------------------------------------------------

    const filteredDocuments = useMemo(() => {
        const activeCab = activeCabinetId || cabinetFilter;
        return safeArray(allDocuments).filter(doc => {
            if (!doc) return false;
            if (activeCab) {
                const docCab = String(doc.cabinet?.name || doc.cabinet || doc.cabinet_id || '');
                const docCabName = String(doc.cabinetName || doc.cabinet_name || '');
                const filterVal = String(activeCab);
                if (docCab !== filterVal && docCabName !== filterVal) return false;
            }
            if (statusFilter && String(doc.workflow_status || '').toLowerCase() !== String(statusFilter).toLowerCase()) return false;
            if (createdByFilter && !String(doc.owner || '').toLowerCase().includes(createdByFilter.toLowerCase())) return false;

            if (tagsFilter) {
                const docTags = String(doc.tags || '').split(',').map(t => t.trim().toLowerCase());
                if (!docTags.includes(tagsFilter.toLowerCase())) return false;
            }

            const docDateStr = getDocDateString(doc);
            if (startDateFilter) {
                if (!docDateStr || docDateStr < startDateFilter) return false;
            }
            if (endDateFilter) {
                if (!docDateStr || docDateStr > endDateFilter) return false;
            }

            if (dateRangeFilter) {
                const docDate = new Date(doc.creation || doc.created_at || doc.upload_date);
                const now = new Date();
                if (dateRangeFilter === 'today') {
                    if (docDate.toDateString() !== now.toDateString()) return false;
                } else if (dateRangeFilter === 'week') {
                    const oneWeekAgo = new Date(now.setDate(now.getDate() - 7));
                    if (docDate < oneWeekAgo) return false;
                } else if (dateRangeFilter === 'month') {
                    const oneMonthAgo = new Date(now.setMonth(now.getMonth() - 1));
                    if (docDate < oneMonthAgo) return false;
                }
            }

            return true;
        });
    }, [allDocuments, cabinetFilter, activeCabinetId, dateRangeFilter, statusFilter, tagsFilter, createdByFilter, startDateFilter, endDateFilter]);

    // Trashed documents matching active cabinet and date filters
    const filteredTrash = useMemo(() => {
        const activeCab = activeCabinetId || cabinetFilter;
        return safeArray(trashDocuments).filter(doc => {
            if (!doc) return false;
            if (activeCab) {
                const docCab = String(doc.cabinet?.name || doc.cabinet || doc.cabinet_id || '');
                const docCabName = String(doc.cabinetName || doc.cabinet_name || '');
                const filterVal = String(activeCab);
                if (docCab !== filterVal && docCabName !== filterVal) return false;
            }
            const docDateStr = getDocDateString(doc) || (doc.trashed_at ? getDocDateString({ creation: doc.trashed_at }) : null);
            if (startDateFilter) {
                if (!docDateStr || docDateStr < startDateFilter) return false;
            }
            if (endDateFilter) {
                if (!docDateStr || docDateStr > endDateFilter) return false;
            }
            return true;
        });
    }, [trashDocuments, cabinetFilter, activeCabinetId, startDateFilter, endDateFilter]);

    // Status breakdown rollup matching StatusReport & report.service.ts
    const documentStatusCounts = useMemo(() => {
        const counts = {
            total: 0,
            completed: 0,
            processing: 0,
            pending: 0,
            failed: 0,
            deleted: filteredTrash.length,
            // Legacy / workflow counters preserved for other cards
            extracted: 0,
            qcPending: 0,
            approvalPending: 0,
            erpPending: 0,
            erpPushed: 0,
            erpSynced: 0,
            rejected: 0
        };

        const targetDocs = filteredDocuments || [];
        const trashedIds = new Set(filteredTrash.map(t => String(t.id || t.name)));

        safeArray(targetDocs).forEach(doc => {
            if (!doc) return;
            const docId = String(doc.name || doc.id || '');
            if (doc.is_trashed || doc.status === 'Archived' || doc.status === 'Deleted' || trashedIds.has(docId)) {
                // Trashed / deleted document - already accounted for in counts.deleted
                return;
            }

            const wStatus = String(doc.workflow_status || '').toLowerCase().trim();
            const status = String(doc.status || '').toLowerCase().trim();
            const aiStatus = String(doc.ai_status || '').toLowerCase().trim();

            // Strict status categorization (matching backend report.service.ts)
            // Failed: Only actual AI / extraction failures, NOT workflow rejections
            if (aiStatus.includes('fail') || aiStatus.includes('error') || status.includes('fail') || status.includes('error')) {
                counts.failed += 1;
            } else if (
                aiStatus === 'completed' ||
                aiStatus === 'extracted' ||
                aiStatus === 'processed' ||
                aiStatus.includes('split') ||
                status === 'completed' ||
                status === 'extracted' ||
                status.includes('split')
            ) {
                counts.completed += 1;
                counts.extracted += 1;
            } else if (aiStatus === 'processing' || status.includes('processing') || aiStatus === 'in_progress' || aiStatus.includes('process')) {
                counts.processing += 1;
            } else {
                counts.pending += 1;
            }

            // Downstream workflow properties
            if (wStatus.includes('reject')) {
                counts.rejected += 1;
            } else if (wStatus.includes('pushed') || wStatus.includes('push') || wStatus.includes('sync') || wStatus.includes('erp synced') || wStatus.includes('erp pushed')) {
                counts.erpPushed += 1;
                counts.erpSynced += 1;
            } else if (wStatus.includes('erp pending') || wStatus === 'approved') {
                counts.erpPending += 1;
            } else if (wStatus.includes('approval pending') || wStatus.includes('pending approval') || wStatus === 'under review') {
                counts.approvalPending += 1;
            } else if (wStatus.includes('qc pending') || wStatus.includes('qc') || wStatus === 'new') {
                counts.qcPending += 1;
            }
        });

        const filteredTasks = safeArray(myPendingTasks).filter(t => {
            if (!t) return false;
            if (activeWorkspace && String(t.workspace_id) !== String(activeWorkspace)) return false;
            const activeCab = activeCabinetId || cabinetFilter;
            if (activeCab) {
                const cabVal = String(activeCab);
                const taskCab = String(t.cabinet_id || t.cabinet || '');
                const matchedDoc = safeArray(allDocuments).find(d => String(d.name || d.id) === String(t.document_id));
                const docCab = String(matchedDoc?.cabinetId || matchedDoc?.cabinet_id || matchedDoc?.cabinet || '');
                const docCabName = String(matchedDoc?.cabinetName || matchedDoc?.cabinet_name || '');
                if (taskCab !== cabVal && docCab !== cabVal && docCabName !== cabVal) return false;
            }

            const matchedDoc = safeArray(allDocuments).find(d => String(d.name || d.id) === String(t.document_id));
            const rawDate = t.assigned_at || t.created_at || t.creation || matchedDoc?.creation || matchedDoc?.created_at || matchedDoc?.upload_date;
            const taskDateStr = getDocDateString({ creation: rawDate }) || (matchedDoc ? getDocDateString(matchedDoc) : null);
            if (startDateFilter && (!taskDateStr || taskDateStr < startDateFilter)) return false;
            if (endDateFilter && (!taskDateStr || taskDateStr > endDateFilter)) return false;
            if (dateRangeFilter && rawDate) {
                const taskDate = new Date(rawDate);
                const now = new Date();
                if (dateRangeFilter === 'today' && taskDate.toDateString() !== now.toDateString()) return false;
                if (dateRangeFilter === 'week') {
                    const oneWeekAgo = new Date();
                    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
                    if (taskDate < oneWeekAgo) return false;
                }
                if (dateRangeFilter === 'month') {
                    const oneMonthAgo = new Date();
                    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
                    if (taskDate < oneMonthAgo) return false;
                }
            }
            return true;
        });
        if (filteredTasks.length > 0) {
            counts.approvalPending = Math.max(counts.approvalPending, filteredTasks.length);
        }

        // Total active managed documents (matches Top KPI Total Documents)
        counts.total = counts.completed + counts.processing + counts.pending + counts.failed;

        return counts;
    }, [filteredDocuments, filteredTrash, myPendingTasks, allDocuments, activeWorkspace, activeCabinetId, cabinetFilter, startDateFilter, endDateFilter, dateRangeFilter]);

    const pendingApprovalCount = useMemo(() => {
        return documentStatusCounts.approvalPending;
    }, [documentStatusCounts]);

    const pendingActivities = useMemo(() => {
        const activeCab = activeCabinetId || cabinetFilter;
        const filteredTasks = safeArray(myPendingTasks).filter(t => {
            if (!t) return false;
            if (activeWorkspace && String(t.workspace_id) !== String(activeWorkspace)) return false;
            if (activeCab) {
                const cabVal = String(activeCab);
                const taskCab = String(t.cabinet_id || t.cabinet || '');
                const matchedDoc = safeArray(allDocuments).find(d => String(d.name || d.id) === String(t.document_id));
                const docCab = String(matchedDoc?.cabinetId || matchedDoc?.cabinet_id || matchedDoc?.cabinet || '');
                const docCabName = String(matchedDoc?.cabinetName || matchedDoc?.cabinet_name || '');
                if (taskCab !== cabVal && docCab !== cabVal && docCabName !== cabVal) return false;
            }

            const matchedDoc = safeArray(allDocuments).find(d => String(d.name || d.id) === String(t.document_id));
            const rawDate = t.assigned_at || t.created_at || t.creation || matchedDoc?.creation || matchedDoc?.created_at || matchedDoc?.upload_date;
            const taskDateStr = getDocDateString({ creation: rawDate }) || (matchedDoc ? getDocDateString(matchedDoc) : null);

            if (startDateFilter) {
                if (!taskDateStr || taskDateStr < startDateFilter) return false;
            }
            if (endDateFilter) {
                if (!taskDateStr || taskDateStr > endDateFilter) return false;
            }

            if (dateRangeFilter && rawDate) {
                const taskDate = new Date(rawDate);
                const now = new Date();
                if (dateRangeFilter === 'today' && taskDate.toDateString() !== now.toDateString()) return false;
                if (dateRangeFilter === 'week') {
                    const oneWeekAgo = new Date();
                    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
                    if (taskDate < oneWeekAgo) return false;
                }
                if (dateRangeFilter === 'month') {
                    const oneMonthAgo = new Date();
                    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
                    if (taskDate < oneMonthAgo) return false;
                }
            }

            return true;
        });

        return filteredTasks.map(task => ({
            id: task.document_id,
            name: task.document_name,
            status: task.task_status,
            type: 'Approval Pending',
            assignedAt: task.assigned_at
        }));
    }, [myPendingTasks, allDocuments, activeWorkspace, activeCabinetId, cabinetFilter, startDateFilter, endDateFilter, dateRangeFilter]);

    const approvedDocuments = useMemo(() => {
        return safeArray(filteredDocuments).filter(doc => {
            const wStatus = String(doc.workflow_status || '').toLowerCase().trim();
            const runStatus = String(doc.workflow_run_status || '').toLowerCase().trim();
            const status = String(doc.status || '').toLowerCase().trim();
            return (wStatus.includes('approv') && !wStatus.includes('pending'))
                || wStatus === 'erp pending'
                || wStatus === 'completed'
                || wStatus === 'approval completed'
                || (wStatus === 'qc completed' && runStatus === 'completed')
                || status.includes('completed');
        }).map(doc => ({
            id: doc.name || doc.id,
            document_name: doc.document_name,
            cabinet_name: doc.cabinetName || 'Cabinet',
            approvedAt: doc.modified || doc.creation || doc.created_at
        })).sort((a, b) => new Date(b.approvedAt) - new Date(a.approvedAt));
    }, [filteredDocuments]);

    const threeWayMatchStats = useMemo(() => {
        const counts = {
            matched: 0,
            mismatched: 0,
            notInitiated: 0,
            total: 0
        };
        const items = [];

        safeArray(filteredDocuments).forEach(doc => {
            const status = String(doc.matching_status || '').toLowerCase();
            if (status === 'matched') {
                counts.matched += 1;
                counts.total += 1;
                items.push(doc);
            } else if (status === 'mismatched') {
                counts.mismatched += 1;
                counts.total += 1;
                items.push(doc);
            } else {
                counts.notInitiated += 1;
            }
        });

        return { ...counts, items };
    }, [filteredDocuments]);

    const threeWayDetailedCounts = useMemo(() => {
        let matched = 0;
        let partialMatch = 0;
        let mismatched = 0;
        let poNotFound = 0;
        let grnNotFound = 0;

        safeArray(filteredDocuments).forEach(doc => {
            const cabKey = String(doc.cabinetId || doc.cabinet_id || doc.cabinet || doc.cabinetName || '').toLowerCase();
            const isThreeWayEnabled = doc.enable_three_way_matching ??
                cabinetMetaMap[cabKey]?.enable_three_way_matching ??
                cabinetMetaMap[String(doc.cabinet_id || doc.cabinet)]?.enable_three_way_matching;

            // Only count invoices from cabinets that have 3-way matching enabled
            if (!isThreeWayEnabled) return;

            const raw = String(doc.matching_status || '').trim();
            const status = raw.toLowerCase();

            if (status === 'matched') {
                matched++;
            } else if (status === 'partial match' || status === 'partial') {
                partialMatch++;
            } else if (status === 'mismatch' || status === 'mismatched') {
                mismatched++;
            } else if (status === 'po not found') {
                poNotFound++;
            } else if (status === 'grn not found') {
                grnNotFound++;
            }
            // Invoices not evaluated or in non-matching cabinets are excluded per user alignment
        });

        const totalAll = matched + partialMatch + mismatched + poNotFound + grnNotFound;
        const evaluatedTotal = totalAll;
        const issuesPending = totalAll - matched;

        return {
            matched,
            partialMatch,
            mismatched,
            poNotFound,
            grnNotFound,
            totalAll,
            evaluatedTotal,
            issuesPending,
        };
    }, [filteredDocuments, cabinetMetaMap]);

    const threeWayMatchRate = useMemo(() => {
        if (!threeWayDetailedCounts.totalAll) return 0;
        return threeWayDetailedCounts.matched / threeWayDetailedCounts.totalAll;
    }, [threeWayDetailedCounts]);

    const threeWayListItems = useMemo(() => [
        {
            name: 'All Invoices',
            value: threeWayDetailedCounts.totalAll,
            dotColor: '#6366f1',
            badgeBg: 'bg-indigo-50 text-indigo-700 border border-indigo-100/80',
        },
        {
            name: 'Matched (100% Agreement)',
            value: threeWayDetailedCounts.matched,
            dotColor: '#10b981',
            badgeBg: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
        },
        {
            name: 'Partial Match',
            value: threeWayDetailedCounts.partialMatch,
            dotColor: '#3b82f6',
            badgeBg: 'bg-blue-50 text-blue-700 border border-blue-100',
        },
        {
            name: 'Mismatched (Variance)',
            value: threeWayDetailedCounts.mismatched,
            dotColor: '#ef4444',
            badgeBg: 'bg-rose-50 text-rose-700 border border-rose-100',
        },
        {
            name: 'PO Not Found',
            value: threeWayDetailedCounts.poNotFound,
            dotColor: '#f59e0b',
            badgeBg: 'bg-amber-50 text-amber-700 border border-amber-100',
        },
        {
            name: 'GRN Not Found',
            value: threeWayDetailedCounts.grnNotFound,
            dotColor: '#8b5cf6',
            badgeBg: 'bg-purple-50 text-purple-700 border border-purple-100',
        },
    ], [threeWayDetailedCounts]);

    const threeWaySegments = useMemo(() => [
        {
            key: 'matched',
            name: 'Matched',
            label: 'Matched',
            value: threeWayDetailedCounts.matched,
            color: '#10b981',
        },
        {
            key: 'partialMatch',
            name: 'Partial Match',
            label: 'Partial Match',
            value: threeWayDetailedCounts.partialMatch,
            color: '#3b82f6',
        },
        {
            key: 'mismatched',
            name: 'Mismatched',
            label: 'Mismatched',
            value: threeWayDetailedCounts.mismatched,
            color: '#ef4444',
        },
        {
            key: 'poNotFound',
            name: 'PO Not Found',
            label: 'PO Not Found',
            value: threeWayDetailedCounts.poNotFound,
            color: '#f59e0b',
        },
        {
            key: 'grnNotFound',
            name: 'GRN Not Found',
            label: 'GRN Not Found',
            value: threeWayDetailedCounts.grnNotFound,
            color: '#8b5cf6',
        },
    ], [threeWayDetailedCounts]);

    const workflowHorizontalChartData = useMemo(() => {
        let pending = 0;
        let approved = 0;
        let rejected = 0;

        safeArray(filteredDocuments).forEach(doc => {
            const cabKey = String(doc.cabinetId || doc.cabinet_id || doc.cabinet || doc.cabinetName || '').toLowerCase();
            const hasWf = doc.hasActiveWorkflow ??
                cabinetMetaMap[cabKey]?.hasActiveWorkflow ??
                cabinetMetaMap[String(doc.cabinet_id || doc.cabinet)]?.hasActiveWorkflow;

            // Only count documents from cabinets that have an active published workflow
            if (!hasWf) return;

            const wStatus = String(doc.workflow_status || '').toLowerCase().trim();

            if (wStatus.includes('approval pending') || wStatus.includes('pending approval') || wStatus === 'under review' || wStatus === 'pending' || wStatus.includes('pending')) {
                pending++;
            } else if (
                wStatus.includes('erp pending') ||
                wStatus === 'approved' ||
                wStatus.includes('pushed') ||
                wStatus.includes('push') ||
                wStatus.includes('sync') ||
                wStatus.includes('completed') ||
                wStatus === 'approval completed'
            ) {
                approved++;
            } else if (wStatus.includes('reject')) {
                rejected++;
            }
        });

        return [
            { name: 'Pending', value: pending, color: '#8b5cf6', dotColor: '#f59e0b', badgeBg: 'bg-amber-50 text-amber-700 border border-amber-200/70' },
            { name: 'Approved', value: approved, color: '#8b5cf6', dotColor: '#10b981', badgeBg: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70' },
            { name: 'Rejected', value: rejected, color: '#8b5cf6', dotColor: '#ef4444', badgeBg: 'bg-rose-50 text-rose-700 border border-rose-200/70' },
        ];
    }, [filteredDocuments, cabinetMetaMap]);

    const threeWayRecentList = useMemo(() => {
        if (threeWayMatchStats.items && threeWayMatchStats.items.length > 0) {
            return threeWayMatchStats.items.slice(0, 3);
        }
        return safeArray(filteredDocuments).slice(0, 3);
    }, [threeWayMatchStats.items, filteredDocuments]);

    const threeWayTableDocs = useMemo(() => {
        if (threeWayMatchStats.items && threeWayMatchStats.items.length > 0) {
            return threeWayMatchStats.items.slice(0, 8).map((d, i) => ({
                id: d.id || d.name || `match-doc-${i}`,
                name: d.name || d.id || `match-doc-${i}`,
                document_name: d.document_name || d.name || `Document_${i + 1}`,
                po_number: d.po_number || d.purchase_order || '—',
                matching_status: d.matching_status || 'matched',
                variance_amount: d.variance_amount || (String(d.matching_status).toLowerCase() === 'mismatched' ? '—' : '₹0.00'),
            }));
        }
        return safeArray(filteredDocuments).slice(0, 8).map((d, i) => ({
            id: d.id || d.name || `match-doc-${i}`,
            name: d.name || d.id || `match-doc-${i}`,
            document_name: d.document_name || d.name || `Document_${i + 1}`,
            po_number: d.po_number || d.purchase_order || '—',
            matching_status: d.matching_status || (d.workflow_status || 'pending'),
            variance_amount: d.variance_amount || '₹0.00',
        }));
    }, [threeWayMatchStats, filteredDocuments]);

    const totalStorageMb = useMemo(() => {
        return safeArray(filteredDocuments).reduce((sum, d) => {
            const roundedSize = Math.round(Number(d.file_size_mb || 0) * 100) / 100;
            return sum + roundedSize;
        }, 0);
    }, [filteredDocuments]);

    const processingDocsCount = useMemo(() => {
        return safeArray(filteredDocuments).filter(d => {
            const aiStatus = String(d.ai_status || '').toLowerCase();
            return aiStatus === 'pending' || aiStatus === 'processing';
        }).length;
    }, [filteredDocuments]);

    const filteredCabinets = useMemo(() => {
        return safeArray(cabinets).filter(cab => {
            if (!cab) return false;
            const name = String(cab.cabinet_name || cab.name || '').toLowerCase();
            const desc = String(cab.description || '').toLowerCase();
            const q = String(searchQuery || '').toLowerCase();
            return name.includes(q) || desc.includes(q);
        });
    }, [cabinets, searchQuery]);

    const autocompleteSuggestions = useMemo(() => {
        if (!searchQuery) return [];
        const suggestions = [];
        const q = String(searchQuery || '').toLowerCase();

        safeArray(cabinets).forEach(cab => {
            if (!cab) return;
            const name = String(cab.cabinet_name || cab.name || '').toLowerCase();
            if (name.includes(q)) {
                suggestions.push({
                    id: cab.name,
                    title: cab.cabinet_name || cab.name,
                    subtitle: 'Cabinet',
                    type: 'cabinet',
                    action: () => handleSetActiveCabinetId(cab.name)
                });
            }
        });

        safeArray(workspaces).forEach(ws => {
            if (!ws) return;
            const name = String(ws.workspace_name || ws.name || '').toLowerCase();
            if (name.includes(q)) {
                suggestions.push({
                    id: ws.name,
                    title: ws.workspace_name || ws.name,
                    subtitle: 'Workspace',
                    type: 'workspace',
                    action: () => { navigate('/workspaces'); }
                });
            }
        });

        safeArray(allDocuments).forEach(doc => {
            if (!doc) return;
            const docName = String(doc.document_name || doc.name || '').toLowerCase();
            const tagsStr = String(doc.tags || '').toLowerCase();
            if (docName.includes(q) || tagsStr.includes(q)) {
                suggestions.push({
                    id: doc.name || doc.id,
                    title: doc.document_name || doc.name,
                    subtitle: `Document · Cabinet: ${doc.cabinetName || 'Cabinet'}`,
                    type: 'document',
                    action: () => handleDocumentView(doc)
                });
            }
        });

        return suggestions.slice(0, 8);
    }, [searchQuery, cabinets, workspaces, allDocuments, navigate]);

    const bookmarkedDocuments = useMemo(() => {
        const q = String(bookmarkSearch || '').toLowerCase();
        const activeCab = activeCabinetId || cabinetFilter;
        return safeArray(allDocuments)
            .filter(d => d && safeArray(bookmarks).includes(d.name))
            .filter(d => {
                if (!activeCab) return true;
                const docCab = String(d.cabinet?.name || d.cabinet || d.cabinet_id || '');
                const docCabName = String(d.cabinetName || d.cabinet_name || '');
                const filterVal = String(activeCab);
                return docCab === filterVal || docCabName === filterVal;
            })
            .filter(d => {
                const docDateStr = getDocDateString(d);
                if (startDateFilter) {
                    if (!docDateStr || docDateStr < startDateFilter) return false;
                }
                if (endDateFilter) {
                    if (!docDateStr || docDateStr > endDateFilter) return false;
                }
                if (dateRangeFilter) {
                    const docDate = new Date(d.creation || d.created_at || d.upload_date);
                    const now = new Date();
                    if (dateRangeFilter === 'today') {
                        if (docDate.toDateString() !== now.toDateString()) return false;
                    } else if (dateRangeFilter === 'week') {
                        const oneWeekAgo = new Date();
                        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
                        if (docDate < oneWeekAgo) return false;
                    } else if (dateRangeFilter === 'month') {
                        const oneMonthAgo = new Date();
                        oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
                        if (docDate < oneMonthAgo) return false;
                    }
                }
                return true;
            })
            .filter(d => String(d.document_name || d.name || '').toLowerCase().includes(q));
    }, [allDocuments, bookmarks, bookmarkSearch, activeCabinetId, cabinetFilter, startDateFilter, endDateFilter, dateRangeFilter]);

    const recentlyViewedDocuments = useMemo(() => {
        const safeRecent = safeArray(recentlyViewed).filter(Boolean);
        const recentMap = new Map(safeRecent.map(r => [r?.id || r?.name, r]));
        const q = String(recentSearch || '').toLowerCase();

        return safeArray(allDocuments)
            .filter(d => d && recentMap.has(d.name))
            .filter(d => String(d.document_name || d.name || '').toLowerCase().includes(q))
            .map(d => ({
                ...d,
                viewedAt: recentMap.get(d.name)?.viewedAt || d.modified || d.creation || new Date().toISOString()
            }))
            .sort((a, b) => new Date(b.viewedAt || 0) - new Date(a.viewedAt || 0));
    }, [allDocuments, recentlyViewed, recentSearch]);

    const cabinetStats = useMemo(() => {
        if (!activeCabinetId) return null;

        const cab = cabinets.find(c => String(c.name) === String(activeCabinetId) || String(c.cabinet_name) === String(activeCabinetId));
        const targetCabId = String(activeCabinetId).toLowerCase();
        const cabDocs = allDocuments.filter(d => {
            if (!d) return false;
            const docCab = String(d.cabinet?.name || d.cabinet || d.cabinet_id || '').toLowerCase();
            const docCabName = String(d.cabinetName || d.cabinet_name || '').toLowerCase();
            if (docCab !== targetCabId && docCabName !== targetCabId) return false;

            const docDateStr = getDocDateString(d);
            if (startDateFilter && (!docDateStr || docDateStr < startDateFilter)) return false;
            if (endDateFilter && (!docDateStr || docDateStr > endDateFilter)) return false;
            return true;
        });

        const totalDocs = cabDocs.length;
        const myDocs = cabDocs.filter(d => d.owner === user?.email).length;
        const checkedOut = cabDocs.filter(d => checkedOutDocs.includes(d.name));

        const now = new Date();
        const tenDaysFromNow = new Date();
        tenDaysFromNow.setDate(now.getDate() + 10);

        const expiringIn10Days = cabDocs.filter(d => {
            if (!d.creation) return false;
            const createDate = new Date(d.creation);
            const expiryDate = new Date(createDate.setFullYear(createDate.getFullYear() + 1));
            return expiryDate > now && expiryDate <= tenDaysFromNow;
        });

        // Detailed Expiry table categorizer (matches Reference Image 2)
        const expiryPeriods = {
            today: 0,
            thisWeek: 0,
            next7Days: 0,
            thisMonth: 0
        };

        const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
        const endOfToday = new Date(); endOfToday.setHours(23, 59, 59, 999);
        const startOfWeek = new Date(); startOfWeek.setDate(now.getDate() - now.getDay());
        const endOfWeek = new Date(); endOfWeek.setDate(startOfWeek.getDate() + 6);
        const next7DaysEnd = new Date(); next7DaysEnd.setDate(now.getDate() + 7);
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

        cabDocs.forEach(d => {
            if (!d.creation) return;
            const createDate = new Date(d.creation);
            const expiryDate = new Date(createDate.setFullYear(createDate.getFullYear() + 1));

            if (expiryDate >= startOfToday && expiryDate <= endOfToday) expiryPeriods.today += 1;
            if (expiryDate >= startOfWeek && expiryDate <= endOfWeek) expiryPeriods.thisWeek += 1;
            if (expiryDate >= now && expiryDate <= next7DaysEnd) expiryPeriods.next7Days += 1;
            if (expiryDate >= startOfMonth && expiryDate <= endOfMonth) expiryPeriods.thisMonth += 1;
        });

        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthlyDocs = months.map(m => ({ month: m, count: 0, size: 0 }));

        cabDocs.forEach(d => {
            if (!d?.creation) return;
            const date = new Date(d.creation);
            if (!isNaN(date.getTime()) && date.getFullYear() === new Date().getFullYear()) {
                const mIdx = date.getMonth();
                if (monthlyDocs[mIdx]) {
                    monthlyDocs[mIdx].count += 1;
                    monthlyDocs[mIdx].size += Number(d.file_size_mb || 0);
                }
            }
        });

        const activeEvents = cabDocs.map((doc) => {
            const createTime = doc?.creation;
            const validCreateTime = createTime && !isNaN(new Date(createTime).getTime()) ? new Date(createTime) : new Date();
            const docTitle = doc?.document_name || doc?.name || 'Document';

            const events = [
                { id: doc?.name, user: doc?.owner || 'System', action: `Uploaded Document: "${docTitle}"`, time: validCreateTime.toISOString(), color: 'bg-blue-600' },
                { id: doc?.name, user: 'AI Engine', action: `Extraction Completed: "${docTitle}"`, time: new Date(validCreateTime.getTime() + 10000).toISOString(), color: 'bg-indigo-600' },
            ];
            // If the document has been modified/edited (indicated by modified_by and updated_at)
            if (doc?.modified_by && doc?.updated_at && !isNaN(new Date(doc.updated_at).getTime()) && new Date(doc.updated_at).getTime() > validCreateTime.getTime() + 5000) {
                events.push({ id: doc.name, user: doc.modified_by, action: `Modified metadata: "${docTitle}"`, time: doc.updated_at, color: 'bg-amber-500' });
            }
            return events;
        }).flat();

        const cabTrash = trashDocuments.filter(d => {
            if (!d) return false;
            const docCab = String(d.cabinet?.name || d.cabinet || d.cabinet_id || '').toLowerCase();
            const docCabName = String(d.cabinetName || d.cabinet_name || '').toLowerCase();
            if (docCab !== targetCabId && docCabName !== targetCabId) return false;
            if (startDateFilter) {
                const docDate = new Date(d.created_at || d.creation);
                const start = new Date(startDateFilter + 'T00:00:00');
                if (docDate < start) return false;
            }
            if (endDateFilter) {
                const docDate = new Date(d.created_at || d.creation);
                const end = new Date(endDateFilter + 'T23:59:59');
                if (docDate > end) return false;
            }
            return true;
        });
        const trashEvents = cabTrash.map(d => {
            const createTime = d?.created_at || d?.creation;
            const validCreateTime = createTime && !isNaN(new Date(createTime).getTime()) ? new Date(createTime) : new Date();
            const docTitle = d?.document_name || d?.name || 'Document';

            const trashedTime = d?.trashed_at || d?.updated_at || d?.created_at || new Date().toISOString();

            const events = [
                { id: d?.name, user: d?.owner || 'System', action: `Uploaded Document: "${docTitle}"`, time: validCreateTime.toISOString(), color: 'bg-blue-600' },
                { id: d?.name, user: 'AI Engine', action: `Extraction Completed: "${docTitle}"`, time: new Date(validCreateTime.getTime() + 10000).toISOString(), color: 'bg-indigo-600' },
                {
                    id: d?.name,
                    user: d?.owner || 'System',
                    action: `Trashed Document: "${docTitle}"`,
                    time: trashedTime,
                    color: 'bg-red-500'
                }
            ];
            return events;
        }).flat();

        const seenActions = new Set();
        const timelineEvents = [...activeEvents, ...trashEvents]
            .filter(e => e.time && !isNaN(new Date(e.time).getTime()))
            .sort((a, b) => new Date(b.time) - new Date(a.time))
            .filter(e => {
                const uniqKey = `${e.id || ''}-${e.action}`;
                if (seenActions.has(uniqKey)) {
                    return false;
                }
                seenActions.add(uniqKey);
                return true;
            })
            .slice(0, 50);


        // Extraction & Matching Stats for cabinet
        const documentsExtractedCount = cabDocs.filter(d => {
            const aiSt = String(d.ai_status || '').toLowerCase();
            const wfSt = String(d.workflow_status || d.status || '').toLowerCase();
            if (aiSt === 'failed' || wfSt === 'failed') return false;
            const hasExt = Boolean(d.extraction_data || d.extracted_data || d.extracted_json || d.metadata);
            return hasExt || aiSt === 'completed' || wfSt.includes('completed') || wfSt.includes('done') || wfSt.includes('extracted') || wfSt.includes('verified') || d.is_verified;
        }).length;

        const extractionFailedCount = cabDocs.filter(d => {
            const aiSt = String(d.ai_status || '').toLowerCase();
            const wfSt = String(d.workflow_status || d.status || '').toLowerCase();
            return aiSt === 'failed' || wfSt === 'failed';
        }).length;

        const matchingFailedCount = cabDocs.filter(d => {
            const aiSt = String(d.ai_status || '').toLowerCase();
            const wfSt = String(d.workflow_status || d.status || '').toLowerCase();
            if (aiSt === 'failed' || wfSt === 'failed') return false;
            const ms = String(d.matching_status || d.match_status || d.three_way_match_status || '').toLowerCase();
            return ms === 'mismatched' || ms === 'mismatch' || ms.includes('fail') || ms.includes('not found') || ms.includes('discrepancy');
        }).length;

        const matchingSuccessCount = cabDocs.filter(d => {
            const ms = String(d.matching_status || d.match_status || d.three_way_match_status || '').toLowerCase();
            return ms === 'matched' || ms === 'success';
        }).length;

        const lowRiskCount = cabDocs.filter(d => {
            const rs = String(d.risk_status || d.fraud_risk || '').toLowerCase();
            return rs === 'low' || rs.includes('warning');
        }).length;

        return {
            cabinet: cab,
            documents: cabDocs,
            totalDocs,
            myDocs,
            documentsExtractedCount,
            extractionFailedCount,
            matchingFailedCount,
            matchingSuccessCount,
            lowRiskCount,
            expiringIn10Days: expiringIn10Days.length,
            expiryPeriods,
            checkedOutCount: checkedOut.length,
            checkedOutList: checkedOut.filter(d => String(d?.document_name || d?.name || '').toLowerCase().includes(String(checkoutSearch || '').toLowerCase())),
            monthlyDocs,
            timelineEvents,
            storageUsed: cabDocs.reduce((sum, d) => {
                const roundedSize = Math.round(Number(d.file_size_mb || 0) * 100) / 100;
                return sum + roundedSize;
            }, 0)
        };
    }, [activeCabinetId, cabinets, allDocuments, checkedOutDocs, user, checkoutSearch, startDateFilter, endDateFilter, trashDocuments]);

    const paginatedCabinets = useMemo(() => {
        const startIdx = (cabinetPage - 1) * cabinetPageSize;
        const sourceList = customCabinetOrder.length > 0 ? customCabinetOrder : filteredCabinets;
        return sourceList.slice(startIdx, startIdx + cabinetPageSize);
    }, [filteredCabinets, customCabinetOrder, cabinetPage]);

    const totalCabinetPages = Math.ceil(filteredCabinets.length / cabinetPageSize);

    // ---------------------------------------------------------
    // REAL-DATA CHART ADAPTERS (Zero mock/fake data)
    // ---------------------------------------------------------
    const cabinetChartData = useMemo(() => {
        return filteredCabinets.map(cab => ({
            name: cab.cabinet_name || cab.name,
            files: Number(cab.file_count || 0),
            storageMb: Math.round(Number(cab.storage_used || 0) * 10) / 10
        })).slice(0, 8);
    }, [filteredCabinets]);

    const threeWayMatchChartData = useMemo(() => [
        { name: 'Matched', value: threeWayMatchStats.matched, color: '#10b981' },
        { name: 'Mismatched', value: threeWayMatchStats.mismatched, color: '#f43f5e' },
        { name: 'Pending / Other', value: threeWayMatchStats.notInitiated, color: '#94a3b8' }
    ].filter(item => item.value > 0), [threeWayMatchStats]);

    const documentStatusChartData = useMemo(() => [
        { name: 'Processing', key: 'processing', value: documentStatusCounts.processing, color: '#3b82f6' },
        { name: 'Failed', key: 'failed', value: documentStatusCounts.failed, color: '#ef4444' },
        { name: 'Extracted', key: 'extracted', value: documentStatusCounts.extracted, color: '#8b5cf6' },
        { name: 'Approval Pending', key: 'approvalPending', value: documentStatusCounts.approvalPending, color: '#f59e0b' },
        { name: 'ERP Pending', key: 'erpPending', value: documentStatusCounts.erpPending, color: '#6366f1' },
        { name: 'ERP Pushed', key: 'erpPushed', value: documentStatusCounts.erpPushed || documentStatusCounts.erpSynced, color: '#10b981' }
    ].filter(item => item.value > 0), [documentStatusCounts]);

    const cabinetStatusChartData = useMemo(() => {
        const sourceCabinets = (filteredCabinets && filteredCabinets.length > 0) ? filteredCabinets : (cabinets || []);
        return (sourceCabinets || []).map(cab => {
            const cName = String(cab?.cabinet_name || cab?.name || 'Cabinet');
            const cabDocs = (allDocuments || []).filter(d => {
                if (!d) return false;
                const dCab = String(d.cabinet || d.cabinet_id || d.cabinet_name || '').toLowerCase();
                return dCab === String(cab?.name || '').toLowerCase() || dCab === cName.toLowerCase();
            });

            let extracted = 0;
            let processing = 0;
            let failed = 0;

            cabDocs.forEach(d => {
                if (!d) return;
                const aiStatus = String(d.ai_status || '').toLowerCase();
                const wStatus = String(d.workflow_status || '').toLowerCase();
                const status = String(d.status || '').toLowerCase();

                if (aiStatus.includes('fail') || aiStatus.includes('error') || status.includes('fail') || status.includes('error')) {
                    failed += 1;
                } else if (aiStatus === 'processing' || status.includes('process') || aiStatus === 'pending') {
                    processing += 1;
                } else {
                    extracted += 1;
                }
            });

            return {
                name: cName,
                displayName: cName.length > 14 ? cName.slice(0, 12) + '..' : cName,
                extracted,
                processing,
                failed,
                total: cabDocs.length || Number(cab?.file_count || 0)
            };
        });
    }, [filteredCabinets, cabinets, allDocuments]);

    const documentStatusBarData = useMemo(() => [
        { name: 'All Statuses', label: 'All Statuses', shortName: 'All', value: documentStatusCounts.total || 0, color: '#6366f1', icon: Layers },
        { name: 'Completed', label: 'Completed', shortName: 'Completed', value: documentStatusCounts.completed || 0, color: '#10b981', icon: CheckCircle2 },
        { name: 'Processing', label: 'Processing', shortName: 'Processing', value: documentStatusCounts.processing || 0, color: '#3b82f6', icon: RefreshCw },
        { name: 'Pending', label: 'Pending', shortName: 'Pending', value: documentStatusCounts.pending || 0, color: '#f59e0b', icon: Clock },
        { name: 'Failed', label: 'Failed', shortName: 'Failed', value: documentStatusCounts.failed || 0, color: '#ef4444', icon: XCircle },
        { name: 'Deleted / Trashed', label: 'Deleted / Trashed', shortName: 'Deleted', value: documentStatusCounts.deleted || 0, color: '#64748b', icon: Trash2 }
    ], [documentStatusCounts]);

    const normalViewItems = useMemo(() => [
        {
            name: 'All Statuses',
            value: documentStatusCounts.total || 0,
            dotColor: '#6366f1',
            badgeBg: 'bg-indigo-50 text-indigo-700 border border-indigo-100/80'
        },
        {
            name: 'Completed',
            value: documentStatusCounts.completed || 0,
            dotColor: '#10b981',
            badgeBg: 'bg-emerald-50 text-emerald-700 border border-emerald-100/80'
        },
        {
            name: 'Processing',
            value: documentStatusCounts.processing || 0,
            dotColor: '#3b82f6',
            badgeBg: 'bg-blue-50 text-blue-700 border border-blue-100/80'
        },
        {
            name: 'Pending',
            value: documentStatusCounts.pending || 0,
            dotColor: '#f59e0b',
            badgeBg: 'bg-amber-50 text-amber-700 border border-amber-100/80'
        },
        {
            name: 'Failed',
            value: documentStatusCounts.failed || 0,
            dotColor: '#ef4444',
            badgeBg: 'bg-rose-50 text-rose-700 border border-rose-100/80'
        },
        {
            name: 'Deleted / Trashed',
            value: documentStatusCounts.deleted || 0,
            dotColor: '#64748b',
            badgeBg: 'bg-slate-100 text-slate-700 border border-slate-200/80'
        }
    ], [documentStatusCounts]);

    const recentlyViewedChartData = useMemo(() => {
        const cabMap = {};
        recentlyViewedDocuments.forEach(doc => {
            const cName = doc.cabinetName || 'Cabinet';
            cabMap[cName] = (cabMap[cName] || 0) + 1;
        });
        return Object.entries(cabMap).map(([name, count]) => ({ name, count }));
    }, [recentlyViewedDocuments]);

    const pendingActivitiesChartData = useMemo(() => {
        const typeMap = {};
        pendingActivities.forEach(act => {
            const type = act.type || 'Approval';
            typeMap[type] = (typeMap[type] || 0) + 1;
        });
        return Object.entries(typeMap).map(([name, count]) => ({ name, count }));
    }, [pendingActivities]);

    const approvedDocsChartData = useMemo(() => {
        const cabMap = {};
        approvedDocuments.forEach(doc => {
            const cName = doc.cabinet_name || 'Cabinet';
            cabMap[cName] = (cabMap[cName] || 0) + 1;
        });
        return Object.entries(cabMap).map(([name, count]) => ({ name, count })).slice(0, 8);
    }, [approvedDocuments]);


    const getDocExtractionObj = (doc) => {
        if (!doc) return null;
        const raw = doc.extraction_data || doc.extracted_data || doc.extracted_json || doc.metadata;
        if (!raw) return null;
        try {
            let parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (parsed && typeof parsed === 'object' && typeof parsed.text === 'string') {
                try {
                    let rawText = parsed.text;
                    if (rawText.includes('```json')) {
                        rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
                    } else if (rawText.includes('```')) {
                        rawText = rawText.replace(/```/g, '').trim();
                    }
                    parsed = JSON.parse(rawText);
                } catch {}
            }
            if (parsed && typeof parsed === 'object' && 'scanify_document' in parsed) {
                const inner = parsed.scanify_document;
                if (inner && inner.extracted_json) {
                    try {
                        parsed = typeof inner.extracted_json === 'string' ? JSON.parse(inner.extracted_json) : inner.extracted_json;
                    } catch {}
                }
            }
            if (parsed && typeof parsed === 'object') {
                if (Array.isArray(parsed.documents) && parsed.documents.length > 0) return parsed.documents[0];
                if (Array.isArray(parsed) && parsed.length > 0) return parsed[0];
                return parsed;
            }
        } catch {}
        return null;
    };

    const getDocTotalAmount = (doc) => {
        if (!doc) return '—';
        const direct = doc.total_amount ?? doc.totalAmount ?? doc.amount ?? doc.net_amount ?? doc.invoice_amount ?? doc.total;
        if (direct !== undefined && direct !== null && direct !== '') {
            const num = Number(String(direct).replace(/,/g, ''));
            if (!isNaN(num)) return num.toLocaleString();
        }
        const ext = getDocExtractionObj(doc);
        if (ext) {
            const val = ext.total_amount ?? ext.totalAmount ?? ext.total ?? ext.net_amount ?? ext.invoice_total ?? ext.grand_total ?? ext.amount ?? ext.subtotal ?? ext.header?.total_amount ?? ext.header?.grand_total;
            if (val !== undefined && val !== null && val !== '') {
                const num = Number(String(val).replace(/,/g, ''));
                if (!isNaN(num)) return num.toLocaleString();
                return String(val);
            }
            const items = Array.isArray(ext.line_items) ? ext.line_items : (Array.isArray(ext.lineItems) ? ext.lineItems : (Array.isArray(ext.items) ? ext.items : null));
            if (Array.isArray(items) && items.length > 0) {
                const itemSum = items.reduce((sum, it) => {
                    const itemAmt = Number(String(it.total_amount || it.amount || it.line_total || it.lineTotal || 0).replace(/,/g, ''));
                    return sum + (isNaN(itemAmt) ? 0 : itemAmt);
                }, 0);
                if (itemSum > 0) return itemSum.toLocaleString();
            }
        }
        return '—';
    };

    const getDocInvoiceNumber = (doc) => {
        if (!doc) return '—';
        const direct = doc.invoice_number || doc.invoice_no || doc.invoiceno || doc.purchase_order;
        if (direct) return direct;
        const ext = getDocExtractionObj(doc);
        if (ext) {
            const val = ext.invoice_number || ext.invoice_no || ext.invoiceNo || ext.invoice_id || ext.invoiceno || ext.header?.invoice_no || ext.header?.invoice_number || ext.po_number || ext.purchase_order;
            if (val) return val;
        }
        return doc.name || '—';
    };

    const getDocumentDisplayStatus = useCallback((doc) => {
        if (!doc) return 'QC Completed';
        const rawWfStatus = String(doc.workflow_status || doc.status || doc.ai_status || '').trim();
        const wfLower = rawWfStatus.toLowerCase();
        const aiLower = String(doc.ai_status || '').toLowerCase();
        const isVerified = Boolean(doc.is_verified);
        const isApprovedOrDone = isVerified ||
            wfLower === 'approved' ||
            wfLower === 'approval completed' ||
            wfLower === 'qc completed' ||
            wfLower === 'qc done' ||
            wfLower === 'erp pending' ||
            (wfLower.includes('approv') && !wfLower.includes('pending'));

        if (aiLower === 'failed' || wfLower === 'failed') {
            return 'Failed';
        } else if (wfLower === 'completed' || wfLower.includes('erp pushed') || wfLower.includes('erp synced')) {
            return 'Completed';
        } else if (!isApprovedOrDone && (wfLower === 'pending approval' || wfLower.includes('pending approval') || wfLower.includes('waiting') || (wfLower.includes('pending') && !wfLower.includes('qc')))) {
            return 'Pending Approval';
        } else {
            return 'QC Completed';
        }
    }, []);

    const getDocumentMatchStatusInfo = useCallback((doc) => {
        const rawMatch = String(doc?.matching_status || doc?.match_status || doc?.three_way_match_status || '').trim();
        const matchLower = rawMatch.toLowerCase();
        const isSuccess = matchLower === 'matched' || matchLower === 'success';
        const isMismatch = matchLower === 'mismatched' || matchLower === 'mismatch' || matchLower.includes('fail') || matchLower.includes('not found') || matchLower.includes('discrepancy');
        const displayMatchStatus = rawMatch || (doc?.ai_status === 'processing' ? 'Processing' : 'Pending');
        return {
            text: displayMatchStatus,
            raw: rawMatch,
            lower: matchLower,
            isSuccess,
            isMismatch
        };
    }, []);

    const filteredTableDocuments = useMemo(() => {
        return safeArray(cabinetStats?.documents).filter(doc => {
            if (!doc) return false;

            // Search by document, invoice, status...
            if (checkoutSearch.trim()) {
                const term = checkoutSearch.toLowerCase();
                const docName = String(doc.document_name || doc.name || '').toLowerCase();
                const inv = String(getDocInvoiceNumber(doc) || '').toLowerCase();
                const matchInfo = getDocumentMatchStatusInfo(doc);
                const dispSt = getDocumentDisplayStatus(doc).toLowerCase();
                if (!docName.includes(term) && !inv.includes(term) && !matchInfo.text.toLowerCase().includes(term) && !dispSt.includes(term)) {
                    return false;
                }
            }

            // Status Filter
            if (statusFilter) {
                const dispSt = getDocumentDisplayStatus(doc);
                if (dispSt.toLowerCase() !== statusFilter.toLowerCase()) {
                    return false;
                }
            }

            // Matching Status Filter
            if (matchingStatusFilter) {
                const matchInfo = getDocumentMatchStatusInfo(doc);
                const mFilter = matchingStatusFilter.toLowerCase();
                if (mFilter === 'matched') {
                    if (!matchInfo.isSuccess) return false;
                } else if (mFilter === 'mismatch' || mFilter === 'mismatched' || mFilter.includes('discrepancy')) {
                    if (!matchInfo.isMismatch) return false;
                } else if (mFilter === 'po not found') {
                    if (!matchInfo.lower.includes('po not found')) return false;
                } else if (mFilter === 'grn not found') {
                    if (!matchInfo.lower.includes('grn not found')) return false;
                } else if (mFilter === 'pending') {
                    if (!matchInfo.lower.includes('pending') && !matchInfo.lower.includes('processing') && matchInfo.raw) return false;
                } else {
                    if (!matchInfo.lower.includes(mFilter)) return false;
                }
            }

            return true;
        });
    }, [cabinetStats?.documents, checkoutSearch, statusFilter, matchingStatusFilter, getDocumentDisplayStatus, getDocumentMatchStatusInfo]);

    const totalDocPages = Math.max(1, Math.ceil(filteredTableDocuments.length / docListPageSize));
    const paginatedTableDocuments = useMemo(() => {
        const start = (docListPage - 1) * docListPageSize;
        return filteredTableDocuments.slice(start, start + docListPageSize);
    }, [filteredTableDocuments, docListPage, docListPageSize]);

    // Reset pagination to first page when search, filters, or active cabinet change
    useEffect(() => {
        setDocListPage(1);
    }, [checkoutSearch, statusFilter, matchingStatusFilter, startDateFilter, endDateFilter, activeCabinetId]);

    const handleOpenFilters = () => {
        setFilterDrawerOpen(true);
    };

    const handleApplyFilters = () => { setFilterDrawerOpen(false); };

    const todayStr = new Date().toISOString().split('T')[0];

    const handleSyncClick = useCallback(async () => {
        if (isSyncing || refreshing) return;
        setIsSyncing(true);
        setSyncRotation(prev => prev + 360);
        const minSpin = new Promise(resolve => setTimeout(resolve, 850));
        try {
            await Promise.all([loadData(true), minSpin]);
        } finally {
            setIsSyncing(false);
        }
    }, [isSyncing, refreshing, loadData]);

    const handleResetFilters = () => {
        setMatchingStatusFilter('');
        setCabinetFilter('');
        setDateRangeFilter('');
        setStatusFilter('');
        setTagsFilter('');
        setCreatedByFilter('');
        setStartDateFilter('');
        setEndDateFilter('');
        setSearchQuery('');
        setFilterDrawerOpen(false);
        handleSyncClick();
    };

    const renderDocumentStatusCard = () => (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col justify-between h-full min-h-0 overflow-hidden">
                <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center border border-teal-100">
                            <FileText size={16} />
                        </div>
                        <div>
                            <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">Document Status</h3>
                            <p className="text-[10px] text-slate-400 font-semibold">
                                {activeCabinetId ? (
                                    <span>Cabinet: <strong className="text-slate-600 font-bold">{activeCabinetName}</strong></span>
                                ) : cabinetFilter ? (
                                    <span>Cabinet: <strong className="text-slate-600 font-bold">{cabinets.find(c => String(c.name) === String(cabinetFilter))?.cabinet_name || cabinetFilter}</strong></span>
                                ) : (
                                    <span>Aggregated across all cabinets</span>
                                )}
                            </p>
                        </div>
                    </div>

                    {/* Segmented Pill Button Tabs */}
                    <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80 shadow-2xs text-[11px] font-bold shrink-0">
                        <button
                            type="button"
                            onClick={() => setDocStatusNormalView(false)}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                !docStatusNormalView
                                    ? 'bg-white text-blue-700 shadow-xs font-black'
                                    : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            <BarChart3 size={12} strokeWidth={2.4} />
                            <span>Bar</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setDocStatusNormalView(true)}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                docStatusNormalView
                                    ? 'bg-white text-blue-700 shadow-xs font-black'
                                    : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            <LayoutList size={12} strokeWidth={2.4} />
                            <span>List</span>
                        </button>
                    </div>
                </div>

                {!docStatusNormalView ? (
                    /* Graph View (Default: 6 Categories Vertical Bar Chart) */
                    <div className="flex flex-col flex-1 justify-center py-2 min-h-0">
                        <div className="flex-1 h-[240px] min-h-[200px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={documentStatusBarData}
                                    margin={{ top: 25, right: 10, left: -20, bottom: 35 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                    <XAxis
                                        dataKey="name"
                                        axisLine={{ stroke: '#e2e8f0' }}
                                        tickLine={false}
                                        interval={0}
                                        tick={<CustomDocStatusTick />}
                                    />
                                    <YAxis
                                        axisLine={false}
                                        tickLine={false}
                                        allowDecimals={false}
                                        domain={[0, (dataMax) => Math.max(dataMax + 2, 5)]}
                                        tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }}
                                        dx={-2}
                                    />
                                    <Tooltip
                                        content={({ active, payload }) => {
                                            if (active && payload && payload.length && payload[0]?.payload) {
                                                const data = payload[0].payload;
                                                return (
                                                    <div className="rounded-xl bg-white/95 backdrop-blur-sm text-slate-800 px-3.5 py-2 text-xs shadow-xl border border-slate-200/90 space-y-1">
                                                        <div className="flex items-center gap-2 border-b border-slate-100 pb-1">
                                                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: data.color }} />
                                                            <span className="font-bold text-slate-800">{data.name}</span>
                                                        </div>
                                                        <div className="flex items-center justify-between gap-4 pt-0.5">
                                                            <span className="text-slate-500 font-medium">Count:</span>
                                                            <span className="font-extrabold text-slate-900 text-sm">{data.value} {data.value === 1 ? 'Doc' : 'Docs'}</span>
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        }}
                                    />
                                    <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={36}>
                                        <LabelList
                                            dataKey="value"
                                            position="top"
                                            fill="#0f172a"
                                            fontSize={11}
                                            fontWeight={800}
                                            offset={5}
                                        />
                                        {documentStatusBarData.map((entry, index) => (
                                            <Cell key={`status-bar-${index}`} fill={entry.color} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                ) : (
                    /* List View */
                    <div className="flex flex-col flex-1 justify-center py-2 px-1">
                        <div className="divide-y divide-slate-100">
                            {normalViewItems.map((item, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-50/60 rounded-lg transition-colors"
                                >
                                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                        <span
                                            className="w-2.5 h-2.5 rounded-full shrink-0"
                                            style={{ backgroundColor: item.dotColor }}
                                        />
                                        <span className="text-xs sm:text-[13px] font-bold text-slate-700 tracking-tight truncate">
                                            {item.name}
                                        </span>
                                    </div>
                                    <span className={`px-3 py-1 rounded-full text-sm font-black min-w-[38px] text-center shadow-2xs font-mono leading-none ${item.badgeBg}`}>
                                        {formatNumber(item.value)}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {documentStatusCounts.total === 0 && (
                            <div className="mt-3 p-2.5 rounded-lg bg-amber-50/60 border border-amber-200/60 text-center">
                                <p className="text-xs font-bold text-amber-800">
                                    No documents found matching current cabinet and date filters.
                                </p>
                            </div>
                        )}
                    </div>
                )}
            </div>
    );

    const renderDailyFlowCard = () => (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm flex flex-col justify-between h-full min-h-0 overflow-hidden">
                <div className="flex flex-col flex-1 min-h-0 justify-between">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-1 shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center border border-teal-200/80 shrink-0">
                                {flowChartMode === 'bar' ? <BarChart3 size={16} /> : <TrendingUp size={16} />}
                            </div>
                            <div className="min-w-0">
                                <h3 className="text-sm sm:text-base font-black text-slate-800 tracking-tight uppercase truncate">
                                    Daily Document Intake & Extraction Flow
                                </h3>
                                <p className="text-[10px] text-slate-400 font-semibold truncate">
                                    Track daily intake volume and extraction channels
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-black bg-teal-50 text-teal-800 px-3 py-1 rounded-full border border-teal-200 shadow-2xs">
                                {(startDateFilter || endDateFilter) ? (
                                    <>
                                        Total: <strong className="font-mono">{currentFlowPageDays.reduce((acc, d) => acc + (d.count || 0), 0)}</strong> Docs
                                    </>
                                ) : (
                                    <>
                                        Today: <strong className="font-mono">{todayIntakeTotal}</strong> Docs
                                    </>
                                )}
                            </span>

                            {/* Segmented Pill Button Tabs: Graph (Area) vs Bar */}
                            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80 shadow-2xs text-[11px] font-bold shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setFlowChartMode('graph')}
                                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                        flowChartMode === 'graph'
                                            ? 'bg-white text-teal-800 shadow-xs font-black'
                                            : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                    title="Area Graph View"
                                >
                                    <TrendingUp size={12} strokeWidth={2.4} />
                                    <span>Graph</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setFlowChartMode('bar')}
                                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                        flowChartMode === 'bar'
                                            ? 'bg-white text-teal-800 shadow-xs font-black'
                                            : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                    title="Bar Chart View"
                                >
                                    <BarChart3 size={12} strokeWidth={2.4} />
                                    <span>Bar</span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 min-h-[110px] w-full mt-1 relative min-w-0 overflow-hidden">
                        <div className="absolute inset-0">
                            <ResponsiveContainer width="100%" height="100%">
                                {flowChartMode === 'bar' ? (
                                    <BarChart
                                        data={currentFlowPageDays}
                                        margin={{ top: 40, right: 25, left: -15, bottom: 0 }}
                                        onClick={(e) => {
                                            if (e && e.activePayload && e.activePayload[0]?.payload) {
                                                const clicked = e.activePayload[0].payload;
                                                setSelectedFlowDay(prev => prev && prev.targetDateStr === clicked.targetDateStr ? null : clicked);
                                            }
                                        }}
                                    >
                                        <defs>
                                            <linearGradient id="flowBarGradient" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#0d9488" stopOpacity={0.95} />
                                                <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.75} />
                                            </linearGradient>
                                            <linearGradient id="flowBarGradientSelected" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#0f766e" stopOpacity={1} />
                                                <stop offset="100%" stopColor="#0d9488" stopOpacity={0.9} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                        <XAxis
                                            dataKey="day"
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: '#64748b', fontSize: 11, fontWeight: 700 }}
                                            dy={6}
                                        />
                                        <YAxis
                                            domain={[0, (dataMax) => Math.max(dataMax + 2, 5)]}
                                            allowDecimals={false}
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: '#64748b', fontSize: 11, fontWeight: 700 }}
                                            dx={-4}
                                        />
                                        <Tooltip
                                            content={({ active, payload }) => {
                                                if (active && payload && payload.length && payload[0]?.payload) {
                                                    const data = payload[0].payload;
                                                    const srcEntries = Object.entries(data.sources || {}).filter(([_, c]) => Number(c) > 0);
                                                    const nonManualCount = srcEntries
                                                        .filter(([k]) => !k.toLowerCase().includes('manual'))
                                                        .reduce((sum, [, c]) => sum + Number(c || 0), 0);
                                                    const manualCount = Number(data.manualCount ?? Math.max(0, Number(data.count || 0) - nonManualCount));
                                                    return (
                                                        <div className="rounded-xl bg-white/95 backdrop-blur-sm text-slate-800 px-3.5 py-2.5 text-xs shadow-xl border border-slate-200/90 space-y-1.5 min-w-[190px]">
                                                            <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                                                                <span className="font-semibold text-slate-500 text-[11px]">{data.day}</span>
                                                                <span className="text-teal-700 font-black text-xs">
                                                                    {data.count} Total {data.count === 1 ? 'Doc' : 'Docs'}
                                                                </span>
                                                            </div>
                                                            <div className="space-y-1 pt-0.5">
                                                                {manualCount > 0 && (
                                                                    <div className="flex items-center justify-between text-[11px]">
                                                                        <span className="text-amber-700 font-bold flex items-center gap-1">
                                                                            <Upload size={11} /> Manual Upload:
                                                                        </span>
                                                                        <span className="font-black text-amber-900 font-mono bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                                                            {manualCount}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                                {srcEntries.filter(([k]) => !k.toLowerCase().includes('manual')).map(([srcName, srcCount]) => (
                                                                    <div key={srcName} className="flex items-center justify-between text-[11px]">
                                                                        <span className="text-slate-500">{srcName}:</span>
                                                                        <span className="font-bold text-slate-800 font-mono">{srcCount}</span>
                                                                    </div>
                                                                ))}
                                                                {Number(data.count || 0) === 0 && (
                                                                    <div className="text-[11px] text-slate-400 italic py-0.5">
                                                                        No documents on this date
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }}
                                        />
                                        <Bar
                                            dataKey="count"
                                            radius={[8, 8, 0, 0]}
                                            maxBarSize={56}
                                            isAnimationActive={false}
                                        >
                                            {currentFlowPageDays.map((entry, index) => {
                                                const isSelected = selectedFlowDay && selectedFlowDay.targetDateStr === entry.targetDateStr;
                                                return (
                                                    <Cell
                                                        key={`flow-bar-${entry.targetDateStr || index}`}
                                                        fill={isSelected ? 'url(#flowBarGradientSelected)' : 'url(#flowBarGradient)'}
                                                        stroke={isSelected ? '#042f2e' : 'none'}
                                                        strokeWidth={isSelected ? 2 : 0}
                                                        className="cursor-pointer transition-all hover:opacity-85"
                                                    />
                                                );
                                            })}
                                            <LabelList
                                                dataKey="day"
                                                content={(props) => (
                                                    <CustomFlowBarLabel
                                                        {...props}
                                                        flowDays={currentFlowPageDays}
                                                        onSelectDay={setSelectedFlowDay}
                                                    />
                                                )}
                                            />
                                        </Bar>
                                    </BarChart>
                                ) : (
                                    <AreaChart
                                        data={currentFlowPageDays}
                                        margin={{ top: 15, right: 25, left: -15, bottom: 0 }}
                                        onClick={(e) => {
                                            if (e && e.activePayload && e.activePayload[0]?.payload) {
                                                const clicked = e.activePayload[0].payload;
                                                setSelectedFlowDay(prev => prev && prev.targetDateStr === clicked.targetDateStr ? null : clicked);
                                            }
                                        }}
                                    >
                                        <defs>
                                            <linearGradient id="flowAreaGradient" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#0f766e" stopOpacity={0.25} />
                                                <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                        <XAxis
                                            dataKey="day"
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                            dy={6}
                                        />
                                        <YAxis
                                            domain={[0, (dataMax) => Math.max(dataMax + 2, 5)]}
                                            allowDecimals={false}
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                            dx={-4}
                                        />
                                        <Tooltip
                                            content={({ active, payload }) => {
                                                if (active && payload && payload.length && payload[0]?.payload) {
                                                    const data = payload[0].payload;
                                                    const srcEntries = Object.entries(data.sources || {}).filter(([_, c]) => Number(c) > 0);
                                                    const nonManualCount = srcEntries
                                                        .filter(([k]) => !k.toLowerCase().includes('manual'))
                                                        .reduce((sum, [, c]) => sum + Number(c || 0), 0);
                                                    const manualCount = Number(data.manualCount ?? Math.max(0, Number(data.count || 0) - nonManualCount));
                                                    return (
                                                        <div className="rounded-xl bg-white/95 backdrop-blur-sm text-slate-800 px-3.5 py-2.5 text-xs shadow-xl border border-slate-200/90 space-y-1.5 min-w-[190px]">
                                                            <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                                                                <span className="font-semibold text-slate-500 text-[11px]">{data.day}</span>
                                                                <span className="text-teal-700 font-black text-xs">
                                                                    {data.count} Total {data.count === 1 ? 'Doc' : 'Docs'}
                                                                </span>
                                                            </div>
                                                            <div className="space-y-1 pt-0.5">
                                                                {manualCount > 0 && (
                                                                    <div className="flex items-center justify-between text-[11px]">
                                                                        <span className="text-amber-700 font-bold flex items-center gap-1">
                                                                            <Upload size={11} /> Manual Upload:
                                                                        </span>
                                                                        <span className="font-black text-amber-900 font-mono bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                                                            {manualCount}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                                {srcEntries.filter(([k]) => !k.toLowerCase().includes('manual')).map(([srcName, srcCount]) => (
                                                                    <div key={srcName} className="flex items-center justify-between text-[11px]">
                                                                        <span className="text-slate-500">{srcName}:</span>
                                                                        <span className="font-bold text-slate-800 font-mono">{srcCount}</span>
                                                                    </div>
                                                                ))}
                                                                {Number(data.count || 0) === 0 && (
                                                                    <div className="text-[11px] text-slate-400 italic py-0.5">
                                                                        No documents on this date
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }}
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey="count"
                                            stroke="#0f766e"
                                            strokeWidth={2.4}
                                            fillOpacity={1}
                                            fill="url(#flowAreaGradient)"
                                            isAnimationActive={false}
                                            dot={<CustomFlowDot selectedDay={selectedFlowDay} onSelectDay={setSelectedFlowDay} />}
                                            activeDot={<CustomFlowActiveDot />}
                                        />
                                    </AreaChart>
                                )}
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                {/* Bottom Footer: Stable-height Source Breakdown Bar when a day circle is clicked & 7-Day Range Pagination */}
                <div className="mt-1 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-3 h-8 min-h-[32px] max-h-[32px] shrink-0">
                    <div className="flex-1 flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden py-0.5">
                        {selectedFlowDay ? (
                            <div className="flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0">
                                <span className="font-bold text-slate-800 flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200 shrink-0 text-[11px]">
                                    <Calendar size={12} className="text-teal-600" />
                                    <span>{selectedFlowDay.day}</span>
                                    <span className="font-mono font-black text-teal-700">({selectedFlowDay.count})</span>:
                                </span>
                                {Object.entries(selectedFlowDay.sources || {}).filter(([_, cnt]) => Number(cnt) > 0).length > 0 ? (
                                    Object.entries(selectedFlowDay.sources)
                                        .filter(([_, cnt]) => Number(cnt) > 0)
                                        .map(([src, cnt]) => {
                                            let badgeStyle = 'bg-teal-50 text-teal-800 border-teal-200';
                                            let IconComponent = Inbox;
                                            const lower = src.toLowerCase();
                                            if (lower.includes('zoho')) {
                                                badgeStyle = 'bg-blue-50 text-blue-800 border-blue-200';
                                                IconComponent = Mail;
                                            } else if (lower.includes('gmail')) {
                                                badgeStyle = 'bg-rose-50 text-rose-800 border-rose-200';
                                                IconComponent = Mail;
                                            } else if (lower.includes('outlook') || lower.includes('office')) {
                                                badgeStyle = 'bg-sky-50 text-sky-800 border-sky-200';
                                                IconComponent = Mail;
                                            } else if (lower.includes('manual')) {
                                                badgeStyle = 'bg-amber-50 text-amber-800 border-amber-200';
                                                IconComponent = Upload;
                                            }
                                            return (
                                                <span key={src} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${badgeStyle}`}>
                                                    <IconComponent size={11} />
                                                    <span>{src}:</span>
                                                    <span className="font-mono font-black">{cnt}</span>
                                                </span>
                                            );
                                        })
                                ) : (
                                    <span className="text-slate-400 italic text-[11px] shrink-0">No documents ingested on this date</span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setSelectedFlowDay(null)}
                                    className="text-slate-400 hover:text-slate-600 text-[11px] font-bold cursor-pointer ml-1 p-0.5 shrink-0"
                                    title="Close selection"
                                >
                                    ✕
                                </button>
                            </div>
                        ) : null}
                    </div>

                    <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200/80 p-0.5 bg-slate-50 shadow-2xs shrink-0">
                        {flowPagination.hasPagination && (
                            <>
                                {/* Fast backward: << (First dates in filter or 4 weeks back in rolling view) */}
                                <button
                                    type="button"
                                    disabled={
                                        flowPagination.isFiltered
                                            ? flowWeekOffset <= 0
                                            : flowWeekOffset >= flowPagination.maxOffset
                                    }
                                    onClick={() => {
                                        if (flowPagination.isFiltered) {
                                            setFlowWeekOffset(0);
                                        } else {
                                            setFlowWeekOffset(w => Math.min(flowPagination.maxOffset, w + 4));
                                        }
                                        setSelectedFlowDay(null);
                                    }}
                                    className={`p-1 rounded-md transition-all ${
                                        (flowPagination.isFiltered ? flowWeekOffset <= 0 : flowWeekOffset >= flowPagination.maxOffset)
                                            ? 'text-slate-300 cursor-not-allowed'
                                            : 'text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer'
                                    }`}
                                    title={flowPagination.isFiltered ? "Jump to first 7 days" : "Jump back 4 weeks (1 month)"}
                                >
                                    <ChevronsLeft size={14} />
                                </button>
                                {/* Previous 7 days: < */}
                                <button
                                    type="button"
                                    disabled={
                                        flowPagination.isFiltered
                                            ? flowWeekOffset <= 0
                                            : flowWeekOffset >= flowPagination.maxOffset
                                    }
                                    onClick={() => {
                                        if (flowPagination.isFiltered) {
                                            setFlowWeekOffset(w => Math.max(0, w - 1));
                                        } else {
                                            setFlowWeekOffset(w => Math.min(flowPagination.maxOffset, w + 1));
                                        }
                                        setSelectedFlowDay(null);
                                    }}
                                    className={`p-1 rounded-md transition-all ${
                                        (flowPagination.isFiltered ? flowWeekOffset <= 0 : flowWeekOffset >= flowPagination.maxOffset)
                                            ? 'text-slate-300 cursor-not-allowed'
                                            : 'text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer'
                                    }`}
                                    title="Previous 7 days"
                                >
                                    <ChevronLeft size={14} />
                                </button>
                            </>
                        )}

                        {/* Date Range Text: e.g. 17-10-2026 - 23-10-2026 */}
                        <span className="px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700 select-none whitespace-nowrap">
                            {flowRangeLabel}
                        </span>

                        {flowPagination.hasPagination && (
                            <>
                                {/* Next 7 days: > */}
                                <button
                                    type="button"
                                    disabled={
                                        flowPagination.isFiltered
                                            ? flowWeekOffset >= flowPagination.maxOffset
                                            : flowWeekOffset <= 0
                                    }
                                    onClick={() => {
                                        if (flowPagination.isFiltered) {
                                            setFlowWeekOffset(w => Math.min(flowPagination.maxOffset, w + 1));
                                        } else {
                                            setFlowWeekOffset(w => Math.max(0, w - 1));
                                        }
                                        setSelectedFlowDay(null);
                                    }}
                                    className={`p-1 rounded-md transition-all ${
                                        (flowPagination.isFiltered ? flowWeekOffset >= flowPagination.maxOffset : flowWeekOffset <= 0)
                                            ? 'text-slate-300 cursor-not-allowed'
                                            : 'text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer'
                                    }`}
                                    title="Next 7 days"
                                >
                                    <ChevronRight size={14} />
                                </button>
                                {/* Fast forward: >> (Last dates in filter or current week in rolling view) */}
                                <button
                                    type="button"
                                    disabled={
                                        flowPagination.isFiltered
                                            ? flowWeekOffset >= flowPagination.maxOffset
                                            : flowWeekOffset <= 0
                                    }
                                    onClick={() => {
                                        if (flowPagination.isFiltered) {
                                            setFlowWeekOffset(flowPagination.maxOffset);
                                        } else {
                                            setFlowWeekOffset(0);
                                        }
                                        setSelectedFlowDay(null);
                                    }}
                                    className={`p-1 rounded-md transition-all ${
                                        (flowPagination.isFiltered ? flowWeekOffset >= flowPagination.maxOffset : flowWeekOffset <= 0)
                                            ? 'text-slate-300 cursor-not-allowed'
                                            : 'text-slate-600 hover:text-teal-700 hover:bg-white cursor-pointer'
                                    }`}
                                    title={flowPagination.isFiltered ? "Jump to last dates" : "Jump to Current Week (Today)"}
                                >
                                    <ChevronsRight size={14} />
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
    );

    const renderFeaturedDocumentStatusAndFlow = () => (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5">{renderDocumentStatusCard()}</div>
            <div className="lg:col-span-7">{renderDailyFlowCard()}</div>
        </div>
    );

    const renderThreeWayCard = () => (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm flex flex-col justify-between h-full min-h-0 overflow-hidden">
                <div className="flex flex-col h-full justify-between min-h-0">
                    <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100 shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className="h-9 w-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                                <FileCheck2 size={18} strokeWidth={2.2} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 break-words whitespace-normal leading-tight">3-WAY MATCHING</h3>
                                <p className="text-[10px] text-slate-400 font-semibold break-words whitespace-normal leading-tight">SAP Invoice - PO - GRN</p>
                            </div>
                        </div>

                        {/* Segmented Pill Button Tabs */}
                        <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80 shadow-2xs text-[11px] font-bold shrink-0">
                            <button
                                type="button"
                                onClick={() => setThreeWayNormalView(false)}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                    !threeWayNormalView
                                        ? 'bg-white text-indigo-700 shadow-xs font-black'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <PieChartIcon size={12} strokeWidth={2.4} />
                                <span>Chart</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setThreeWayNormalView(true)}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                    threeWayNormalView
                                        ? 'bg-white text-indigo-700 shadow-xs font-black'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <LayoutList size={12} strokeWidth={2.4} />
                                <span>List</span>
                            </button>
                        </div>
                    </div>

                    {!threeWayNormalView ? (
                        /* Graph View (Multi-Segment Arch Gauge with Center Total & Category Breakdown below) */
                        <div className="flex flex-col flex-1 justify-between py-1 h-full min-h-0">
                            <ArchMultiSegmentGauge
                                total={threeWayDetailedCounts.totalAll}
                                matched={threeWayDetailedCounts.matched}
                                segments={threeWaySegments}
                            />
                        </div>
                    ) : (
                        /* List View */
                        <div className="flex flex-col flex-1 justify-start pt-1 px-1 overflow-y-auto min-h-0">
                            <div className="divide-y divide-slate-100">
                                {threeWayListItems.map((item, idx) => (
                                    <div
                                        key={idx}
                                        className="flex items-center justify-between py-2 px-2 hover:bg-slate-50/60 rounded-lg transition-colors"
                                    >
                                        <div className="flex items-center gap-2 min-w-0 pr-2">
                                            <span
                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: item.dotColor }}
                                            />
                                            <span className="text-xs font-bold text-slate-700 tracking-tight truncate">
                                                {item.name}
                                            </span>
                                        </div>
                                        <span className={`px-3 py-1 rounded-full text-sm font-black min-w-[38px] text-center shadow-2xs font-mono leading-none ${item.badgeBg}`}>
                                            {formatNumber(item.value)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
    );

    const renderWorkflowCard = () => (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col justify-between h-full min-h-0 overflow-hidden">
                <div className="flex flex-col h-full justify-between min-h-0">
                    <div className="flex items-center justify-between mb-2 pb-2.5 border-b border-slate-100 shrink-0">
                        <div className="flex items-center gap-2 min-w-0 pr-1">
                            <div className="h-8 w-8 rounded-xl bg-violet-50 border border-violet-200/80 flex items-center justify-center text-violet-600 shrink-0">
                                <GitBranch size={16} strokeWidth={2.2} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800 break-words whitespace-normal leading-tight">WORKFLOW</h3>
                                <p className="text-[10px] text-slate-400 font-semibold break-words whitespace-normal leading-tight">Pending · Approved · Rejected</p>
                            </div>
                        </div>

                        {/* Segmented Pill Button Tabs */}
                        <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80 shadow-2xs text-[11px] font-bold shrink-0">
                            <button
                                type="button"
                                onClick={() => setWorkflowNormalView(false)}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                    !workflowNormalView
                                        ? 'bg-white text-violet-700 shadow-xs font-black'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <BarChart3 size={12} strokeWidth={2.4} />
                                <span>Bar</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setWorkflowNormalView(true)}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                    workflowNormalView
                                        ? 'bg-white text-violet-700 shadow-xs font-black'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <LayoutList size={12} strokeWidth={2.4} />
                                <span>List</span>
                            </button>
                        </div>
                    </div>

                    {!workflowNormalView ? (
                        /* Graph View: Violet Horizontal Bar Chart */
                        <div className="flex flex-col flex-1 justify-center py-1 px-1 min-h-0">
                            <div className="flex-1 min-h-[100px] w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        layout="vertical"
                                        data={workflowHorizontalChartData}
                                        margin={{ top: 10, right: 35, left: 0, bottom: 5 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} vertical={true} stroke="#f1f5f9" />
                                        <XAxis
                                            type="number"
                                            axisLine={false}
                                            tickLine={false}
                                            allowDecimals={false}
                                            tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }}
                                            domain={[0, (dataMax) => Math.max(dataMax + 2, 5)]}
                                        />
                                        <YAxis
                                            type="category"
                                            dataKey="name"
                                            axisLine={{ stroke: '#8b5cf6', strokeWidth: 2 }}
                                            tickLine={false}
                                            tick={{ fill: '#334155', fontSize: 11, fontWeight: 800 }}
                                            width={65}
                                        />
                                        <Tooltip
                                            content={({ active, payload }) => {
                                                if (active && payload && payload.length && payload[0]?.payload) {
                                                    const data = payload[0].payload;
                                                    return (
                                                        <div className="rounded-xl bg-white/95 backdrop-blur-sm border border-slate-200 px-2.5 py-1 shadow-md flex items-center gap-1.5">
                                                            <span className="w-2 h-2 rounded-full bg-[#8b5cf6]" />
                                                            <span className="text-xs font-bold text-slate-700">{data.name}:</span>
                                                            <span className="font-mono text-xs font-black text-slate-900">{formatNumber(data.value)}</span>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }}
                                        />
                                        <Bar
                                            dataKey="value"
                                            fill="#8b5cf6"
                                            radius={[0, 8, 8, 0]}
                                            barSize={20}
                                        >
                                            <LabelList
                                                dataKey="value"
                                                position="right"
                                                offset={8}
                                                fill="#0f172a"
                                                fontSize={11}
                                                fontWeight={800}
                                            />
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    ) : (
                        /* List View */
                        <div className="flex flex-col flex-1 justify-start pt-1 px-1 overflow-y-auto min-h-0">
                            <div className="divide-y divide-slate-100">
                                {workflowHorizontalChartData.map((stage) => (
                                    <div
                                        key={stage.name}
                                        className="flex items-center justify-between py-3 px-2 hover:bg-slate-50/60 rounded-lg transition-colors"
                                    >
                                        <div className="flex items-center gap-2 min-w-0 pr-2">
                                            <span
                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: stage.dotColor }}
                                            />
                                            <span className="text-xs font-bold text-slate-700 tracking-tight truncate">
                                                {stage.name}
                                            </span>
                                        </div>
                                        <span className={`px-3 py-1 rounded-full text-sm font-black min-w-[38px] text-center shadow-2xs font-mono leading-none ${stage.badgeBg}`}>
                                            {formatNumber(stage.value)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="pt-2 mt-1 border-t border-slate-100 flex items-center justify-between text-[11px] shrink-0">
                        <span className="text-slate-400 font-semibold">{workflowHorizontalChartData[0]?.value || 0} awaiting action</span>
                        <button
                            type="button"
                            onClick={() => navigate('/approvals')}
                            className="text-amber-700 hover:text-amber-900 font-bold flex items-center gap-1 cursor-pointer"
                        >
                            Click to see your approval only →
                        </button>
                    </div>
                </div>
            </div>
    );

    const renderBookmarksCard = () => (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col justify-between h-full min-h-0 overflow-hidden">
                <div className="flex flex-col h-full justify-between min-h-0">
                    <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-100 shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className="h-9 w-9 rounded-xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-600 shrink-0">
                                <Folder size={18} strokeWidth={2.2} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 whitespace-nowrap leading-tight">BOOKMARK</h3>
                                <p className="text-[10px] text-slate-400 font-semibold truncate leading-tight">Starred files shortcut</p>
                            </div>
                        </div>

                        <div className="relative w-24 sm:w-32 shrink-0">
                            <Search size={12} className="absolute left-2.5 top-2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search..."
                                value={bookmarkSearch}
                                onChange={(e) => setBookmarkSearch(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg py-0.5 pl-7 pr-2 text-[10px] font-bold outline-none focus:border-blue-500 focus:bg-white transition-colors"
                            />
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto pr-1 min-h-0">
                        {bookmarkedDocuments.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-center py-8">
                                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-500 flex items-center justify-center mb-2.5 border border-blue-100 shadow-2xs">
                                    <FileText size={24} strokeWidth={2.2} className="text-blue-400" />
                                </div>
                                <p className="text-xs font-black text-slate-800">No Bookmarked Documents</p>
                                <p className="text-[11px] text-slate-400 font-semibold mt-0.5 max-w-[200px]">
                                    {startDateFilter || endDateFilter || dateRangeFilter
                                        ? "No bookmarked documents match the selected date filter."
                                        : "Tap star icons in document lists to save quick shortcuts here."}
                                </p>
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {bookmarkedDocuments.map(doc => {
                                    const fileMeta = getFileIcon(doc.document_name);
                                    return (
                                        <div key={doc.name} className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/60 rounded-xl px-2 transition-colors">
                                            <div className="flex items-center gap-2.5 min-w-0 pr-1">
                                                <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${fileMeta.color}`}>
                                                    <fileMeta.icon size={15} />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-slate-800 truncate" title={doc.document_name}>
                                                        {doc.document_name}
                                                    </p>
                                                    <p className="text-[10px] text-slate-400 font-semibold truncate">
                                                        {doc.cabinetName} · {formatTime(doc.creation || doc.created_at || new Date())}
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleDocumentView(doc)}
                                                className="text-xs text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1 cursor-pointer shrink-0"
                                            >
                                                <Eye size={12} />
                                                <span>Preview</span>
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="pt-2 mt-1 border-t border-slate-100 flex items-center justify-between text-[11px] shrink-0">
                        <span className="text-slate-400 font-semibold">{bookmarkedDocuments.length} saved</span>
                        <span className="text-slate-400 font-semibold">Local bookmarks</span>
                    </div>
                </div>
            </div>
    );

    const renderThreeWayAndWorkflow = () => (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div>{renderThreeWayCard()}</div>
            <div>{renderWorkflowCard()}</div>
            <div>{renderBookmarksCard()}</div>
        </div>
    );

    const renderCabinetListCard = () => {
        const cabinetWidget = widgetLayout.find(w => w.id === 'cabinet_list');
        const cabinetColSpan = resizingWidget?.widgetId === 'cabinet_list' && resizingWidget.colSpan != null
            ? resizingWidget.colSpan
            : (cabinetWidget?.colSpan || 12);
        const isCompact = cabinetColSpan < 10;

        return (
            <div className={`rounded-xl border border-slate-200/70 bg-white ${isCompact ? 'p-4 sm:p-4.5' : 'p-6'} shadow-sm flex flex-col justify-between h-full min-h-0 overflow-hidden`}>
                <div className="flex flex-col h-full justify-between min-h-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
                        <div className="flex items-center gap-1.5 sm:gap-2">
                            <h3 className={`${isCompact ? 'text-xs' : 'text-sm'} font-black uppercase tracking-wider text-slate-900 break-words whitespace-normal`}>
                                CABINET LIST
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/80">
                                {filteredCabinets.length} Total
                            </span>
                        </div>
                        <div className={`relative ${isCompact ? 'w-36 sm:w-44' : 'w-44 sm:w-56'}`}>
                            <Search size={12} className="absolute left-2.5 top-2.5 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search Cabinet..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className={`w-full bg-slate-50 border border-slate-200 rounded-xl ${isCompact ? 'py-1 pl-7 pr-2 text-[11px]' : 'py-1.5 pl-8 pr-3 text-xs'} font-semibold text-slate-700 outline-none focus:border-blue-500 focus:bg-white transition-colors`}
                            />
                        </div>
                    </div>

                    {filteredCabinets.length === 0 ? (
                        <p className="text-xs text-slate-500 font-bold text-center py-10">No cabinets found matching query.</p>
                    ) : (
                        <div className="overflow-x-hidden flex-1 min-h-0 overflow-y-auto pr-0.5">
                            <table className="w-full text-left border-collapse table-fixed">
                                <thead>
                                    <tr className={`border-b border-slate-100 ${isCompact ? 'text-[10px]' : 'text-[11px]'} font-black uppercase text-slate-600 tracking-wider sticky top-0 bg-white z-10`}>
                                        <th className="py-1.5 sm:py-2 px-2 sm:px-2.5 w-[32%]">CABINET NAME</th>
                                        <th className="py-1.5 sm:py-2 px-2 sm:px-2.5 w-[13%] whitespace-nowrap">DOCUMENTS</th>
                                        <th className="py-1.5 sm:py-2 px-2 sm:px-2.5 w-[14%] whitespace-nowrap">STORAGE USED</th>
                                        <th className="py-1.5 sm:py-2 px-2 sm:px-2.5 w-[41%] text-right pr-2">ACTIONS</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100/70">
                                    {paginatedCabinets.map(cab => (
                                        <tr key={cab.name} className="hover:bg-slate-50/50 transition-colors group">
                                            <td className="py-1.5 sm:py-2 px-2 sm:px-2.5 w-[32%]">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <div className="h-6 w-6 sm:h-7 sm:w-7 rounded-md sm:rounded-lg bg-blue-50/80 text-blue-600 flex items-center justify-center border border-blue-100/60 shrink-0">
                                                        <Archive size={isCompact ? 12 : 14} />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-xs sm:text-sm font-black text-slate-900 truncate" title={cab.cabinet_name || cab.name}>{cab.cabinet_name || cab.name}</p>
                                                        <p className="text-[9.5px] sm:text-[10px] text-slate-400 font-bold max-w-md truncate">{cab.description || 'No description provided'}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-1.5 sm:py-2 px-2 sm:px-2.5 w-[13%] text-xs font-bold text-slate-700 whitespace-nowrap">
                                                <span className="font-black text-slate-900">{cab.file_count}</span> <span className="text-[10px] sm:text-[11px] font-bold text-slate-500">files</span>
                                            </td>
                                            <td className="py-1.5 sm:py-2 px-2 sm:px-2.5 w-[14%] text-xs font-bold text-slate-700 whitespace-nowrap">
                                                <span className="font-black text-slate-900">{formatStorage(cab.storage_used)}</span>
                                            </td>
                                            <td className="py-1.5 sm:py-2 px-2 sm:px-2.5 w-[41%] text-right pr-1">
                                                <div className="inline-flex items-center justify-end gap-1 sm:gap-1.5 whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setUploadTargetCabinet(cab);
                                                            setTimeout(() => dashUploadInputRef.current?.click(), 50);
                                                        }}
                                                        className="px-1.5 sm:px-2 py-0.5 sm:py-1 bg-white hover:bg-slate-50 text-[10px] sm:text-[11px] font-bold text-slate-700 rounded-md sm:rounded-lg border border-slate-200 shadow-2xs transition-all inline-flex items-center gap-1 cursor-pointer shrink-0"
                                                        title="Add Document"
                                                    >
                                                        <Plus size={10} strokeWidth={2.4} />
                                                        <span>+ Add</span>
                                                        <span className="hidden 2xl:inline"> Document</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setBulkCabinet(cab)}
                                                        className="px-1.5 sm:px-2 py-0.5 sm:py-1 bg-blue-50 hover:bg-blue-100 text-[10px] sm:text-[11px] font-bold text-blue-700 rounded-md sm:rounded-lg border border-blue-200/80 shadow-2xs transition-all inline-flex items-center gap-1 cursor-pointer shrink-0"
                                                        title="Bulk Upload"
                                                    >
                                                        <UploadCloud size={10} strokeWidth={2.2} />
                                                        <span>Bulk</span>
                                                        <span className="hidden 2xl:inline"> Upload</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            handleSetActiveCabinetId(cab.name);
                                                            window.scrollTo({ top: 0, behavior: 'smooth' });
                                                        }}
                                                        className="px-1.5 sm:px-2 py-0.5 sm:py-1 bg-slate-900 hover:bg-slate-800 text-[10px] sm:text-[11px] font-bold text-white rounded-md sm:rounded-lg shadow-2xs transition-all inline-flex items-center gap-1 cursor-pointer shrink-0"
                                                        title="Cabinet Dashboard"
                                                    >
                                                        <Activity size={10} strokeWidth={2.2} />
                                                        <span>Dashboard</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {totalCabinetPages > 1 && (
                    <div className={`flex items-center justify-between border-t border-slate-100 ${isCompact ? 'px-2 py-1 mt-1' : 'px-3 py-2 mt-2'}`}>
                        <span className={`${isCompact ? 'text-[10px]' : 'text-[11px]'} text-slate-500 font-bold`}>
                            Page <span className="font-black text-slate-800">{cabinetPage}</span> of <span className="font-black text-slate-800">{totalCabinetPages}</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={cabinetPage <= 1}
                                onClick={() => setCabinetPage(p => Math.max(1, p - 1))}
                                className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <button
                                type="button"
                                disabled={cabinetPage >= totalCabinetPages}
                                onClick={() => setCabinetPage(p => Math.min(totalCabinetPages, p + 1))}
                                className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const renderPendingActivitiesCard = () => (
        <div className="rounded-xl border border-slate-200/70 bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between font-sans h-full min-h-0 overflow-hidden">
            <div className="flex flex-col h-full justify-between min-h-0">
                <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3 flex-wrap gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200 shrink-0">
                            <Clock size={14} />
                        </div>
                        <div>
                            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 break-words whitespace-normal">MY PENDING ACTIVITIES</h3>
                            <span className="text-[10px] text-slate-400 font-semibold block -mt-0.5 break-words whitespace-normal">Tasks awaiting your sign-off</span>
                        </div>
                    </div>
                    {pendingActivities.length > 0 && (
                        <button
                            type="button"
                            onClick={() => navigate('/approvals')}
                            className="text-[11px] font-bold text-amber-700 hover:text-amber-900 transition-colors cursor-pointer shrink-0"
                        >
                            View All ({pendingActivities.length}) →
                        </button>
                    )}
                </div>

                {pendingActivities.length === 0 ? (
                    <div className="py-8 flex flex-col items-center justify-center text-center text-slate-400">
                        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center mb-2.5 border border-amber-100 shadow-2xs">
                            <Clock size={24} strokeWidth={2.2} className="text-amber-500" />
                        </div>
                        <p className="text-xs font-black text-slate-800">No Pending Requests</p>
                        <p className="text-[11px] text-slate-400 font-semibold mt-0.5 max-w-[220px]">
                            {startDateFilter || endDateFilter || dateRangeFilter 
                                ? "No pending tasks match the selected date filter." 
                                : "All operations are currently complete."}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto pr-1">
                        {pendingActivities.slice(0, 5).map(activity => (
                            <div key={activity.id} className="p-3 bg-slate-50/70 hover:bg-slate-100/70 rounded-xl border border-slate-200/80 flex items-center justify-between gap-3 transition-colors">
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-slate-800 break-words whitespace-normal">{activity.name}</p>
                                    <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500 font-semibold flex-wrap">
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-100 text-amber-900 rounded font-bold shrink-0">
                                            Pending Approval
                                        </span>
                                        <span>·</span>
                                        <span>Assigned {activity.assignedAt ? new Date(activity.assignedAt).toLocaleDateString() : 'Recent'}</span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => navigate(`/documents/${activity.id}`)}
                                    className="px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-all shadow-2xs shrink-0 cursor-pointer"
                                >
                                    Review
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );

    const renderApprovedDocsCard = () => (
        <div className="rounded-xl border border-slate-200/70 bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between font-sans h-full min-h-0 overflow-hidden">
            <div className="flex flex-col h-full justify-between min-h-0">
                <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3 flex-wrap gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shrink-0">
                            <CheckCircle2 size={14} />
                        </div>
                        <div>
                            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 break-words whitespace-normal">Approved Documents</h3>
                            <span className="text-[10px] text-slate-400 font-semibold block -mt-0.5 break-words whitespace-normal">Recently completed workflows</span>
                        </div>
                    </div>
                    {approvedDocuments.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            {approvedDocuments.length} Verified
                        </span>
                    )}
                </div>

                {approvedDocuments.length === 0 ? (
                    <div className="py-8 flex flex-col items-center justify-center text-center text-slate-400">
                        <CheckCircle2 size={32} className="text-slate-300 mb-2" />
                        <p className="text-xs font-bold text-slate-700">No Approved Documents</p>
                        <p className="text-[11px] text-slate-400 font-medium mt-0.5">Documents will appear here once approved.</p>
                    </div>
                ) : (
                    <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto pr-1">
                        {approvedDocuments.slice(0, 5).map(doc => {
                            const fileMeta = getFileIcon(doc.document_name);
                            return (
                                <div key={doc.id} className="p-3 bg-slate-50/70 hover:bg-slate-100/70 rounded-xl border border-slate-200/80 flex items-center justify-between gap-3 transition-colors">
                                    <div className="flex items-center gap-2.5 min-w-0 pr-1">
                                        <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${fileMeta.color}`}>
                                            <fileMeta.icon size={15} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-slate-800 break-words whitespace-normal">{doc.document_name}</p>
                                            <p className="text-[10px] text-slate-400 font-semibold uppercase mt-0.5 break-words whitespace-normal">{doc.cabinet_name || 'Cabinet'}</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/documents/${doc.id}`)}
                                        className="px-3 py-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-all shadow-2xs shrink-0 cursor-pointer"
                                    >
                                        Open
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );

    const renderDashboardWidgetContent = (widgetId) => {
        switch (widgetId) {
            case 'total_docs':
                return (
                    <StatsCard
                        title="Total Documents"
                        icon={FileText}
                        value={safeArray(filteredDocuments).length}
                        unit="files"
                        subtitle={cabinetFilter 
                            ? (safeArray(cabinets).find(c => String(c?.name) === String(cabinetFilter))?.cabinet_name ? `Cabinet: ${safeArray(cabinets).find(c => String(c?.name) === String(cabinetFilter))?.cabinet_name}` : `Cabinet: ${cabinetFilter}`)
                            : "Managed documents in database"
                        }
                        colorClass="text-blue-600 bg-blue-50 border border-blue-100/60"
                    />
                );
            case 'three_way_match':
                return (
                    <StatsCard
                        title="3-Way Match Status"
                        icon={FileCheck}
                        value={threeWayMatchStats?.matched || 0}
                        unit="matched"
                        subtitle={`${threeWayMatchStats?.mismatched || 0} discrepancies found`}
                        colorClass="text-emerald-600 bg-emerald-50 border border-emerald-100/60"
                    />
                );
            case 'trash_docs':
                return (
                    <StatsCard
                        title="Documents in Trash"
                        icon={Trash2}
                        value={safeArray(filteredTrash).length}
                        unit="removed"
                        onClick={() => navigate('/trash')}
                        subtitle="Available for restore"
                        colorClass="text-rose-500 bg-rose-50 border border-rose-100/60"
                    />
                );
            case 'processing_docs':
                return (
                    <StatsCard
                        title="Documents Processing"
                        icon={Clock}
                        value={documentStatusCounts?.processing || 0}
                        unit="active"
                        subtitle="AI extraction queue"
                        colorClass="text-amber-500 bg-amber-50 border border-amber-100/60"
                    />
                );
            case 'storage_used':
                return (
                    <StatsCard
                        title="Total File Storage"
                        icon={Database}
                        isStorage={true}
                        value={formatStorage(totalStorageMb)}
                        subtitle="Encrypted storage usage"
                        colorClass="text-teal-600 bg-teal-50 border border-teal-100/60"
                    />
                );
            case 'doc_status':
                return renderDocumentStatusCard();
            case 'intake_flow':
                return renderDailyFlowCard();
            case 'three_way_detail':
                return renderThreeWayCard();
            case 'workflow_pending':
                return renderWorkflowCard();
            case 'bookmarks':
                return renderBookmarksCard();
            case 'cabinet_list':
                return renderCabinetListCard();
            case 'pending_activities':
                return renderPendingActivitiesCard();
            case 'approved_docs':
                return renderApprovedDocsCard();
            default:
                return null;
        }
    };

    const renderCabinetCardContent = (cardId) => {
        if (!cabinetStats) return null;
        switch (cardId) {
            case 'cab_total_docs':
                return (
                    <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
                        <div>
                            <div className="flex items-start justify-between">
                                <div>
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        TOTAL DOCUMENTS
                                    </span>
                                    <div className="text-3xl font-extrabold text-slate-800 mt-2">
                                        {cabinetStats.totalDocs}
                                    </div>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center shrink-0 border border-slate-100">
                                    <FileText size={18} />
                                </div>
                            </div>
                        </div>
                        <div className="mt-5 pt-1 flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    const exportData = (cabinetStats.documents || []).map(doc => ({
                                        'Document Name': doc.document_name || doc.name,
                                        'Invoice Number': getDocInvoiceNumber(doc),
                                        'Total Amount': getDocTotalAmount(doc),
                                        'Status': doc.workflow_status || doc.status || 'QC Done',
                                        'Matching Status': doc.matching_status || doc.match_status || 'Matched',
                                        'Created By': doc.owner || user?.email || 'admin',
                                        'Created At': doc.creation || doc.created_at || ''
                                    }));
                                    const worksheet = XLSX.utils.json_to_sheet(exportData);
                                    const workbook = XLSX.utils.book_new();
                                    XLSX.utils.book_append_sheet(workbook, worksheet, 'Documents');
                                    XLSX.writeFile(workbook, `${activeCabinetName || 'cabinet'}_documents_export.xlsx`);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-blue-50/80 hover:bg-blue-100 text-blue-700 border border-blue-200/70 rounded-md text-[10px] font-bold transition-all cursor-pointer shadow-2xs"
                            >
                                <Download size={11} className="text-blue-600" />
                                <span>Excel</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const exportData = (cabinetStats.documents || []).map(doc => ({
                                        id: doc.name || doc.id,
                                        document_name: doc.document_name || doc.name,
                                        invoice_number: getDocInvoiceNumber(doc),
                                        total_amount: getDocTotalAmount(doc),
                                        status: doc.workflow_status || doc.status || 'QC Done',
                                        matching_status: doc.matching_status || doc.match_status || 'Matched',
                                        created_by: doc.owner || user?.email || 'admin',
                                        created_at: doc.creation || doc.created_at
                                    }));
                                    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData, null, 2));
                                    const dl = document.createElement('a');
                                    dl.setAttribute('href', dataStr);
                                    dl.setAttribute('download', `${activeCabinetName || 'cabinet'}_documents_export.json`);
                                    dl.click();
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-blue-50/80 hover:bg-blue-100 text-blue-700 border border-blue-200/70 rounded-md text-[10px] font-bold transition-all cursor-pointer shadow-2xs"
                            >
                                <Download size={11} className="text-blue-600" />
                                <span>JSON</span>
                            </button>
                        </div>
                    </div>
                );
            case 'cab_docs_extracted':
                return (
                    <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
                        <div>
                            <div className="flex items-start justify-between">
                                <div>
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        DOCUMENTS EXTRACTED
                                    </span>
                                    <div className="text-3xl font-extrabold text-slate-800 mt-2">
                                        {cabinetStats.documentsExtractedCount}
                                    </div>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0 border border-emerald-100/60">
                                    <CheckCircle2 size={18} />
                                </div>
                            </div>
                        </div>
                        <div className="mt-5 pt-1 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-emerald-600">
                                {cabinetStats.documentsExtractedCount} extracted
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    navigate(`/documents?cabinet=${encodeURIComponent(activeCabinetId)}&exclude_failed=true`);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
                            >
                                <span>Enter QC</span>
                                <ArrowRight size={12} className="text-emerald-600" />
                            </button>
                        </div>
                    </div>
                );
            case 'cab_matching_success':
                return (
                    <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
                        <div>
                            <div className="flex items-start justify-between">
                                <div>
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        MATCHING SUCCESS
                                    </span>
                                    <div className="text-3xl font-extrabold text-slate-800 mt-2">
                                        {cabinetStats.matchingSuccessCount}
                                    </div>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0 border border-emerald-100/60">
                                    <CheckCircle2 size={18} />
                                </div>
                            </div>
                        </div>
                        <div className="mt-5 pt-1 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-emerald-600">
                                {cabinetStats.matchingSuccessCount} files matched
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    navigate(`/documents?cabinet=${encodeURIComponent(activeCabinetId)}&matching=success`);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
                            >
                                <Eye size={12} className="text-emerald-600" />
                                <span>View Files</span>
                            </button>
                        </div>
                    </div>
                );
            case 'cab_matching_failed':
                return (
                    <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
                        <div>
                            <div className="flex items-start justify-between">
                                <div>
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        MATCHING FAILED
                                    </span>
                                    <div className="text-3xl font-extrabold text-slate-800 mt-2">
                                        {cabinetStats.matchingFailedCount}
                                    </div>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-400 flex items-center justify-center shrink-0 border border-rose-100/60">
                                    <AlertTriangle size={18} />
                                </div>
                            </div>
                        </div>
                        <div className="mt-5 pt-1 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-rose-500">
                                {cabinetStats.matchingFailedCount} files mismatch
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    navigate(`/documents?cabinet=${encodeURIComponent(activeCabinetId)}&matching=failed`);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
                            >
                                <Eye size={12} className="text-rose-600" />
                                <span>View Files</span>
                            </button>
                        </div>
                    </div>
                );
            case 'cab_extraction_failed':
                return (
                    <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
                        <div>
                            <div className="flex items-start justify-between">
                                <div>
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        EXTRACTION FAILED
                                    </span>
                                    <div className="text-3xl font-extrabold text-slate-800 mt-2">
                                        {cabinetStats.extractionFailedCount}
                                    </div>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0 border border-rose-100/60">
                                    <AlertTriangle size={18} />
                                </div>
                            </div>
                        </div>
                        <div className="mt-5 pt-1 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-rose-500">
                                {cabinetStats.extractionFailedCount} files failed
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    navigate(`/documents?cabinet=${encodeURIComponent(activeCabinetId)}&status=Failed`);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
                            >
                                <Eye size={12} className="text-rose-600" />
                                <span>View Files</span>
                            </button>
                        </div>
                    </div>
                );
            default:
                return null;
        }
    };

    const renderCabinetStdWidgetContent = (cardId) => {
        if (!cabinetStats) return null;
        switch (cardId) {
            case 'cab_std_total_docs':
                return (
                    <StatsCard
                        title="Total Documents"
                        icon={FileText}
                        value={cabinetStats.totalDocs}
                        unit="files"
                        subtitle="Managed files in this cabinet"
                    />
                );
            case 'cab_std_my_docs':
                return (
                    <StatsCard
                        title="My Documents"
                        icon={User}
                        value={cabinetStats.myDocs}
                        unit="owned"
                        subtitle="Created by your user account"
                        colorClass="text-emerald-600 bg-emerald-50 border border-emerald-100/50"
                    />
                );
            case 'cab_std_expiring_docs':
                return (
                    <StatsCard
                        title="Doc Expiring in 10 Days"
                        icon={AlertTriangle}
                        value={cabinetStats.expiringIn10Days}
                        unit="urgent"
                        subtitle="Requires renewal review"
                        colorClass={cabinetStats.expiringIn10Days > 0 ? 'text-amber-600 bg-amber-50 border border-amber-100/50' : 'text-blue-600 bg-blue-50 border border-blue-100/50'}
                    />
                );
            case 'cab_std_checkout_docs':
                return (
                    <StatsCard
                        title="Check Out Document"
                        icon={FileCheck}
                        value={cabinetStats.checkedOutCount}
                        unit="active"
                        subtitle="Currently locked by users"
                        colorClass="text-purple-600 bg-purple-50 border border-purple-100/50"
                    />
                );
            case 'cab_std_expiring_horizon':
                return (
                    <div className="rounded-xl border border-slate-200/60 bg-white p-6 shadow-sm flex flex-col justify-between h-full">
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-sm font-black uppercase tracking-wider text-slate-700">Expiring Documents</h3>
                                <span className="text-[10px] font-black bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full border border-amber-200">
                                    {cabinetStats.expiringIn10Days} Urgent
                                </span>
                            </div>
                            <p className="text-[10px] text-slate-400 font-semibold mb-3">Retention & Expiry distribution horizon</p>

                            <div className="h-40 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        data={[
                                            { name: 'Today', count: cabinetStats.expiryPeriods.today, fill: '#ef4444' },
                                            { name: 'This Wk', count: cabinetStats.expiryPeriods.thisWeek, fill: '#f59e0b' },
                                            { name: '7 Days', count: cabinetStats.expiryPeriods.next7Days, fill: '#3b82f6' },
                                            { name: 'Month', count: cabinetStats.expiryPeriods.thisMonth, fill: '#10b981' },
                                        ]}
                                        margin={{ top: 10, right: 10, left: -25, bottom: 0 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }} />
                                        <YAxis tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false} />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(4px)', borderRadius: '12px', border: '1px solid #e2e8f0', color: '#0f172a', fontSize: '11px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.08)' }}
                                        />
                                        <Bar dataKey="count" name="Documents" radius={[6, 6, 0, 0]}>
                                            <Cell key="exp-0" fill="#ef4444" />
                                            <Cell key="exp-1" fill="#f59e0b" />
                                            <Cell key="exp-2" fill="#3b82f6" />
                                            <Cell key="exp-3" fill="#10b981" />
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>

                            <div className="grid grid-cols-4 gap-1.5 pt-3 border-t border-slate-100 text-center mt-2">
                                <div className="p-1.5 rounded-lg bg-rose-50/70 border border-rose-100">
                                    <span className="text-[9px] font-bold text-rose-600 block uppercase">Today</span>
                                    <span className="text-xs font-black text-rose-700">{cabinetStats.expiryPeriods.today}</span>
                                </div>
                                <div className="p-1.5 rounded-lg bg-amber-50/70 border border-amber-100">
                                    <span className="text-[9px] font-bold text-amber-600 block uppercase">This Wk</span>
                                    <span className="text-xs font-black text-amber-700">{cabinetStats.expiryPeriods.thisWeek}</span>
                                </div>
                                <div className="p-1.5 rounded-lg bg-blue-50/70 border border-blue-100">
                                    <span className="text-[9px] font-bold text-blue-600 block uppercase">7 Days</span>
                                    <span className="text-xs font-black text-blue-700">{cabinetStats.expiryPeriods.next7Days}</span>
                                </div>
                                <div className="p-1.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
                                    <span className="text-[9px] font-bold text-emerald-600 block uppercase">Month</span>
                                    <span className="text-xs font-black text-emerald-700">{cabinetStats.expiryPeriods.thisMonth}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            case 'cab_std_properties':
                return (
                    <div className="rounded-xl border border-slate-200/60 bg-white p-6 shadow-sm flex flex-col justify-between h-full">
                        <div>
                            <h3 className="text-sm font-black uppercase tracking-wider text-slate-600 mb-4">Cabinet Property</h3>
                            <div className="divide-y divide-slate-100">
                                <div className="flex justify-between py-3 text-xs">
                                    <span className="text-slate-600 font-semibold">Cabinet Name</span>
                                    <span className="text-slate-800 font-bold">{cabinetStats.cabinet?.cabinet_name || cabinetStats.cabinet?.name}</span>
                                </div>
                                <div className="flex justify-between py-3 text-xs">
                                    <span className="text-slate-600 font-semibold">No of Documents</span>
                                    <span className="text-slate-800 font-bold">{cabinetStats.totalDocs}</span>
                                </div>
                                <div className="flex justify-between py-3 text-xs">
                                    <span className="text-slate-600 font-semibold">Created By</span>
                                    <span className="text-slate-800 font-bold">{cabinetStats.cabinet?.owner || 'admin'}</span>
                                </div>
                                <div className="flex justify-between py-3 text-xs">
                                    <span className="text-slate-600 font-semibold">Created On</span>
                                    <span className="text-slate-800 font-bold">
                                        {cabinetStats.cabinet?.created_at ? new Date(cabinetStats.cabinet.created_at).toLocaleDateString() : '12-02-2026 13:13:54'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            case 'cab_std_checkout_list':
                return (
                    <div className="rounded-xl border border-slate-200/60 bg-white p-6 shadow-sm flex flex-col h-full">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                            <h3 className="text-sm font-black uppercase tracking-wider text-slate-600">CheckOut Documents</h3>
                            <div className="relative w-28 sm:w-36">
                                <Search size={12} className="absolute left-2.5 top-2.5 text-slate-500" />
                                <input
                                    type="text"
                                    placeholder="Search..."
                                    value={checkoutSearch}
                                    onChange={(e) => setCheckoutSearch(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 pl-7 pr-2.5 text-[10px] font-bold outline-none focus:border-blue-500 focus:bg-white"
                                />
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto max-h-[220px] pr-1">
                            {cabinetStats.checkedOutList.length === 0 ? (
                                <div className="flex h-full items-center justify-center text-center">
                                    <p className="text-xs font-semibold text-slate-600 py-10">No Documents are checked out.</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {cabinetStats.checkedOutList.map(doc => {
                                        const fileMeta = getFileIcon(doc.document_name);
                                        return (
                                            <div key={doc.name} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <fileMeta.icon size={14} className="text-blue-500" />
                                                    <p className="font-bold text-slate-700 truncate">{doc.document_name}</p>
                                                </div>
                                                <button
                                                    onClick={() => handleToggleCheckout(doc.name)}
                                                    className="text-[10px] text-blue-600 hover:text-blue-700 font-bold border border-blue-100 rounded bg-blue-50 px-2 py-0.5"
                                                >
                                                    Check In
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                );
            case 'cab_std_doc_status':
                return renderDocumentStatusCard();
            case 'cab_std_intake_flow':
                return renderDailyFlowCard();
            case 'cab_std_three_way_detail':
                return renderThreeWayCard();
            case 'cab_std_workflow_pending':
                return renderWorkflowCard();
            case 'cab_std_bookmarks':
                return renderBookmarksCard();
            case 'cab_std_monthly_analytics':
                return (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col justify-between h-full min-h-0">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-wider text-slate-600">Monthly Document Analytics</h3>
                                <p className="text-xs font-bold text-slate-800 mt-1">Documents Created per month</p>
                            </div>
                        </div>
                        <div className="flex-1 w-full min-h-[180px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={cabinetStats.monthlyDocs} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorCountCab" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.2} />
                                            <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                    <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }} />
                                    <YAxis tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }} />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(4px)', borderRadius: '12px', border: '1px solid #e2e8f0', color: '#0f172a', fontSize: '11px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.08)' }}
                                    />
                                    <Area type="monotone" dataKey="count" stroke="#2563eb" strokeWidth={2} fillOpacity={1} fill="url(#colorCountCab)" />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                );
            case 'cab_std_storage_usage':
                return (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col justify-between h-full min-h-0">
                        <div>
                            <h3 className="text-sm font-black uppercase tracking-wider text-slate-600 mb-4">Storage Usage</h3>
                            <div className="space-y-4">
                                <div className="flex items-end justify-between">
                                    <div>
                                        <p className="text-[10px] text-slate-600 font-bold uppercase">Used Storage</p>
                                        <p className="text-2xl font-bold text-slate-800 mt-1">{formatStorage(cabinetStats.storageUsed)}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] text-slate-600 font-bold uppercase">Storage Limit</p>
                                        <p className="text-xs font-bold text-slate-600 mt-1">100.00 GB</p>
                                    </div>
                                </div>
                                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/40">
                                    <div className="h-full bg-blue-600 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, (cabinetStats.storageUsed || 0) / 1024)}%` }} />
                                </div>
                                <p className="text-[10px] text-slate-600 font-semibold leading-relaxed">
                                    Your storage rolls up dynamically based on current encrypted file versions.
                                </p>
                            </div>
                        </div>
                    </div>
                );
            case 'cab_std_recent_uploads':
                return (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col h-full min-h-0">
                        <h3 className="text-sm font-black uppercase tracking-wider text-slate-600 mb-4">Recent Uploads</h3>
                        {(cabinetStats.documents || []).length === 0 ? (
                            <EmptyState title="No uploads found" message="This cabinet does not contain any uploaded files." type="documents" />
                        ) : (
                            <div className="divide-y divide-slate-100 flex-1 overflow-y-auto">
                                {(cabinetStats.documents || []).slice(0, 5).map(doc => {
                                    const fileMeta = getFileIcon(doc.document_name);
                                    return (
                                        <div key={doc.name} className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50/40 rounded-xl px-2 transition-colors">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${fileMeta.color}`}>
                                                    <fileMeta.icon size={15} />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-slate-700 truncate">{doc.document_name}</p>
                                                    <p className="text-[9px] text-slate-600 font-bold">Uploaded {new Date(doc.creation).toLocaleDateString()}</p>
                                                </div>
                                            </div>
                                            <button onClick={() => handleDocumentView(doc)} className="text-xs text-blue-600 hover:text-blue-700 font-bold flex items-center gap-0.5 cursor-pointer">
                                                <Eye size={12} />
                                                Preview
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );
            case 'cab_std_activity_timeline':
                return (
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col h-full min-h-0">
                        <h3 className="text-sm font-black uppercase tracking-wider text-slate-600 mb-4">Activity Timeline</h3>
                        {(cabinetStats.timelineEvents || []).length === 0 ? (
                            <p className="text-xs text-slate-600 font-bold text-center py-10">No recent activity logs.</p>
                        ) : (
                            <div className="space-y-4 max-h-[300px] overflow-y-auto pr-1 flex-1">
                                {(cabinetStats.timelineEvents || []).map((evt, idx) => (
                                    <div key={idx} className="flex gap-3">
                                        <div className="flex flex-col items-center">
                                            <div className={`w-2.5 h-2.5 rounded-full mt-1 ${evt.color || 'bg-blue-600'}`} />
                                            <div className="w-[1px] flex-1 bg-slate-200 mt-1.5" />
                                        </div>
                                        <div className="pb-3 min-w-0">
                                            <p className="text-xs font-bold text-slate-700">
                                                <span className="text-blue-600">{evt.user}</span>: {evt.action}
                                            </p>
                                            <span className="text-[9px] text-slate-600 font-bold">
                                                {formatTime(evt.time)} · {formatDate(evt.time)}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                );
            default:
                return null;
        }
    };

    if (loading) {
        return (
            <div className="flex h-screen flex-col items-center justify-center bg-slate-50/50">
                <Loader2 size={32} className="text-blue-600 animate-spin" />
                <p className="mt-4 text-xs font-bold uppercase tracking-widest text-slate-600">Loading Dashboard Metrics...</p>
            </div>
        );
    }
    return (
        <div className="px-5 sm:px-6 py-5 space-y-6">
            {/* Top Bar matching Image 2 */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-1">
                <div>
                    <div className="flex items-center gap-2 mb-1.5">
                        <span className="bg-blue-600 text-white text-[10px] font-black tracking-wider uppercase px-2.5 py-0.5 rounded-full shadow-2xs">
                            DASHBOARD
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                            {currentTime}
                        </span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight uppercase">
                        {activeCabinetId ? `${activeCabinetName || 'Cabinet'} Dashboard` : 'USER DASHBOARD'}
                    </h1>
                    <p className="text-xs text-slate-500 mt-0.5 font-medium">
                        A quick snapshot of your active cabinets and workspace metrics.
                    </p>
                </div>

                {/* Right Controls: Customize, Cabinet dropdown, Date Filter Popover, Reset, and Sync */}
                <div className="flex items-center flex-wrap gap-2.5 shrink-0">
                    {/* 1. CUSTOMIZE DASHBOARD BUTTON (Hidden in Extraction View per user request) */}
                    {!(activeCabinetId && isExtractionView) && (
                        <button
                            type="button"
                            onClick={handleToggleEditMode}
                            className={`flex items-center gap-1.5 px-3.5 h-10 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-2xs shrink-0 ${
                                isWidgetEditMode
                                    ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-sm'
                                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200/90 hover:border-slate-300'
                            }`}
                            title={isWidgetEditMode ? "Exit Customization Mode" : "Customize Dashboard Layout"}
                            aria-label="Customize Layout"
                        >
                            <Pencil size={14} className={isWidgetEditMode ? "text-white" : "text-slate-600"} />
                            <span>Customize</span>
                        </button>
                    )}

                    {/* All other top controls hidden during customization mode per user request */}
                    {!isWidgetEditMode && (
                        <>
                            {/* 2. CABINET DROPDOWN (Filters current dashboard without leaving page; switches cabinet inside Cabinet Dashboard) */}
                            <DashboardCabinetDropdown
                                cabinets={cabinets}
                                value={activeCabinetId || cabinetFilter}
                                onChange={(val) => {
                                    if (activeCabinetId) {
                                        handleSetActiveCabinetId(val || null);
                                    } else {
                                        setCabinetFilter(val || '');
                                    }
                                }}
                            />

                            {/* Cabinet View Toggle Switch ("dongle") - Standard View (default, switch OFF) vs 3-Way Matching Dashboard (switch ON) */}
                            {activeCabinetId && (
                                <div className="flex items-center gap-2.5 bg-white border border-slate-200/90 rounded-2xl px-3.5 py-1.5 shadow-2xs h-10 shrink-0">
                                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 select-none whitespace-nowrap">
                                        3-Way Matching Dashboard
                                    </span>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={isExtractionView}
                                        aria-label="3-Way Matching Dashboard"
                                        onClick={() => handleToggleExtractionView(!isExtractionView)}
                                        title={isExtractionView ? "Switch to Standard View" : "Switch to 3-Way Matching Dashboard"}
                                        className={`relative inline-flex h-6 w-12 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#2b3a72]/30 ${
                                            isExtractionView ? 'bg-[#2b3a72]' : 'bg-slate-300'
                                        }`}
                                    >
                                        <span
                                            className={`pointer-events-none block h-5 w-5 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out ${
                                                isExtractionView ? 'translate-x-6' : 'translate-x-0'
                                            }`}
                                        />
                                    </button>
                                </div>
                            )}

                            {/* 3. DATE RANGE FILTER POPOVER (Shown on both Client Dashboard and Cabinet Dashboard matching demo) */}
                            <DashboardDateFilterPopover
                                startDate={startDateFilter}
                                endDate={endDateFilter}
                                onStartDateChange={setStartDateFilter}
                                onEndDateChange={setEndDateFilter}
                                onReset={() => {
                                    setStartDateFilter('');
                                    setEndDateFilter('');
                                }}
                            />

                            {/* RESET BUTTON (Shown automatically when any filter is selected) */}
                            {((!activeCabinetId && cabinetFilter) || startDateFilter || endDateFilter || searchQuery) && (
                                <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    disabled={isSyncing || refreshing}
                                    className="h-10 px-4 text-sm font-bold text-white bg-[#00a86b] hover:bg-[#00925c] rounded-xl shadow-sm hover:shadow-md transition-all flex items-center gap-2 cursor-pointer shrink-0"
                                    title="Reset all filters"
                                >
                                    <RotateCcw size={15} className={isSyncing || refreshing ? "animate-spin text-white" : "text-white"} />
                                    <span>Reset</span>
                                </button>
                            )}

                            {/* 4. SYNC BUTTON (Smooth full 360-degree rotation on click) */}
                            <button
                                type="button"
                                onClick={handleSyncClick}
                                disabled={isSyncing || refreshing}
                                className="flex items-center justify-center gap-2 px-5 h-10 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-sm font-bold shadow-sm hover:shadow-md transition-all cursor-pointer shrink-0"
                                title="Sync Workspace Metrics"
                            >
                                <RefreshCw
                                    size={16}
                                    style={{
                                        transform: `rotate(${syncRotation}deg)`,
                                        transition: 'transform 0.85s cubic-bezier(0.4, 0, 0.2, 1)'
                                    }}
                                    className="text-white shrink-0"
                                />
                                <span>Sync</span>
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Sub-view router: Cabinet-Specific detail dashboard */}
            {activeCabinetId && cabinetStats ? (
                <div className="space-y-6">
                    {/* Back navigation (hidden in customization mode per user request) */}
                    {!isWidgetEditMode && (
                        <div className="flex items-center">
                            <button
                                onClick={() => handleSetActiveCabinetId(null)}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700"
                            >
                                <ChevronLeft size={16} />
                                Back to Client Dashboard
                            </button>
                        </div>
                    )}

                    {/* Customization Mode Banner in Cabinet Dashboard */}
                    {isWidgetEditMode && (
                        <div className="sticky top-2 z-40 flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-100/95 backdrop-blur-md text-slate-900 rounded-2xl shadow-md border border-slate-300/80 animate-fadeIn">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
                                    <Move size={16} />
                                </div>
                                <div>
                                    <h4 className="text-xs sm:text-sm font-black tracking-wide uppercase text-slate-800 flex items-center gap-2">
                                        <span>Cabinet Customization Mode</span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">Move & Resize</span>
                                    </h4>
                                    <p className="text-[11px] text-slate-600 font-medium">
                                        Click and drag any card to reorder. Hover or touch any card to resize with edge bars <span className="text-blue-600 font-bold">||</span> or corner brackets <span className="text-blue-600 font-bold">_|</span>.
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                                {(deletedCabinetCards.length > 0 || deletedCabinetStdWidgets.length > 0) && (
                                    <div className="relative" ref={cabAddCardDropdownRef}>
                                        <button
                                            type="button"
                                            onClick={() => setIsCabAddCardOpen(prev => !prev)}
                                            className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 rounded-xl text-xs font-bold transition-all border border-emerald-300 hover:border-emerald-400 cursor-pointer flex items-center gap-2 shadow-2xs group"
                                            title="Add removed cards back to cabinet"
                                        >
                                            <div className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                                                <Plus size={11} strokeWidth={2.8} />
                                            </div>
                                            <span>Add Card</span>
                                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white leading-none shadow-2xs">
                                                {deletedCabinetCards.length + deletedCabinetStdWidgets.length}
                                            </span>
                                            <ChevronDown size={13} className={`text-emerald-700 transition-transform duration-200 ${isCabAddCardOpen ? 'rotate-180' : ''}`} />
                                        </button>

                                        {isCabAddCardOpen && (
                                            <div className="absolute right-0 top-full mt-2 w-80 sm:w-88 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 animate-fadeIn overflow-hidden">
                                                {/* Header */}
                                                <div className="px-4 py-3 bg-gradient-to-r from-slate-50 via-emerald-50/40 to-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shadow-2xs shrink-0">
                                                            <LayoutGrid size={14} strokeWidth={2.2} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5">
                                                                <h5 className="text-xs font-bold text-slate-800 truncate">Add Removed Cards</h5>
                                                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                                                                    {deletedCabinetCards.length + deletedCabinetStdWidgets.length}
                                                                </span>
                                                            </div>
                                                            <p className="text-[10px] text-slate-500 font-medium truncate">Click any card to place it back on cabinet</p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCabAddCardOpen(false)}
                                                        className="w-6 h-6 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                                                        title="Close"
                                                    >
                                                        <X size={13} strokeWidth={2.2} />
                                                    </button>
                                                </div>

                                                {/* Card List */}
                                                <div className="p-2 space-y-1.5 max-h-80 overflow-y-auto">
                                                    {deletedCabinetCards.map(widget => {
                                                        const meta = getWidgetMeta(widget.id);
                                                        const MetaIcon = meta.icon;
                                                        return (
                                                            <button
                                                                key={widget.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    handleRestoreCabinetCard(widget);
                                                                    if ((deletedCabinetCards.length + deletedCabinetStdWidgets.length) <= 1) setIsCabAddCardOpen(false);
                                                                }}
                                                                className="w-full text-left p-2.5 rounded-xl border border-slate-200/70 hover:border-emerald-300 bg-white hover:bg-emerald-50/50 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between gap-3 group cursor-pointer"
                                                            >
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-slate-200/60 ${meta.color}`}>
                                                                        <MetaIcon size={15} strokeWidth={2} />
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <h6 className="text-xs font-bold text-slate-800 group-hover:text-emerald-900 truncate">
                                                                            {widget.title || widget.id}
                                                                        </h6>
                                                                        <span className="text-[10px] font-semibold text-slate-400 block">
                                                                            {meta.category}
                                                                        </span>
                                                                    </div>
                                                                </div>

                                                                <div className="shrink-0 flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 group-hover:bg-emerald-600 group-hover:text-white px-2.5 py-1 rounded-lg transition-all shadow-2xs">
                                                                    <Plus size={12} strokeWidth={2.5} />
                                                                    <span>Add</span>
                                                                </div>
                                                            </button>
                                                        );
                                                    })}

                                                    {deletedCabinetStdWidgets.map(widget => {
                                                        const meta = getWidgetMeta(widget.id);
                                                        const MetaIcon = meta.icon;
                                                        return (
                                                            <button
                                                                key={widget.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    handleRestoreCabinetStdWidget(widget);
                                                                    if ((deletedCabinetCards.length + deletedCabinetStdWidgets.length) <= 1) setIsCabAddCardOpen(false);
                                                                }}
                                                                className="w-full text-left p-2.5 rounded-xl border border-slate-200/70 hover:border-emerald-300 bg-white hover:bg-emerald-50/50 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between gap-3 group cursor-pointer"
                                                            >
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-slate-200/60 ${meta.color}`}>
                                                                        <MetaIcon size={15} strokeWidth={2} />
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <h6 className="text-xs font-bold text-slate-800 group-hover:text-emerald-900 truncate">
                                                                            {widget.title || widget.id}
                                                                        </h6>
                                                                        <span className="text-[10px] font-semibold text-slate-400 block">
                                                                            {meta.category}
                                                                        </span>
                                                                    </div>
                                                                </div>

                                                                <div className="shrink-0 flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 group-hover:bg-emerald-600 group-hover:text-white px-2.5 py-1 rounded-lg transition-all shadow-2xs">
                                                                    <Plus size={12} strokeWidth={2.5} />
                                                                    <span>Add</span>
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>

                                                {/* Footer with Restore All */}
                                                {(deletedCabinetCards.length + deletedCabinetStdWidgets.length) > 1 && (
                                                    <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                                                        <span className="text-[11px] text-slate-500 font-medium">Want everything back?</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                deletedCabinetCards.forEach(w => handleRestoreCabinetCard(w));
                                                                deletedCabinetStdWidgets.forEach(w => handleRestoreCabinetStdWidget(w));
                                                                setIsCabAddCardOpen(false);
                                                            }}
                                                            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer"
                                                        >
                                                            <Plus size={12} strokeWidth={2.5} />
                                                            <span>Restore All ({deletedCabinetCards.length + deletedCabinetStdWidgets.length})</span>
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={handleUndoStep}
                                    disabled={undoHistory.length === 0}
                                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 shadow-2xs ${
                                        undoHistory.length > 0
                                            ? 'bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border-slate-300 cursor-pointer'
                                            : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                                    }`}
                                    title={undoHistory.length > 0 ? `Undo last action (${undoHistory.length} step${undoHistory.length > 1 ? 's' : ''} available)` : 'No actions to undo'}
                                >
                                    <RotateCcw size={13} className={undoHistory.length > 0 ? "text-slate-500" : "text-slate-300"} />
                                    <span>Undo{undoHistory.length > 0 ? ` (${undoHistory.length})` : ''}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleRestoreOriginalLayout}
                                    className="px-3.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-bold transition-all border border-slate-300 cursor-pointer flex items-center gap-1.5 shadow-2xs"
                                    title="Restore pristine original layout"
                                >
                                    <RotateCcw size={13} className="text-slate-500" />
                                    <span>Original</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveCustomLayout}
                                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:shadow-md cursor-pointer flex items-center gap-1.5"
                                    title="Save changes and exit customization mode"
                                >
                                    <Check size={14} className="text-white" />
                                    <span>Save</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {isExtractionView ? (
                        <div 
                            className="space-y-6 animate-fadeIn"
                            onDragOver={(e) => {
                                if (!isWidgetEditMode) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                updateEmptyDropPreview(e);
                            }}
                            onDrop={(e) => {
                                if (!isWidgetEditMode) return;
                                e.preventDefault();
                                e.stopPropagation();
                                const sourceId = draggedWidgetRef.current || draggedWidgetId;
                                const targetEl = e.target.closest('[data-widget-id]');
                                const targetId = targetEl ? targetEl.getAttribute('data-widget-id') : null;
                                if (sourceId && targetId && targetId !== sourceId) {
                                    handleWidgetDrop(e, targetId);
                                } else if (sourceId && !targetId) {
                                    handleAnyEmptySpaceDrop(e, sourceId);
                                }
                                setEmptyDropTarget(null);
                                draggedWidgetRef.current = null;
                                setDraggedWidgetId(null);
                                setDragOverWidgetId(null);
                            }}
                        >
                            {/* Top 5 Extraction & Matching Cards (Movable and Height Resizable) */}
                            <div 
                                className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
                                onDragOver={(e) => {
                                    if (!isWidgetEditMode) return;
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    updateEmptyDropPreview(e);
                                }}
                                onDrop={(e) => {
                                    if (!isWidgetEditMode) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const sourceId = draggedWidgetRef.current || draggedWidgetId;
                                    const targetEl = e.target.closest('[data-widget-id]');
                                    const targetId = targetEl ? targetEl.getAttribute('data-widget-id') : dragOverWidgetId;
                                    if (sourceId && targetId && targetId !== sourceId) {
                                        handleWidgetDrop(e, targetId);
                                    } else if (sourceId && !targetId) {
                                        handleAnyEmptySpaceDrop(e, sourceId);
                                    }
                                    setEmptyDropTarget(null);
                                    draggedWidgetRef.current = null;
                                    setDraggedWidgetId(null);
                                    setDragOverWidgetId(null);
                                }}
                            >
                                {cabinetCardsLayout.map((widget) => {
                                    const isThisResizing = resizingWidget?.widgetId === widget.id;
                                    return (
                                        <DashboardWidgetWrapper
                                            key={widget.id}
                                            id={widget.id}
                                            title={widget.title}
                                            colSpan={1}
                                            minColSpan={1}
                                            maxColSpan={1}
                                            height={widget.height || 148}
                                            minHeight={140}
                                            maxHeight={220}
                                            isEditMode={isWidgetEditMode}
                                            isResizable={true}
                                            isGrid12={false}
                                            isDragging={draggedWidgetId === widget.id}
                                            isDragOver={dragOverWidgetId === widget.id}
                                            dragOverPosition={dragOverWidgetId === widget.id ? dragOverPosition : 'after'}
                                            isResizing={isThisResizing}
                                            resizingHeight={isThisResizing ? resizingWidget?.height : null}
                                            resizingGhostWidth={isThisResizing ? resizingWidget?.ghostWidth : null}
                                            resizingGhostHeight={isThisResizing ? resizingWidget?.ghostHeight : null}
                                            resizingAxis={isThisResizing ? resizingWidget?.axis : null}
                                            onEdgeResizeStart={handleEdgeResizeStart}
                                            onDragStart={handleWidgetDragStart}
                                            onDragOver={handleWidgetDragOver}
                                            onDrop={handleWidgetDrop}
                                            onDragEnd={handleWidgetDragEnd}
                                            onTouchDragStart={handleTouchDragStart}
                                            onTouchDragMove={handleTouchDragMove}
                                            onTouchDragEnd={handleTouchDragEnd}
                                            onDelete={handleDeleteCabinetCard}
                                        >
                                            {renderCabinetCardContent(widget.id)}
                                        </DashboardWidgetWrapper>
                                    );
                                })}
                                {/* Active visual placeholder when dragging over empty space in Cabinet Extraction cards */}
                                {emptyDropTarget?.type === 'cab_cards' && (
                                    <div
                                        className="rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/50 flex flex-col items-center justify-center p-4 text-blue-600 animate-pulse select-none pointer-events-none shadow-inner"
                                        style={{ minHeight: '148px' }}
                                    >
                                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 mb-1.5 shadow-2xs">
                                            <Plus size={18} className="stroke-[2.5]" />
                                        </div>
                                        <span className="text-xs font-bold text-blue-700">Drop Card Here</span>
                                    </div>
                                )}
                            </div>

                            {/* Bottom Section: Document List Table matching Image 2 */}
                            <div className="rounded-2xl border border-slate-100/80 bg-white p-6 shadow-xs space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <h2 className="text-base font-extrabold text-slate-800 tracking-tight">
                                        Document List
                                    </h2>
                                    <div className="flex items-center gap-2.5">
                                        <div className="relative">
                                            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                            <input
                                                type="text"
                                                value={checkoutSearch}
                                                onChange={(e) => setCheckoutSearch(e.target.value)}
                                                placeholder="Search by document, invoice, status..."
                                                className="pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 w-64 sm:w-72 text-slate-800 placeholder:text-slate-400 shadow-2xs font-medium transition-all"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleOpenFilters}
                                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer shadow-2xs hover:shadow-xs border ${
                                                (statusFilter || startDateFilter || endDateFilter || matchingStatusFilter)
                                                    ? 'bg-blue-50 text-blue-800 border-blue-300 ring-2 ring-blue-200/50'
                                                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200/90 hover:border-slate-300'
                                            }`}
                                        >
                                            <Filter size={15} className={(statusFilter || startDateFilter || endDateFilter || matchingStatusFilter) ? "text-blue-600" : "text-slate-500"} />
                                            <span>Filters</span>
                                            {(statusFilter || startDateFilter || endDateFilter || matchingStatusFilter) && (
                                                <span className="w-2 h-2 rounded-full bg-blue-600 inline-block animate-pulse" />
                                            )}
                                        </button>
                                        {(statusFilter || startDateFilter || endDateFilter || matchingStatusFilter) && (
                                            <button
                                                type="button"
                                                onClick={handleResetFilters}
                                                className="px-2.5 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all cursor-pointer border border-rose-200/60 flex items-center gap-1.5"
                                                title="Clear filters"
                                            >
                                                <RotateCcw size={12} />
                                                Clear Filter
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="overflow-x-auto pb-2">
                                    <table className="w-full text-left text-xs border-collapse min-w-[1000px]">
                                        <thead>
                                            <tr className="border-b border-slate-200/80 bg-slate-50/50 text-slate-900 font-bold text-[12px]">
                                                <th className="py-3 px-3">Document Name</th>
                                                <th className="py-3 px-3">Invoice Number</th>
                                                <th className="py-3 px-3">Total Amount</th>
                                                <th className="py-3 px-3">Status</th>
                                                <th className="py-3 px-3">Matching Status</th>
                                                <th className="py-3 px-3">Created By</th>
                                                <th className="py-3 px-3">Created At</th>
                                                <th className="py-3 px-3 text-center">Matching Details</th>
                                                <th className="py-3 px-3 text-center">Validation Result</th>
                                                <th className="py-3 px-3 text-center">Action</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {filteredTableDocuments.length === 0 ? (
                                                <tr>
                                                    <td colSpan={10} className="text-center py-10 text-slate-400 font-medium text-xs">
                                                        No documents available matching the selected filters.
                                                    </td>
                                                </tr>
                                            ) : (
                                                paginatedTableDocuments.map((doc, idx) => {
                                                    const matchInfo = getDocumentMatchStatusInfo(doc);
                                                    const isSuccess = matchInfo.isSuccess;
                                                    const isMismatch = matchInfo.isMismatch;
                                                    const displayMatchStatus = matchInfo.text;

                                                    const displayStatus = getDocumentDisplayStatus(doc);
                                                    let statusBadgeBg = 'bg-[#00a887]';
                                                    if (displayStatus === 'Failed') {
                                                         statusBadgeBg = 'bg-[#ef4444]';
                                                     } else if (displayStatus === 'Completed') {
                                                         statusBadgeBg = 'bg-[#00a887]';
                                                     } else if (displayStatus === 'Pending Approval') {
                                                         statusBadgeBg = 'bg-[#f59e0b]';
                                                     } else {
                                                         statusBadgeBg = 'bg-[#00a887]';
                                                     }

                                                    const invoiceNumber = getDocInvoiceNumber(doc);
                                                    const totalAmount = getDocTotalAmount(doc);
                                                    const createdBy = doc.owner ? doc.owner.split('@')[0] : (doc.created_by || 'admin');
                                                    const createdAt = doc.creation ? (formatDate(doc.creation) + ' ' + formatTime(doc.creation)) : (doc.created_at ? formatDate(doc.created_at) : 'ΓÇö');

                                                    return (
                                                        <tr key={doc.name || idx} className="hover:bg-slate-50/70 transition-colors border-b border-slate-100">
                                                            <td className="py-3 px-3 font-semibold text-slate-800 text-[12px] truncate max-w-[200px]" title={doc.document_name || doc.name}>
                                                                {doc.document_name || doc.name}
                                                            </td>
                                                            <td className="py-3 px-3 text-slate-700 font-mono text-[11px]">
                                                                {invoiceNumber}
                                                            </td>
                                                            <td className="py-3 px-3 font-semibold text-slate-800">
                                                                {totalAmount}
                                                            </td>
                                                            <td className="py-3 px-3 whitespace-nowrap">
                                                                <span className={`inline-flex items-center justify-center min-w-[65px] text-center px-2 py-0.5 rounded text-[10px] font-bold text-white shadow-2xs ${statusBadgeBg}`}>
                                                                    {displayStatus}
                                                                </span>
                                                            </td>
                                                            <td className="py-3 px-3 whitespace-nowrap">
                                                                <span className={`inline-flex items-center justify-center min-w-[75px] text-center px-2 py-0.5 rounded text-[10px] font-bold text-white shadow-2xs ${
                                                                    isSuccess ? 'bg-[#00a887]' : (isMismatch ? 'bg-[#ff6452]' : 'bg-slate-400')
                                                                }`}>
                                                                    {displayMatchStatus}
                                                                </span>
                                                            </td>
                                                            <td className="py-3 px-3 text-slate-700">
                                                                {createdBy}
                                                            </td>
                                                            <td className="py-3 px-3 text-slate-600 whitespace-nowrap text-[11px]">
                                                                {createdAt}
                                                            </td>
                                                            <td className="py-3 px-3 text-center">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => navigate(`/documents/${doc.name}/3way-match`, { state: { fromCabinet: activeCabinetId } })}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
                                                                >
                                                                    <Eye size={12} className="text-blue-600" />
                                                                    <span>View Match</span>
                                                                </button>
                                                            </td>
                                                            <td className="py-3 px-3 text-center">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => navigate(`/documents/${doc.name}`, { state: { fromCabinet: activeCabinetId } })}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/90 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
                                                                >
                                                                    <Eye size={12} className="text-slate-500" />
                                                                    <span>View Invoice</span>
                                                                </button>
                                                            </td>
                                                            <td className="py-3 px-3 text-center">
                                                                <div className="flex items-center justify-center gap-2.5">
                                                                    {downloadedDocIds.has(doc.name) ? (
                                                                        <div className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-[#ecfdf5] text-[#10b981] border border-[#a7f3d0]/60 shadow-2xs animate-in fade-in zoom-in-75 duration-200" title="Downloaded!">
                                                                            <Check size={16} className="stroke-[2.5]" />
                                                                        </div>
                                                                    ) : (
                                                                        <button
                                                                            type="button"
                                                                            title="Download Document"
                                                                            onClick={async () => {
                                                                                try {
                                                                                    const fileName = doc.document_name || doc.name || 'document';
                                                                                    const downloadUrl = `/api/documents/${doc.name}/download`;
                                                                                    const res = await fetch(downloadUrl);
                                                                                    if (res.ok) {
                                                                                        const blob = await res.blob();
                                                                                        const blobUrl = URL.createObjectURL(blob);
                                                                                        const a = document.createElement('a');
                                                                                        a.href = blobUrl;
                                                                                        a.download = fileName;
                                                                                        document.body.appendChild(a);
                                                                                        a.click();
                                                                                        document.body.removeChild(a);
                                                                                        URL.revokeObjectURL(blobUrl);

                                                                                        // Show green tick for 3 seconds then revert
                                                                                        setDownloadedDocIds(prev => new Set(prev).add(doc.name));
                                                                                        setTimeout(() => {
                                                                                            setDownloadedDocIds(prev => {
                                                                                                const next = new Set(prev);
                                                                                                next.delete(doc.name);
                                                                                                return next;
                                                                                            });
                                                                                        }, 3000);
                                                                                    } else {
                                                                                        const errData = await res.json().catch(() => null);
                                                                                        console.error('Download failed:', errData);
                                                                                        alert(errData?.message || 'File not found in storage. Please re-upload or contact admin.');
                                                                                    }
                                                                                } catch (e) {
                                                                                    console.error('Download error:', e);
                                                                                    alert('Could not download file. Please check connection and try again.');
                                                                                }
                                                                            }}
                                                                            className="text-slate-400 hover:text-emerald-600 cursor-pointer transition-colors p-1"
                                                                        >
                                                                            <Download size={15} />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })

                                            )}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Fixed Bottom Pagination Bar */}
                                <div className="sticky bottom-0 bg-white/95 backdrop-blur-sm z-20 -mx-6 -mb-6 px-6 py-3.5 border-t border-slate-200/90 rounded-b-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 font-semibold shadow-xs">
                                    <div className="text-slate-600 font-bold">
                                        {filteredTableDocuments.length > docListPageSize ? (
                                            `Showing ${(docListPage - 1) * docListPageSize + 1} to ${Math.min(docListPage * docListPageSize, filteredTableDocuments.length)} of ${filteredTableDocuments.length} records`
                                        ) : (
                                            `Showing ${filteredTableDocuments.length} records`
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={docListPage <= 1}
                                            onClick={() => setDocListPage(p => Math.max(1, p - 1))}
                                            className="px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs cursor-pointer"
                                        >
                                            Prev
                                        </button>
                                        <span className="px-3 text-slate-600 font-bold text-xs whitespace-nowrap">
                                            Page {docListPage} of {totalDocPages}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={docListPage >= totalDocPages}
                                            onClick={() => setDocListPage(p => Math.min(totalDocPages, p + 1))}
                                            className="px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs cursor-pointer"
                                        >
                                            Next
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <>


                    {/* Top Statistics Cards (Movable, Reorderable & Resizable with strictly bounded 140-180px height & 160-260px width) */}
                    <div 
                        className="flex flex-wrap gap-4 sm:gap-6 w-full items-start"
                        onDragOver={(e) => {
                            if (!isWidgetEditMode) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            updateEmptyDropPreview(e);
                        }}
                        onDrop={(e) => {
                            if (!isWidgetEditMode) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const sourceId = draggedWidgetRef.current || draggedWidgetId;
                            const targetEl = e.target.closest('[data-widget-id]');
                            const targetId = targetEl ? targetEl.getAttribute('data-widget-id') : dragOverWidgetId;
                            if (sourceId && targetId && targetId !== sourceId) {
                                handleWidgetDrop(e, targetId);
                            } else if (sourceId && !targetId) {
                                handleAnyEmptySpaceDrop(e, sourceId);
                            }
                            setEmptyDropTarget(null);
                            draggedWidgetRef.current = null;
                            setDraggedWidgetId(null);
                            setDragOverWidgetId(null);
                        }}
                    >
                        {cabinetStdKpiWidgets.map((widget) => {
                            const isThisResizing = resizingWidget?.widgetId === widget.id;
                            return (
                                <DashboardWidgetWrapper
                                    key={widget.id}
                                    id={widget.id}
                                    title={widget.title}
                                    colSpan={1}
                                    minColSpan={1}
                                    maxColSpan={1}
                                    width={widget.width}
                                    minWidth={160}
                                    maxWidth={260}
                                    height={widget.height || 160}
                                    minHeight={140}
                                    maxHeight={180}
                                    isEditMode={isWidgetEditMode}
                                    isResizable={true}
                                    isGrid12={false}
                                    isDragging={draggedWidgetId === widget.id}
                                    isDragOver={dragOverWidgetId === widget.id}
                                    dragOverPosition={dragOverWidgetId === widget.id ? dragOverPosition : 'after'}
                                    isResizing={isThisResizing}
                                    resizingWidth={isThisResizing ? resizingWidget?.width : null}
                                    resizingHeight={isThisResizing ? resizingWidget?.height : null}
                                    resizingGhostWidth={isThisResizing ? resizingWidget?.ghostWidth : null}
                                    resizingGhostHeight={isThisResizing ? resizingWidget?.ghostHeight : null}
                                    resizingAxis={isThisResizing ? resizingWidget?.axis : null}
                                    onEdgeResizeStart={handleEdgeResizeStart}
                                    onDragStart={handleWidgetDragStart}
                                    onDragOver={handleWidgetDragOver}
                                    onDrop={handleWidgetDrop}
                                    onDragEnd={handleWidgetDragEnd}
                                    onTouchDragStart={handleTouchDragStart}
                                    onTouchDragMove={handleTouchDragMove}
                                    onTouchDragEnd={handleTouchDragEnd}
                                    onDelete={handleDeleteCabinetStdWidget}
                                >
                                    {renderCabinetStdWidgetContent(widget.id)}
                                </DashboardWidgetWrapper>
                            );
                        })}
                        {/* Active visual placeholder when dragging over empty space in Cabinet Standard KPI cards */}
                        {emptyDropTarget?.type === 'cab_std_kpi' && (
                            <div
                                className="rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/50 flex flex-col items-center justify-center p-4 text-blue-600 animate-pulse select-none pointer-events-none shadow-inner"
                                style={{ width: '190px', height: '160px', flex: '0 0 190px' }}
                            >
                                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 mb-1.5 shadow-2xs">
                                    <Plus size={18} className="stroke-[2.5]" />
                                </div>
                                <span className="text-xs font-bold text-blue-700">Drop KPI Here</span>
                            </div>
                        )}
                    </div>

                    {/* Middle Section (Expiring Documents, Cabinet Properties, Checkout Documents) - Movable & Resizable */}
                    <div 
                        className="grid grid-cols-12 gap-6 w-full items-start [grid-auto-flow:dense]"
                        onDragOver={(e) => {
                            if (!isWidgetEditMode) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            updateEmptyDropPreview(e);
                        }}
                        onDrop={(e) => {
                            if (!isWidgetEditMode) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const sourceId = draggedWidgetRef.current || (e.dataTransfer && e.dataTransfer.getData('text/plain')) || draggedWidgetId;
                            const targetEl = e.target.closest('[data-widget-id]');
                            const targetId = targetEl ? targetEl.getAttribute('data-widget-id') : null;
                            if (sourceId && targetId && targetId !== sourceId) {
                                handleWidgetDrop(e, targetId);
                            } else if (sourceId && !targetId) {
                                handleAnyEmptySpaceDrop(e, sourceId);
                            }
                            setEmptyDropTarget(null);
                            draggedWidgetRef.current = null;
                            setDraggedWidgetId(null);
                            setDragOverWidgetId(null);
                        }}
                    >
                        {cabinetStdMainWidgets.map((widget) => {
                            const isThisResizing = resizingWidget?.widgetId === widget.id;
                            return (
                                <DashboardWidgetWrapper
                                    key={widget.id}
                                    id={widget.id}
                                    title={widget.title}
                                    colSpan={widget.colSpan || 4}
                                    minColSpan={widget.minColSpan || 3}
                                    maxColSpan={widget.maxColSpan || 12}
                                    height={widget.height || 380}
                                    minHeight={widget.minHeight || 280}
                                    maxHeight={widget.maxHeight || 550}
                                    isEditMode={isWidgetEditMode}
                                    isResizable={true}
                                    isGrid12={true}
                                    isDragging={draggedWidgetId === widget.id}
                                    isDragOver={dragOverWidgetId === widget.id}
                                    dragOverPosition={dragOverWidgetId === widget.id ? dragOverPosition : 'after'}
                                    isResizing={isThisResizing}
                                    resizingColSpan={isThisResizing ? (resizingWidget?.targetColSpan || resizingWidget?.colSpan) : null}
                                    resizingHeight={isThisResizing ? (resizingWidget?.targetHeight || resizingWidget?.height) : null}
                                    resizingGhostWidth={isThisResizing ? resizingWidget?.ghostWidth : null}
                                    resizingGhostHeight={isThisResizing ? resizingWidget?.ghostHeight : null}
                                    resizingAxis={isThisResizing ? resizingWidget?.axis : null}
                                    onEdgeResizeStart={handleEdgeResizeStart}
                                    onDragStart={handleWidgetDragStart}
                                    onDragOver={handleWidgetDragOver}
                                    onDrop={handleWidgetDrop}
                                    onDragEnd={handleWidgetDragEnd}
                                    onTouchDragStart={handleTouchDragStart}
                                    onTouchDragMove={handleTouchDragMove}
                                    onTouchDragEnd={handleTouchDragEnd}
                                    onDelete={handleDeleteCabinetStdWidget}
                                >
                                    {renderCabinetStdWidgetContent(widget.id)}
                                </DashboardWidgetWrapper>
                            );
                        })}
                        {/* Active visual placeholder when dragging over empty space in Cabinet Standard Main widgets */}
                        {emptyDropTarget?.type === 'cab_std_main' && (
                            <div
                                className="col-span-4 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/50 flex flex-col items-center justify-center p-6 text-blue-600 animate-pulse select-none pointer-events-none shadow-inner"
                                style={{ minHeight: '280px' }}
                            >
                                <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 mb-2 shadow-2xs">
                                    <Plus size={20} className="stroke-[2.5]" />
                                </div>
                                <span className="text-xs font-bold text-blue-700">Drop Card Here</span>
                            </div>
                        )}
                    </div>
                        </>
                    )}
                </div>
            ) : (
                // ---------------------------------------------------------
                // GLOBAL VIEW PANEL
                // ---------------------------------------------------------
                <div className="space-y-6">
                    {/* Sticky Customization Mode Banner (Clean Grey Theme Matching App) */}
                    {isWidgetEditMode && (
                        <div className="sticky top-2 z-40 flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-100/95 backdrop-blur-md text-slate-900 rounded-2xl shadow-md border border-slate-300/80 animate-fadeIn">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
                                    <Move size={16} />
                                </div>
                                <div>
                                    <h4 className="text-xs sm:text-sm font-black tracking-wide uppercase text-slate-800 flex items-center gap-2">
                                        <span>Dashboard Customization Mode</span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">Move & Resize</span>
                                    </h4>
                                    <p className="text-[11px] text-slate-600 font-medium">
                                        Click and drag any card to reorder. Hover or touch any card to resize with edge bars <span className="text-blue-600 font-bold">||</span> or corner brackets <span className="text-blue-600 font-bold">_|</span>.
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                                {deletedWidgets.length > 0 && (
                                    <div className="relative" ref={addCardDropdownRef}>
                                        <button
                                            type="button"
                                            onClick={() => setIsAddCardOpen(prev => !prev)}
                                            className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 rounded-xl text-xs font-bold transition-all border border-emerald-300 hover:border-emerald-400 cursor-pointer flex items-center gap-2 shadow-2xs group"
                                            title="Add removed cards back to your dashboard"
                                        >
                                            <div className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                                                <Plus size={11} strokeWidth={2.8} />
                                            </div>
                                            <span>Add Card</span>
                                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white leading-none shadow-2xs">
                                                {deletedWidgets.length}
                                            </span>
                                            <ChevronDown size={13} className={`text-emerald-700 transition-transform duration-200 ${isAddCardOpen ? 'rotate-180' : ''}`} />
                                        </button>

                                        {isAddCardOpen && (
                                            <div className="absolute right-0 top-full mt-2 w-80 sm:w-88 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 animate-fadeIn overflow-hidden">
                                                {/* Header */}
                                                <div className="px-4 py-3 bg-gradient-to-r from-slate-50 via-emerald-50/40 to-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200 shadow-2xs shrink-0">
                                                            <LayoutGrid size={14} strokeWidth={2.2} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5">
                                                                <h5 className="text-xs font-bold text-slate-800 truncate">Add Removed Cards</h5>
                                                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                                                                    {deletedWidgets.length}
                                                                </span>
                                                            </div>
                                                            <p className="text-[10px] text-slate-500 font-medium truncate">Click any card to place it back on dashboard</p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsAddCardOpen(false)}
                                                        className="w-6 h-6 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                                                        title="Close"
                                                    >
                                                        <X size={13} strokeWidth={2.2} />
                                                    </button>
                                                </div>

                                                {/* Card List */}
                                                <div className="p-2 space-y-1.5 max-h-80 overflow-y-auto">
                                                    {deletedWidgets.map(widget => {
                                                        const meta = getWidgetMeta(widget.id);
                                                        const MetaIcon = meta.icon;
                                                        return (
                                                            <button
                                                                key={widget.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    handleRestoreWidget(widget);
                                                                    if (deletedWidgets.length <= 1) setIsAddCardOpen(false);
                                                                }}
                                                                className="w-full text-left p-2.5 rounded-xl border border-slate-200/70 hover:border-emerald-300 bg-white hover:bg-emerald-50/50 shadow-2xs hover:shadow-xs transition-all flex items-center justify-between gap-3 group cursor-pointer"
                                                            >
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-slate-200/60 ${meta.color}`}>
                                                                        <MetaIcon size={15} strokeWidth={2} />
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <h6 className="text-xs font-bold text-slate-800 group-hover:text-emerald-900 truncate">
                                                                            {widget.title || widget.id}
                                                                        </h6>
                                                                        <span className="text-[10px] font-semibold text-slate-400 block">
                                                                            {meta.category}
                                                                        </span>
                                                                    </div>
                                                                </div>

                                                                <div className="shrink-0 flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 group-hover:bg-emerald-600 group-hover:text-white px-2.5 py-1 rounded-lg transition-all shadow-2xs">
                                                                    <Plus size={12} strokeWidth={2.5} />
                                                                    <span>Add</span>
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>

                                                {/* Footer with Restore All */}
                                                {deletedWidgets.length > 1 && (
                                                    <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                                                        <span className="text-[11px] text-slate-500 font-medium">Want everything back?</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                deletedWidgets.forEach(w => handleRestoreWidget(w));
                                                                setIsAddCardOpen(false);
                                                            }}
                                                            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer"
                                                        >
                                                            <Plus size={12} strokeWidth={2.5} />
                                                            <span>Restore All ({deletedWidgets.length})</span>
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={handleUndoStep}
                                    disabled={undoHistory.length === 0}
                                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 shadow-2xs ${
                                        undoHistory.length > 0
                                            ? 'bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border-slate-300 cursor-pointer'
                                            : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                                    }`}
                                    title={undoHistory.length > 0 ? `Undo last action (${undoHistory.length} step${undoHistory.length > 1 ? 's' : ''} available)` : 'No actions to undo'}
                                >
                                    <RotateCcw size={13} className={undoHistory.length > 0 ? "text-slate-500" : "text-slate-300"} />
                                    <span>Undo{undoHistory.length > 0 ? ` (${undoHistory.length})` : ''}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleRestoreOriginalLayout}
                                    className="px-3.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-bold transition-all border border-slate-300 cursor-pointer flex items-center gap-1.5 shadow-2xs"
                                    title="Restore pristine original demo layout"
                                >
                                    <RotateCcw size={13} className="text-slate-500" />
                                    <span>Original</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveCustomLayout}
                                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:shadow-md cursor-pointer flex items-center gap-1.5"
                                    title="Save changes and exit customization mode"
                                >
                                    <Check size={14} className="text-white" />
                                    <span>Save</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Check if user is in customization mode OR has a saved custom layout */}
                    {isWidgetEditMode || hasCustomLayout ? (
                        <div 
                            className="space-y-6"
                            onDragOver={(e) => {
                                if (!isWidgetEditMode) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                updateEmptyDropPreview(e);
                            }}
                            onDrop={(e) => {
                                if (!isWidgetEditMode) return;
                                e.preventDefault();
                                e.stopPropagation();
                                const sourceId = draggedWidgetRef.current || (e.dataTransfer && e.dataTransfer.getData('text/plain')) || draggedWidgetId;
                                const targetEl = e.target.closest('[data-widget-id]');
                                const targetId = targetEl ? targetEl.getAttribute('data-widget-id') : null;
                                if (sourceId && targetId && targetId !== sourceId) {
                                    handleWidgetDrop(e, targetId);
                                } else if (sourceId && !targetId) {
                                    handleAnyEmptySpaceDrop(e, sourceId);
                                }
                                setEmptyDropTarget(null);
                                draggedWidgetRef.current = null;
                                setDraggedWidgetId(null);
                                setDragOverWidgetId(null);
                            }}
                        >
                            {/* Top Statistics cards (Flex-wrap layout with balanced width and individual resize) */}
                            <div 
                                className="flex flex-wrap gap-4 sm:gap-6 w-full items-start"
                                onDragOver={(e) => {
                                    if (!isWidgetEditMode) return;
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    updateEmptyDropPreview(e);
                                }}
                                onDrop={(e) => {
                                    if (!isWidgetEditMode) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const sourceId = draggedWidgetRef.current || draggedWidgetId;
                                    const targetEl = e.target.closest('[data-widget-id]');
                                    const targetId = targetEl ? targetEl.getAttribute('data-widget-id') : dragOverWidgetId;
                                    if (sourceId && targetId && targetId !== sourceId) {
                                        handleWidgetDrop(e, targetId);
                                    } else if (sourceId && !targetId) {
                                        handleAnyEmptySpaceDrop(e, sourceId);
                                    }
                                    setEmptyDropTarget(null);
                                    draggedWidgetRef.current = null;
                                    setDraggedWidgetId(null);
                                    setDragOverWidgetId(null);
                                }}
                            >
                                {kpiWidgets.map((widget) => {
                                    const isThisResizing = resizingWidget?.widgetId === widget.id;
                                    return (
                                        <DashboardWidgetWrapper
                                            key={widget.id}
                                            id={widget.id}
                                            title={widget.title}
                                            colSpan={1}
                                            minColSpan={1}
                                            maxColSpan={1}
                                            width={widget.width}
                                            minWidth={160}
                                            maxWidth={260}
                                            height={widget.height || 160}
                                            minHeight={140}
                                            maxHeight={180}
                                            isEditMode={isWidgetEditMode}
                                            isResizable={true}
                                            isGrid12={false}
                                            isDragging={draggedWidgetId === widget.id}
                                            isDragOver={dragOverWidgetId === widget.id}
                                            dragOverPosition={dragOverWidgetId === widget.id ? dragOverPosition : 'after'}
                                            isResizing={isThisResizing}
                                            resizingWidth={isThisResizing ? resizingWidget?.width : null}
                                            resizingHeight={isThisResizing ? resizingWidget?.height : null}
                                            resizingGhostWidth={isThisResizing ? resizingWidget?.ghostWidth : null}
                                            resizingGhostHeight={isThisResizing ? resizingWidget?.ghostHeight : null}
                                            resizingAxis={isThisResizing ? resizingWidget?.axis : null}
                                            onEdgeResizeStart={handleEdgeResizeStart}
                                            onDragStart={handleWidgetDragStart}
                                            onDragOver={handleWidgetDragOver}
                                            onDrop={handleWidgetDrop}
                                            onDragEnd={handleWidgetDragEnd}
                                            onTouchDragStart={handleTouchDragStart}
                                            onTouchDragMove={handleTouchDragMove}
                                            onTouchDragEnd={handleTouchDragEnd}
                                            onDelete={handleDeleteWidget}
                                        >
                                            {renderDashboardWidgetContent(widget.id)}
                                        </DashboardWidgetWrapper>
                                    );
                                })}
                                {/* Active visual placeholder when dragging a KPI over empty space in KPI row */}
                                {emptyDropTarget?.type === 'kpi' && (
                                    <div
                                        className="rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/50 flex flex-col items-center justify-center p-4 text-blue-600 animate-pulse select-none pointer-events-none shadow-inner"
                                        style={{ width: '190px', height: '160px', flex: '0 0 190px' }}
                                    >
                                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 mb-1.5 shadow-2xs">
                                            <Plus size={18} className="stroke-[2.5]" />
                                        </div>
                                        <span className="text-xs font-bold text-blue-700">Drop KPI Here</span>
                                        <span className="text-[10px] text-blue-500 font-medium">End of row</span>
                                    </div>
                                )}
                            </div>

                            {/* Main Movable & Resizable Grid (12-column grid for charts, tables, workflows) */}
                            <div 
                                className="grid grid-cols-12 gap-6 w-full items-start [grid-auto-flow:dense]"
                                onDragOver={(e) => {
                                    if (!isWidgetEditMode) return;
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    updateEmptyDropPreview(e);
                                }}
                                onDrop={(e) => {
                                    if (!isWidgetEditMode) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const sourceId = draggedWidgetRef.current || (e.dataTransfer && e.dataTransfer.getData('text/plain')) || draggedWidgetId;
                                    const targetEl = e.target.closest('[data-widget-id]');
                                    const targetId = targetEl ? targetEl.getAttribute('data-widget-id') : null;
                                    if (sourceId && targetId && targetId !== sourceId) {
                                        handleWidgetDrop(e, targetId);
                                    } else if (sourceId && !targetId) {
                                        handleAnyEmptySpaceDrop(e, sourceId);
                                    }
                                    setEmptyDropTarget(null);
                                    draggedWidgetRef.current = null;
                                    setDraggedWidgetId(null);
                                    setDragOverWidgetId(null);
                                }}
                            >
                                {mainWidgets.map((widget) => {
                                    const isThisResizing = resizingWidget?.widgetId === widget.id;
                                    return (
                                        <React.Fragment key={widget.id}>
                                            {emptyDropTarget?.type === 'main' && emptyDropTarget.targetId === widget.id && emptyDropTarget.position === 'before' && (
                                                <div
                                                    className="rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/50 flex flex-col items-center justify-center p-6 text-blue-600 transition-all duration-150 animate-pulse select-none pointer-events-none shadow-inner"
                                                    style={{
                                                        gridColumn: `span ${emptyDropTarget.colSpan || widget.colSpan || 6} / span ${emptyDropTarget.colSpan || widget.colSpan || 6}`,
                                                        height: `${widget.height || 400}px`,
                                                        minHeight: '200px'
                                                    }}
                                                >
                                                    <div className="flex flex-col items-center gap-1.5">
                                                        <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 shadow-2xs">
                                                            <Plus size={22} className="stroke-[2.5]" />
                                                        </div>
                                                        <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Place Card Here</span>
                                                        <span className="text-[11px] text-blue-500 font-medium">Empty space slot</span>
                                                    </div>
                                                </div>
                                            )}
                                            <DashboardWidgetWrapper
                                                key={widget.id}
                                                id={widget.id}
                                                title={widget.title}
                                                colSpan={widget.colSpan}
                                                minColSpan={widget.minColSpan}
                                                maxColSpan={widget.maxColSpan}
                                                height={widget.height}
                                                minHeight={widget.minHeight}
                                                maxHeight={widget.maxHeight}
                                                isEditMode={isWidgetEditMode}
                                                isResizable={true}
                                                isGrid12={true}
                                                isDragging={draggedWidgetId === widget.id}
                                                isDragOver={dragOverWidgetId === widget.id}
                                                dragOverPosition={dragOverWidgetId === widget.id ? dragOverPosition : 'after'}
                                                isResizing={isThisResizing}
                                                resizingColSpan={isThisResizing ? (resizingWidget?.targetColSpan || resizingWidget?.colSpan) : undefined}
                                                resizingHeight={isThisResizing ? (resizingWidget?.targetHeight || resizingWidget?.height) : undefined}
                                                resizingGhostWidth={isThisResizing ? resizingWidget?.ghostWidth : null}
                                                resizingGhostHeight={isThisResizing ? resizingWidget?.ghostHeight : null}
                                                resizingAxis={isThisResizing ? resizingWidget?.axis : null}
                                                onEdgeResizeStart={handleEdgeResizeStart}
                                                onDragStart={handleWidgetDragStart}
                                                onDragOver={handleWidgetDragOver}
                                                onDrop={handleWidgetDrop}
                                                onDragEnd={handleWidgetDragEnd}
                                                onTouchDragStart={handleTouchDragStart}
                                                onTouchDragMove={handleTouchDragMove}
                                                onTouchDragEnd={handleTouchDragEnd}
                                                onDelete={handleDeleteWidget}
                                            >
                                                {renderDashboardWidgetContent(widget.id)}
                                            </DashboardWidgetWrapper>
                                            {emptyDropTarget?.type === 'main' && emptyDropTarget.targetId === widget.id && emptyDropTarget.position === 'after' && (
                                                <div
                                                    className="rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/50 flex flex-col items-center justify-center p-6 text-blue-600 transition-all duration-150 animate-pulse select-none pointer-events-none shadow-inner"
                                                    style={{
                                                        gridColumn: `span ${emptyDropTarget.colSpan || widget.colSpan || 6} / span ${emptyDropTarget.colSpan || widget.colSpan || 6}`,
                                                        height: `${widget.height || 400}px`,
                                                        minHeight: '200px'
                                                    }}
                                                >
                                                    <div className="flex flex-col items-center gap-1.5">
                                                        <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 shadow-2xs">
                                                            <Plus size={22} className="stroke-[2.5]" />
                                                        </div>
                                                        <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Place Card Here</span>
                                                        <span className="text-[11px] text-blue-500 font-medium">Empty space slot</span>
                                                    </div>
                                                </div>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                                {/* Visual placeholder when dragging at the very bottom of the main grid */}
                                {emptyDropTarget?.type === 'main' && emptyDropTarget?.position === 'bottom' && (
                                    <div
                                        className="col-span-12 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/50 flex flex-col items-center justify-center p-8 text-blue-600 transition-all duration-150 animate-pulse select-none pointer-events-none shadow-inner"
                                        style={{ minHeight: '160px' }}
                                    >
                                        <div className="flex flex-col items-center gap-1.5">
                                            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 shadow-2xs">
                                                <Plus size={22} className="stroke-[2.5]" />
                                            </div>
                                            <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Place Card at Bottom</span>
                                            <span className="text-[11px] text-blue-500 font-medium">New row</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        /* ORIGINAL PRISTINE DESIGN (When Not Customized or When Reset) */
                        <>
                            {/* Top Statistics cards (5-column responsive grid matching original design) */}
                            <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
                                <StatsCard
                                    title="Total Documents"
                                    icon={FileText}
                                    value={safeArray(filteredDocuments).length}
                                    unit="files"
                                    subtitle={cabinetFilter 
                                        ? (safeArray(cabinets).find(c => String(c?.name) === String(cabinetFilter))?.cabinet_name ? `Cabinet: ${safeArray(cabinets).find(c => String(c?.name) === String(cabinetFilter))?.cabinet_name}` : `Cabinet: ${cabinetFilter}`)
                                        : "Managed documents in database"
                                    }
                                    colorClass="text-blue-600 bg-blue-50 border border-blue-100/60"
                                />
                                <StatsCard
                                    title="3-Way Match Status"
                                    icon={FileCheck}
                                    value={threeWayMatchStats?.matched || 0}
                                    unit="matched"
                                    subtitle={`${threeWayMatchStats?.mismatched || 0} discrepancies found`}
                                    colorClass="text-emerald-600 bg-emerald-50 border border-emerald-100/60"
                                />
                                <StatsCard
                                    title="Documents in Trash"
                                    icon={Trash2}
                                    value={safeArray(filteredTrash).length}
                                    unit="removed"
                                    onClick={() => navigate('/trash')}
                                    subtitle="Available for restore"
                                    colorClass="text-rose-500 bg-rose-50 border border-rose-100/60"
                                />
                                <StatsCard
                                    title="Documents Processing"
                                    icon={Clock}
                                    value={documentStatusCounts?.processing || 0}
                                    unit="active"
                                    subtitle="AI extraction queue"
                                    colorClass="text-amber-500 bg-amber-50 border border-amber-100/60"
                                />
                                <StatsCard
                                    title="Total File Storage"
                                    icon={Database}
                                    isStorage={true}
                                    value={formatStorage(totalStorageMb)}
                                    subtitle="Encrypted storage usage"
                                    colorClass="text-teal-600 bg-teal-50 border border-teal-100/60"
                                />
                            </div>

                            {/* Featured Row: Document Status (5 cols, LEFT) + Daily Document Intake & Extraction Flow (7 cols, RIGHT) */}
                            {renderFeaturedDocumentStatusAndFlow()}

                            {/* Section: 3-Part Row: 3-Way Matching, Workflow Pending, Bookmark Documents */}
                            {renderThreeWayAndWorkflow()}

                            {/* Cabinet List card section matching original */}
                            {renderCabinetListCard()}

                            {/* Pending Activities & Approved Documents (2 columns) */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {renderPendingActivitiesCard()}
                                {renderApprovedDocsCard()}
                            </div>
                        </>
                    )}
                </div>
            )}


            {/* Centered Filter Modal Panel */}
            <AnimatePresence>
                {filterDrawerOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        {/* Backdrop */}
                        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setFilterDrawerOpen(false)} />
                        
                        {/* Modal Container */}
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-y-auto max-h-[90vh] z-10 border border-slate-100"
                        >
                            {/* Header */}
                            <div className="px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shadow-2xs">
                                        <Filter size={17} />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-bold text-slate-800 tracking-tight">
                                            Document Filters
                                        </h3>
                                        <p className="text-[11px] text-slate-400 font-medium">Filter documents by date range, status & matching status</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setFilterDrawerOpen(false)}
                                    className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                                >
                                    <X size={17} />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="p-6 space-y-5 overflow-y-auto">
                                <div className="space-y-2">
                                    <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">Select Date Range (DD-MM-YYYY)</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <SidebarDatePicker
                                            label="START DATE"
                                            value={startDateFilter}
                                            onChange={(val) => {
                                                if (val && val > todayStr) return;
                                                if (val && endDateFilter && val > endDateFilter) {
                                                    setEndDateFilter(val);
                                                }
                                                setStartDateFilter(val);
                                            }}
                                            placeholder="DD-MM-YYYY"
                                            maxDate={endDateFilter && endDateFilter < todayStr ? endDateFilter : todayStr}
                                        />
                                        <SidebarDatePicker
                                            label="END DATE"
                                            value={endDateFilter}
                                            onChange={(val) => {
                                                if (val && val > todayStr) return;
                                                if (val && startDateFilter && val < startDateFilter) {
                                                    setStartDateFilter(val);
                                                }
                                                setEndDateFilter(val);
                                            }}
                                            placeholder="DD-MM-YYYY"
                                            minDate={startDateFilter || undefined}
                                            maxDate={todayStr}
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                                    {/* STATUS */}
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">Status</label>
                                        <div className="relative">
                                            <select
                                                value={statusFilter}
                                                onChange={(e) => setStatusFilter(e.target.value)}
                                                className="w-full pl-3.5 pr-9 py-2.5 bg-slate-50/70 hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white appearance-none cursor-pointer shadow-2xs transition-all"
                                            >
                                                <option value="">All Statuses</option>
                                                <option value="QC Completed">QC Completed</option>
                                                <option value="Pending Approval">Pending Approval</option>
                                                <option value="Failed">Failed</option>
                                                <option value="Completed">Completed</option>
                                            </select>
                                            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                        </div>
                                    </div>

                                    {/* MATCHING STATUS */}
                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">Matching Status</label>
                                        <div className="relative">
                                            <select
                                                value={matchingStatusFilter}
                                                onChange={(e) => setMatchingStatusFilter(e.target.value)}
                                                className="w-full pl-3.5 pr-9 py-2.5 bg-slate-50/70 hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white appearance-none cursor-pointer shadow-2xs transition-all"
                                            >
                                                <option value="">All Matching Statuses</option>
                                                <option value="Matched">Matched</option>
                                                <option value="PO Not Found">PO Not Found</option>
                                                <option value="GRN Not Found">GRN Not Found</option>
                                                <option value="Mismatch">Mismatch / Discrepancy</option>
                                                <option value="Pending">Pending</option>
                                            </select>
                                            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Footer Buttons */}
                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                                <div>
                                    {(startDateFilter || endDateFilter || statusFilter || matchingStatusFilter) ? (
                                        <button
                                            type="button"
                                            onClick={handleResetFilters}
                                            className="text-xs font-bold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer flex items-center gap-1.5"
                                        >
                                            <RotateCcw size={12} />
                                            Reset Filters
                                        </button>
                                    ) : <span />}
                                </div>
                                <div className="flex items-center gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setFilterDrawerOpen(false)}
                                        className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                                    >
                                        <X size={13} />
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleApplyFilters}
                                        className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                                    >
                                        <Filter size={13} />
                                        Apply
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Bulk Upload Modal queue manager */}
            <AnimatePresence>
                {bulkCabinet && (
                    <BulkUploadModal
                        isOpen={!!bulkCabinet}
                        onClose={() => {
                            setBulkCabinet(null);
                            setInitialUploadFiles([]);
                        }}
                        cabinet={bulkCabinet}
                        initialFiles={initialUploadFiles}
                        onUploadComplete={loadData}
                    />
                )}
            </AnimatePresence>

            <input
                type="file"
                ref={dashUploadInputRef}
                multiple
                onChange={handleDashboardFileSelect}
                className="hidden"
                accept={ALL_SUPPORTED_ACCEPT}
            />

        </div>
    );
}
