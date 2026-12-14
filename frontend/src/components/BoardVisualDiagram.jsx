import React, { useEffect, useId, useState } from 'react';
import { FiDownload, FiMaximize2, FiX, FiZap, FiArrowRight, FiLayers } from 'react-icons/fi';

let mermaidLoaderPromise = null;
const loadMermaid = async () => {
  if (!mermaidLoaderPromise) {
    mermaidLoaderPromise = import('mermaid').then((mod) => {
      const m = mod.default || mod;
      m.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'default',
        fontFamily: 'Inter, system-ui, sans-serif',
      });
      return m;
    });
  }
  return mermaidLoaderPromise;
};

function MermaidGraphic({ code }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svgHtml, setSvgHtml] = useState('');
  const [renderErr, setRenderErr] = useState(null);

  useEffect(() => {
    let active = true;
    setRenderErr(null);
    loadMermaid()
      .then((mermaid) => mermaid.render(`desk_mmd_${uid}_${Date.now()}`, code))
      .then((res) => {
        if (active) setSvgHtml(res?.svg || '');
      })
      .catch((err) => {
        if (active) setRenderErr(err?.message || 'Could not render Mermaid diagram');
      });
    return () => {
      active = false;
    };
  }, [code, uid]);

  if (renderErr) {
    return (
      <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 p-3 text-[11px] font-mono text-slate-600 dark:text-slate-300 overflow-x-auto whitespace-pre">
        {code}
      </div>
    );
  }

  if (!svgHtml) {
    return (
      <div className="h-32 flex items-center justify-center text-xs text-slate-400">
        Rendering diagram…
      </div>
    );
  }

  return (
    <div
      className="w-full overflow-x-auto flex items-center justify-center bg-white rounded-xl p-2 [&>svg]:max-w-full [&>svg]:h-auto"
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
}

export default function BoardVisualDiagram({ diagram, onDrillDownTerm, canEdit = false, onPlaceSvgOnBoard = null }) {
  const [expanded, setExpanded] = useState(false);

  if (!diagram) return null;

  const handleDownloadSvg = () => {
    if (!diagram.svg) return;
    const blob = new Blob([diagram.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(diagram.title || 'desk-diagram').toLowerCase().replace(/\s+/g, '-')}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSvgClick = (e) => {
    if (!onDrillDownTerm) return;
    const target = e.target;
    if (target && (target.tagName === 'text' || target.tagName === 'tspan')) {
      const clickedWord = String(target.textContent || '').trim();
      if (clickedWord.length >= 2 && clickedWord.length <= 80) {
        onDrillDownTerm(clickedWord, {
          parentText: `${diagram.title || ''} ${diagram.caption || ''}`.trim(),
          source: 'ai_selection',
        });
      }
    }
  };

  const renderBody = (isModal = false) => {
    if (diagram.format === 'svg' && diagram.svg) {
      return (
        <div
          onClick={handleSvgClick}
          title="Tip: Click any label inside the diagram to zoom in & explain it visually"
          className={`w-full rounded-xl overflow-hidden bg-white border border-slate-200/80 [&>svg]:w-full [&>svg]:h-auto [&>svg]:block [&_text]:cursor-pointer ${
            isModal ? 'max-h-[78vh] overflow-y-auto' : ''
          }`}
          dangerouslySetInnerHTML={{ __html: diagram.svg }}
        />
      );
    }

    if (diagram.format === 'mermaid' && diagram.mermaid) {
      return <MermaidGraphic code={diagram.mermaid} />;
    }

    if (diagram.format === 'visual_cards' && Array.isArray(diagram.cards)) {
      return (
        <div className="flex flex-wrap items-stretch gap-2 p-1">
          {diagram.cards.map((card, idx) => (
            <React.Fragment key={`${card.label}_${idx}`}>
              <button
                type="button"
                onClick={() =>
                  onDrillDownTerm &&
                  onDrillDownTerm(card.label, {
                    parentText: `${diagram.title}: ${card.label} — ${card.sublabel || ''}`,
                    source: 'ai_selection',
                  })
                }
                className="flex-1 min-w-[120px] text-left rounded-xl p-2.5 bg-white dark:bg-slate-800 border-2 hover:scale-[1.02] transition-all shadow-sm"
                style={{ borderColor: card.color || '#2563eb' }}
                title={`Click to explain "${card.label}" visually`}
              >
                <span
                  className="inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold text-white mb-1"
                  style={{ backgroundColor: card.color || '#2563eb' }}
                >
                  {card.badge || idx + 1}
                </span>
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  {card.label}
                </p>
                {card.sublabel && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                    {card.sublabel}
                  </p>
                )}
              </button>
              {idx < diagram.cards.length - 1 && (
                <div className="flex items-center text-slate-400">
                  <FiArrowRight size={14} />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    }

    return null;
  };

  return (
    <>
      <div className="mb-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wide bg-blue-600/15 text-blue-700 dark:text-sky-300">
              {diagram.format === 'visual_cards' ? 'Visual Flow' : diagram.format}
            </span>
            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {diagram.title}
            </span>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {diagram.svg && canEdit && onPlaceSvgOnBoard && (
              <button
                type="button"
                onClick={() => onPlaceSvgOnBoard(diagram)}
                className="px-2 py-0.5 rounded-lg bg-blue-600/12 hover:bg-blue-600 text-blue-700 dark:text-sky-300 hover:text-white text-[10px] font-bold transition-colors"
                title="Place this picture directly onto the board"
              >
                Put on Board
              </button>
            )}
            {diagram.svg && (
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="p-1 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-500/10"
                title="Download diagram SVG"
              >
                <FiDownload size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10"
              title="Expand visual diagram"
            >
              <FiMaximize2 size={12} />
            </button>
          </div>
        </div>

        {renderBody(false)}

        {diagram.caption && (
          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 px-0.5">
            {diagram.caption}
          </p>
        )}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FiZap className="text-blue-600" size={16} />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{diagram.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
              >
                <FiX size={16} />
              </button>
            </div>
            {renderBody(true)}
            {diagram.caption && (
              <p className="text-xs text-slate-600 dark:text-slate-300">{diagram.caption}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export function BoardDiagramProposalCard({ boardDiagram, onDrawOnBoard, onDismiss }) {
  if (!boardDiagram) return null;
  const nodeCount = boardDiagram.nodes?.length || 0;
  const arrowCount = boardDiagram.arrows?.length || 0;

  return (
    <div className="mt-2 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/30 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <FiLayers size={13} className="text-indigo-600 dark:text-indigo-300 flex-shrink-0" />
          <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-100 truncate">
            Editable Board Diagram: {boardDiagram.title}
          </span>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            title="Dismiss"
          >
            <FiX size={12} />
          </button>
        )}
      </div>
      <p className="text-[11px] text-indigo-800/80 dark:text-indigo-200/80">
        {nodeCount} interactive shapes/labels &amp; {arrowCount} arrows ready to place directly on your board.
      </p>
      <button
        type="button"
        onClick={() => onDrawOnBoard(boardDiagram)}
        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-[11px] font-bold shadow-sm transition-all"
      >
        Draw Diagram on Board
      </button>
    </div>
  );
}
