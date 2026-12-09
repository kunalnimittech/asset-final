import { useId } from "react";
import "./diagram.css";

const FLOW_WIDTH = 720;
const FLOW_COLUMNS = 3;
const FLOW_CARD_WIDTH = 206;
const FLOW_GAP_X = 31;
const FLOW_GAP_Y = 30;
const FLOW_MARGIN = 20;
const FLOW_CARD_HEIGHT = 116;

const BRANCH_CARD_WIDTH = 210;
const BRANCH_CARD_HEIGHT = 86;
const BRANCH_GAP_X = 20;
const BRANCH_GAP_Y = 24;
const BRANCH_MARGIN = 24;

function wrap(value, limit) {
  const words = String(value ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";

  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > limit) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function Card({ x, y, width, height, title, detail, tone, maxDetailLines = 3 }) {
  const titleLines = wrap(title, width > 200 ? 25 : 21).slice(0, 2);
  const detailLines = wrap(detail, width > 200 ? 29 : 24).slice(0, maxDetailLines);
  const titleY = y + 28;
  const detailY = titleY + titleLines.length * 17 + 5;

  return (
    <g className="mmd__card" data-tone={tone}>
      <rect x={x} y={y} width={width} height={height} rx="12" />
      <text className="mmd__title" x={x + 14} y={titleY}>
        {titleLines.map((line, index) => (
          <tspan key={`${line}-${index}`} x={x + 14} dy={index === 0 ? 0 : 17}>{line}</tspan>
        ))}
      </text>
      {detailLines.length > 0 && (
        <text className="mmd__detail" x={x + 14} y={detailY}>
          {detailLines.map((line, index) => (
            <tspan key={`${line}-${index}`} x={x + 14} dy={index === 0 ? 0 : 15}>{line}</tspan>
          ))}
        </text>
      )}
    </g>
  );
}

function DiagramFrame({ title, description, width, height, children }) {
  const id = useId();
  return (
    <div className="dg mmd" role="group" aria-label={title}>
      <svg
        role="img"
        aria-labelledby={`${id}-title ${id}-description`}
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        style={{ minWidth: `${width}px` }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-description`}>{description}</desc>
        {children}
      </svg>
    </div>
  );
}

/** A relationship map: concepts are nodes, and the connection labels explain how they relate. */
export function Flow({ steps }) {
  const count = steps.length;
  const columns = Math.min(FLOW_COLUMNS, count);
  const rows = Math.ceil(count / columns);
  const width = FLOW_WIDTH;
  const height = FLOW_MARGIN * 2 + rows * FLOW_CARD_HEIGHT + Math.max(0, rows - 1) * FLOW_GAP_Y;
  const title = steps.map((step) => step.t).join(" and ");
  const rowWidth = columns * FLOW_CARD_WIDTH + (columns - 1) * FLOW_GAP_X;
  const marginX = (width - rowWidth) / 2;
  const position = (index) => {
    const row = Math.floor(index / columns);
    const offset = index % columns;
    const column = row % 2 === 0 ? offset : columns - 1 - offset;
    return {
      x: marginX + column * (FLOW_CARD_WIDTH + FLOW_GAP_X),
      y: FLOW_MARGIN + row * (FLOW_CARD_HEIGHT + FLOW_GAP_Y),
    };
  };

  return (
    <DiagramFrame
      title={title}
      description={steps.map((step, index) => `${step.t}${step.s ? `: ${step.s}` : ""}${index < count - 1 && steps[index + 1].via ? `. ${steps[index + 1].via}` : ""}`).join(". ")}
      width={width}
      height={height}
    >
      {steps.slice(0, -1).map((step, index) => {
        const from = position(index);
        const to = position(index + 1);
        const sameRow = from.y === to.y;
        const x1 = sameRow ? from.x + (from.x < to.x ? FLOW_CARD_WIDTH : 0) : from.x + FLOW_CARD_WIDTH / 2;
        const x2 = sameRow ? to.x + (from.x < to.x ? 0 : FLOW_CARD_WIDTH) : to.x + FLOW_CARD_WIDTH / 2;
        const y1 = sameRow ? from.y + FLOW_CARD_HEIGHT / 2 : from.y + FLOW_CARD_HEIGHT;
        const y2 = sameRow ? to.y + FLOW_CARD_HEIGHT / 2 : to.y;
        return (
          <g key={`relation-${index}`} className="mmd__relation">
            <line x1={x1} y1={y1} x2={x2} y2={y2} />
            <circle cx={x1} cy={y1} r="3" />
            <circle cx={x2} cy={y2} r="3" />
          </g>
        );
      })}
      {steps.map((step, index) => (
        <Card key={`node-${index}`} {...position(index)} width={FLOW_CARD_WIDTH} height={FLOW_CARD_HEIGHT} title={step.t}
          detail={[index > 0 ? step.via : null, step.s].filter(Boolean).join(" · ")} tone={step.tone} />
      ))}
    </DiagramFrame>
  );
}

/** A relationship map with one question connected to its possible outcomes. */
export function Branch({ q, paths }) {
  const width = BRANCH_MARGIN * 2 + paths.length * BRANCH_CARD_WIDTH + Math.max(0, paths.length - 1) * BRANCH_GAP_X;
  const maxSteps = Math.max(1, ...paths.map((path) => path.steps?.length ?? 0));
  const questionY = 20;
  const questionHeight = 48;
  const junctionY = 88;
  const pathLabelY = 108;
  const firstCardY = 126;
  const noteSpace = paths.some((path) => path.note) ? 48 : 0;
  const height = firstCardY + maxSteps * BRANCH_CARD_HEIGHT + Math.max(0, maxSteps - 1) * BRANCH_GAP_Y + noteSpace + 20;
  const centers = paths.map((_, index) => BRANCH_MARGIN + index * (BRANCH_CARD_WIDTH + BRANCH_GAP_X) + BRANCH_CARD_WIDTH / 2);
  const centerX = width / 2;

  return (
    <DiagramFrame title={q} description={paths.map((path) => `${path.label}: ${path.steps?.map((step) => step.t).join(", ") ?? ""}${path.note ? `. ${path.note}` : ""}`).join(". ")} width={width} height={height}>
      <g className="mmd__relation">
        <line x1={centerX} y1={questionY + questionHeight} x2={centerX} y2={junctionY} />
        <line x1={Math.min(...centers)} y1={junctionY} x2={Math.max(...centers)} y2={junctionY} />
        {centers.map((x, index) => (
          <g key={`branch-link-${index}`}>
            <line x1={x} y1={junctionY} x2={x} y2={pathLabelY - 8} />
            <circle cx={x} cy={junctionY} r="3" />
          </g>
        ))}
      </g>
      <g className="mmd__question">
        <rect x={centerX - Math.min(width - 48, 480) / 2} y={questionY} width={Math.min(width - 48, 480)} height={questionHeight} rx="12" />
        <text x={centerX} y={questionY + 30} textAnchor="middle">{wrap(q, 48)[0]}</text>
      </g>
      {paths.map((path, pathIndex) => {
        const x = BRANCH_MARGIN + pathIndex * (BRANCH_CARD_WIDTH + BRANCH_GAP_X);
        const pathSteps = path.steps ?? [];
        return (
          <g key={`path-${pathIndex}`}>
            <text className="mmd__branch-label" x={centers[pathIndex]} y={pathLabelY + 4} textAnchor="middle">{wrap(path.label, 25)[0]}</text>
            <g className="mmd__relation">
              <line x1={centers[pathIndex]} y1={pathLabelY + 8} x2={centers[pathIndex]} y2={firstCardY} />
              <circle cx={centers[pathIndex]} cy={firstCardY} r="3" />
            </g>
            {pathSteps.slice(0, -1).map((step, stepIndex) => {
              const fromY = firstCardY + stepIndex * (BRANCH_CARD_HEIGHT + BRANCH_GAP_Y) + BRANCH_CARD_HEIGHT;
              const toY = fromY + BRANCH_GAP_Y;
              return (
                <g key={`path-relation-${pathIndex}-${stepIndex}`} className="mmd__relation">
                  <line x1={centers[pathIndex]} y1={fromY} x2={centers[pathIndex]} y2={toY} />
                  <circle cx={centers[pathIndex]} cy={fromY} r="3" />
                  <circle cx={centers[pathIndex]} cy={toY} r="3" />
                </g>
              );
            })}
            {pathSteps.map((step, stepIndex) => (
              <Card
                key={`path-node-${pathIndex}-${stepIndex}`}
                x={x}
                y={firstCardY + stepIndex * (BRANCH_CARD_HEIGHT + BRANCH_GAP_Y)}
                width={BRANCH_CARD_WIDTH}
                height={BRANCH_CARD_HEIGHT}
                title={step.t}
                detail={step.s}
                tone={step.tone}
                maxDetailLines={2}
              />
            ))}
            {path.note && (
              <text className="mmd__note" x={x + 4} y={height - 16}>
                {wrap(path.note, 34).slice(0, 2).map((line, index) => (
                  <tspan key={`${line}-${index}`} x={x + 4} dy={index === 0 ? 0 : 14}>{line}</tspan>
                ))}
              </text>
            )}
          </g>
        );
      })}
    </DiagramFrame>
  );
}

/** Two related concepts shown as an SVG comparison map. */
export function Compare({ sides }) {
  const width = 720;
  const margin = 18;
  const cardWidth = 320;
  const positions = [margin, width - margin - cardWidth];
  const itemLines = sides.map((side) => side.items.map((item) => wrap(item, 42)));
  const cardHeights = itemLines.map((items) => 82 + items.reduce((height, lines) => height + lines.length * 15 + 7, 0));
  const height = Math.max(...cardHeights) + 40;

  return (
    <DiagramFrame
      title={sides.map((side) => side.h).join(" compared with ")}
      description={sides.map((side) => `${side.h}: ${side.sub ?? ""}. ${side.items.join(". ")}`).join(". Compared with ")}
      width={width}
      height={height}
    >
      {sides.map((side, sideIndex) => {
        const x = positions[sideIndex];
        let y = 52;
        return (
          <g key={side.h} className="mmd__card">
            <rect x={x} y="20" width={cardWidth} height={cardHeights[sideIndex]} rx="12" />
            <text className="mmd__title" x={x + 18} y={y}>{wrap(side.h, 36)[0]}</text>
            {side.sub && <text className="mmd__detail" x={x + 18} y={y + 22}>{wrap(side.sub, 42)[0]}</text>}
            {side.items.map((item, itemIndex) => {
              const lines = itemLines[sideIndex][itemIndex];
              const itemY = y + 44;
              y += lines.length * 15 + 7;
              return (
                <g key={item} className="mmd__bullet">
                  <circle cx={x + 20} cy={itemY - 4} r="3" />
                  <text x={x + 30} y={itemY}>
                    {lines.map((line, lineIndex) => (
                      <tspan key={`${line}-${lineIndex}`} x={x + 30} dy={lineIndex === 0 ? 0 : 15}>{line}</tspan>
                    ))}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
      <g className="mmd__versus">
        <circle cx={width / 2} cy={45} r="17" />
        <text x={width / 2} y={49} textAnchor="middle">VS</text>
      </g>
    </DiagramFrame>
  );
}

/** A compact SVG showing how permissions add up to the final result. */
export function Sum({ rows, result }) {
  const width = 720;
  const rowHeight = 58;
  const startY = 30;
  const resultY = startY + rows.length * rowHeight + 20;
  const height = resultY + 68;

  return (
    <DiagramFrame
      title="How access is combined"
      description={`${rows.map((row) => `${row.sign ?? ""} ${row.t}${row.s ? `: ${row.s}` : ""}`).join(", ")} equals ${result}`}
      width={width}
      height={height}
    >
      <g className="mmd__relation">
        <line x1="52" y1={startY + 29} x2="52" y2={startY + (rows.length - 1) * rowHeight + 29} />
        <circle cx="52" cy={startY + 29} r="3" />
      </g>
      {rows.map((row, index) => {
        const y = startY + index * rowHeight;
        return (
          <g key={row.t} className="mmd__sum-row">
            <circle className="mmd__sum-sign" data-sign={row.sign} cx="52" cy={y + 29} r="15" />
            <text className="mmd__sum-sign-text" x="52" y={y + 34} textAnchor="middle">{row.sign || "•"}</text>
            <text className="mmd__sum-title" x="82" y={y + 25}>{wrap(row.t, 58)[0]}</text>
            {row.s && <text className="mmd__sum-detail" x="82" y={y + 43}>{wrap(row.s, 70)[0]}</text>}
          </g>
        );
      })}
      <g className="mmd__sum-result">
        <rect x="28" y={resultY} width={width - 56} height="48" rx="12" />
        <text x={width / 2} y={resultY + 30} textAnchor="middle">{wrap(result, 70)[0]}</text>
      </g>
    </DiagramFrame>
  );
}
